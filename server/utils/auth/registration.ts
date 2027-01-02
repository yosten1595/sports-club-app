import { hashPassword } from 'better-auth/crypto'
import { and, eq } from 'drizzle-orm'
import type { Role } from '../../../shared/roles.ts'
import type { Registration } from '../../../shared/validation/registration.ts'
import type { UserTransaction } from '../../db/client.ts'
import {
  accounts,
  departments,
  guardianStudents,
  invitations,
  memberships,
  roleChangeLogs,
  users,
} from '../../db/schema/index.ts'
import { apiError, isRejectedBy } from '../api-error.ts'
import { canBeGuardian } from '../guardian.ts'
import { hashToken } from '../invitation-link.ts'
import { hasStatus } from '../invitations.ts'
import { authDb } from './database.ts'

/** 使えない理由は分けない（account.md 11 章） */
export const UNUSABLE_INVITATION = 'この招待は使えません。事務局にお問い合わせください'

/** リンクの値に合う、まだ使える招待を読む準備。期限切れ・取り消し・登録済みなら 0 行になる */
const selectUsable = (db: Pick<UserTransaction, 'select'>, token: string) =>
  db
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      departmentId: invitations.departmentId,
      departmentName: departments.name,
      departmentClosedAt: departments.closedAt,
      guardianId: invitations.guardianId,
      invitedBy: invitations.invitedBy,
    })
    .from(invitations)
    .leftJoin(departments, eq(departments.id, invitations.departmentId))
    .where(and(eq(invitations.tokenHash, hashToken(token)), hasStatus('PENDING')))

function refuseClosed({ departmentClosedAt }: { departmentClosedAt: Date | null }) {
  if (departmentClosedAt) throw apiError('DEPARTMENT_CLOSED', { message: UNUSABLE_INVITATION })
}

/** 登録の画面に出す、招待の内容。使えない招待なら undefined */
export async function findInvitation(token: string) {
  const [invitation] = await selectUsable(authDb(), token)
  if (!invitation) return undefined
  refuseClosed(invitation)
  const { email, role, departmentName } = invitation
  return { email, role, departmentName }
}

/**
 * 招待から登録し、登録したメールアドレスを返す。使えない招待なら undefined（account.md 8 章・10.1）。
 * 1 つのトランザクションで行うので、途中で失敗したら何も残らず、招待をもう一度使える。
 */
export async function register({ token, password, ...names }: Registration) {
  // 時間のかかる計算は、行をロックする前に済ませる
  const passwordHash = await hashPassword(password)

  return authDb()
    .transaction(async (tx) => {
      // 同時に送られた 2 つ目は、ここで 1 つ目が終わるのを待ち、登録済みと分かって 0 行になる
      const [invitation] = await selectUsable(tx, token).for('update', { of: invitations })
      if (!invitation) return undefined
      refuseClosed(invitation)
      const { id, email, role, departmentId, guardianId, invitedBy: actorId } = invitation

      const [user] = await tx
        .insert(users)
        .values({
          ...names,
          name: `${names.familyName} ${names.givenName}`,
          nameKana: `${names.familyNameKana} ${names.givenNameKana}`,
          email,
          // リンクが届いたことが、本人の確認になる（account.md 5.2）
          emailVerified: true,
        })
        .returning({ id: users.id })
      const userId = user!.id
      await tx.insert(accounts).values({
        userId,
        providerId: 'credential',
        accountId: String(userId),
        password: passwordHash,
      })

      const granted: { role: Role; departmentId: number | null }[] = [
        { role: 'CLUB_MEMBER', departmentId: null },
      ]
      if (role !== 'CLUB_MEMBER') granted.push({ role, departmentId })
      await tx.insert(memberships).values(granted.map((membership) => ({ userId, ...membership })))
      await tx.insert(roleChangeLogs).values(
        granted.map((membership) => ({
          actorId,
          targetUserId: userId,
          action: 'GRANT' as const,
          ...membership,
        })),
      )

      if (guardianId !== null) {
        // 保護者が同時にクラブをやめる処理とすれ違わないよう、行をロックしてから確かめる
        await tx.select({ id: users.id }).from(users).where(eq(users.id, guardianId)).for('share')
        if (await canBeGuardian(tx, guardianId)) {
          await tx.insert(guardianStudents).values({ guardianId, studentId: userId })
          await tx
            .insert(roleChangeLogs)
            .values({ actorId, targetUserId: userId, action: 'LINK', relatedUserId: guardianId })
        }
      }

      await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, id))
      return { email }
    })
    .catch((error: unknown) => {
      if (!isRejectedBy(error, 'users_email_unique')) throw error
      throw apiError('ALREADY_REGISTERED', {
        message: 'このメールアドレスは登録済みです。ログインしてください',
      })
    })
}
