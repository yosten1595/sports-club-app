import { hashPassword } from 'better-auth/crypto'
import { and, eq, gt, lte, sql } from 'drizzle-orm'
import type { PasswordReset } from '../../../shared/validation/password-reset.ts'
import type { UserTransaction } from '../../db/client.ts'
import { accounts, sessions, users, verifications } from '../../db/schema/index.ts'
import { createLink, hashToken } from '../invitation-link.ts'
import { formatDeadline, sendLinkMail } from '../mail.ts'
import { isActiveMember } from './better-auth.ts'
import { findClubName } from './club.ts'
import { authDb } from './database.ts'

const HOUR = 60 * 60 * 1000

/** 使えない理由は分けない（account.md 11 章） */
export const UNUSABLE_RESET_LINK = 'このリンクは使えません。もう一度メールを送ってください'

/**
 * 再設定のリンクを作って、メールで送る。登録のないアドレス・やめた人なら、何もしない。
 * かかる時間で登録の有無が分かるので、**応答を返す前に、終わるのを待たない**（account.md 5.5）。
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const [user] = await authDb().select({ id: users.id }).from(users).where(eq(users.email, email))
  if (!user || !(await isActiveMember(user.id))) return

  const { token, stored } = createLink(HOUR)
  const value = String(user.id)
  // 前のリンクは、期限まで使える。期限の切れたものだけを片付ける
  await authDb()
    .delete(verifications)
    .where(and(eq(verifications.value, value), lte(verifications.expiresAt, new Date())))
  await authDb()
    .insert(verifications)
    .values({ identifier: stored.tokenHash, value, expiresAt: stored.expiresAt })

  const club = (await findClubName()) ?? 'クラブ連絡アプリ'
  await sendLinkMail({
    to: email,
    subject: `[${club}] パスワードの再設定`,
    lines: [
      `${club}で、パスワードの再設定の申し込みがありました。`,
      '次のリンクを開いて、新しいパスワードを決めてください。',
    ],
    path: `/password/reset/${token}`,
    label: 'パスワードを決め直す',
    notes: [
      `リンクは ${formatDeadline(stored.expiresAt)} まで、1 回だけ使えます。`,
      'リンクを開いた人がパスワードを変えられるので、ほかの人に転送しないでください。',
      '心当たりがないときは、このメールを消してください。パスワードは変わりません。',
    ],
  })
}

/** リンクの値に合う、まだ使えるリンクの条件 */
const isUsable = (token: string) =>
  and(eq(verifications.identifier, hashToken(token)), gt(verifications.expiresAt, new Date()))

/** だれのパスワードを決め直すリンクか。使えないリンク・やめた人なら undefined */
async function findUser(db: Pick<UserTransaction, 'select'>, token: string) {
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(verifications)
    .innerJoin(users, eq(sql`${users.id}::text`, verifications.value))
    .where(isUsable(token))
  return user && (await isActiveMember(user.id)) ? user : undefined
}

/** 再設定の画面に出す、その人のメールアドレス。使えないリンクなら undefined */
export async function findResetTarget(token: string) {
  const user = await findUser(authDb(), token)
  return user && { email: user.email }
}

/** パスワードを変えて、その人のログインをすべての端末で切る。必ずトランザクションの中で使う */
export async function changePassword(tx: UserTransaction, userId: number, passwordHash: string) {
  await tx.update(accounts).set({ password: passwordHash }).where(eq(accounts.userId, userId))
  await tx.delete(sessions).where(eq(sessions.userId, userId))
}

/**
 * 新しいパスワードにして、その人のリンクとログインをすべて使えなくする。使えないリンクなら false。
 * 1 つのトランザクションで行うので、「パスワードは変わったが、前のログインが残った」とはならない。
 */
export async function resetPassword({ token, password }: PasswordReset): Promise<boolean> {
  // 時間のかかる計算は、行をロックする前に済ませる
  const passwordHash = await hashPassword(password)

  return authDb().transaction(async (tx) => {
    const user = await findUser(tx, token)
    if (!user) return false
    // 同じ人のリンクが同時に使われたら、2 つ目はここで待つ。1 つ目がリンクをすべて消すので、次の削除が 0 行になる
    await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update')
    const used = await tx.delete(verifications).where(isUsable(token)).returning()
    if (!used.length) return false

    await tx.delete(verifications).where(eq(verifications.value, String(user.id)))
    await changePassword(tx, user.id, passwordHash)
    return true
  })
}
