// 最初の事務局を招待する処理（account.md 5.3）。招待できるのは事務局だけなので、使い始めるときだけ使う
import { and, eq, isNull, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from '../server/db/schema/index.ts'
import { createLink, sendInvitation } from '../server/utils/invitation-link.ts'

const { clubSettings, invitations, memberships, users } = schema

export type FirstOfficeResult = 'SENT' | 'MAIL_FAILED' | 'OFFICE_EXISTS' | 'ALREADY_REGISTERED'

/** 在籍中の事務局が 1 人もいないときだけ、招待を作ってメールを送る。db は DB の持ち主でつないだもの */
export async function inviteFirstOffice(
  db: NodePgDatabase<typeof schema>,
  email: string,
): Promise<FirstOfficeResult> {
  const { token, stored } = createLink()
  const result = await db.transaction(async (tx) => {
    const club = alias(memberships, 'club')
    const offices = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.role, 'OFFICE')))
      .innerJoin(club, and(eq(club.userId, users.id), eq(club.role, 'CLUB_MEMBER')))
      .where(isNull(users.deletedAt))
      .limit(1)
    if (offices.length) return 'OFFICE_EXISTS'

    const same = await tx.select({ id: users.id }).from(users).where(eq(users.email, email))
    if (same.length) return 'ALREADY_REGISTERED'

    // 前に送った事務局の招待は使えなくする。同じアドレスのほかの招待も、残っていると作れない
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          or(eq(invitations.role, 'OFFICE'), eq(invitations.email, email)),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      )
    await tx.insert(invitations).values({ email, role: 'OFFICE', ...stored })
    const [settings] = await tx.select({ name: clubSettings.name }).from(clubSettings)
    return { clubName: settings?.name ?? null }
  })
  if (typeof result === 'string') return result

  const sent = await sendInvitation({
    email,
    role: 'OFFICE',
    departmentName: null,
    clubName: result.clubName,
    token,
    expiresAt: stored.expiresAt,
  })
  if (!sent) return 'MAIL_FAILED'
  await db
    .update(invitations)
    .set({ sentAt: new Date() })
    .where(eq(invitations.tokenHash, stored.tokenHash))
  return 'SENT'
}
