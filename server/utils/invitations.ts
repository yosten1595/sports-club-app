import { and, eq, gt, isNotNull, isNull, lte, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { InvitationStatus } from '../../shared/validation/invitation.ts'
import type { UserTransaction } from '../db/client.ts'
import { clubSettings, departments, invitations, users } from '../db/schema/index.ts'
import { withUser } from './db.ts'
import { sendInvitation } from './invitation-link.ts'

/** まだ登録も取り消しもされていない招待（期限切れを含む） */
export const isOpen = and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt))

/** その状態の招待を選ぶ条件。下の statusOf と同じ決まり */
export const hasStatus = (status: InvitationStatus): SQL | undefined =>
  ({
    ACCEPTED: isNotNull(invitations.acceptedAt),
    REVOKED: isNotNull(invitations.revokedAt),
    EXPIRED: and(isOpen, lte(invitations.expiresAt, new Date())),
    PENDING: and(isOpen, gt(invitations.expiresAt, new Date())),
  })[status]

type Dates = Pick<typeof invitations.$inferSelect, 'acceptedAt' | 'revokedAt' | 'expiresAt'>

function statusOf({ acceptedAt, revokedAt, expiresAt }: Dates): InvitationStatus {
  if (acceptedAt) return 'ACCEPTED'
  if (revokedAt) return 'REVOKED'
  return expiresAt.getTime() <= Date.now() ? 'EXPIRED' : 'PENDING'
}

const guardians = alias(users, 'guardians')
const inviters = alias(users, 'inviters')
const registered = alias(users, 'registered')

/** 条件に合う招待を読む準備。並べ方・件数は、呼ぶ側で付ける */
export const selectInvitations = (tx: UserTransaction, where: SQL | undefined) =>
  tx
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      departmentId: invitations.departmentId,
      departmentName: departments.name,
      guardianId: invitations.guardianId,
      guardianName: guardians.name,
      /** 最初の事務局の招待（pnpm office:invite）では null */
      invitedByName: inviters.name,
      registeredUserId: registered.id,
      registeredUserName: registered.name,
      sentAt: invitations.sentAt,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      revokedAt: invitations.revokedAt,
      createdAt: invitations.createdAt,
    })
    .from(invitations)
    .leftJoin(departments, eq(departments.id, invitations.departmentId))
    .leftJoin(guardians, eq(guardians.id, invitations.guardianId))
    .leftJoin(inviters, eq(inviters.id, invitations.invitedBy))
    // 登録した人は、招待したアドレスのまま登録される（account.md 5.2）ので、アドレスで分かる
    .leftJoin(
      registered,
      and(isNotNull(invitations.acceptedAt), eq(registered.email, invitations.email)),
    )
    .where(where)

type InvitationRow = Awaited<ReturnType<typeof selectInvitations>>[number]

/** 招待を、API で返す形にする */
export function toInvitation(row: InvitationRow) {
  const status = statusOf(row)
  return { ...row, status, mailFailed: status === 'PENDING' && !row.sentAt }
}

/**
 * 保存した招待のメールを送り、送れた日時を残して、今の招待を返す。**保存が終わってから**呼ぶ。
 * 送れなくても招待は残し、mailFailed で知らせる（account.md 5.2）。
 */
export async function deliver(userId: number, id: number, token: string, tokenHash: string) {
  const read = async (tx: UserTransaction) =>
    (await selectInvitations(tx, eq(invitations.id, id)))[0]!
  const { row, club } = await withUser(userId, async (tx) => ({
    row: await read(tx),
    club: (await tx.select({ name: clubSettings.name }).from(clubSettings))[0],
  }))
  if (!(await sendInvitation({ ...row, clubName: club?.name ?? null, token }))) {
    return toInvitation(row)
  }
  return withUser(userId, async (tx) => {
    // 送っている間に、ほかの人が送り直していたら、新しいリンクのほうの印は変えない
    await tx
      .update(invitations)
      .set({ sentAt: new Date() })
      .where(and(eq(invitations.id, id), eq(invitations.tokenHash, tokenHash)))
    return toInvitation(await read(tx))
  })
}
