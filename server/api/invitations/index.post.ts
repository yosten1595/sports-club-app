import { and, eq, isNull } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { GUARDIAN_MESSAGE, invitationSchema } from '../../../shared/validation/invitation.ts'
import type { UserTransaction } from '../../db/client.ts'
import {
  departments,
  guardianStudents,
  invitations,
  memberships,
  users,
} from '../../db/schema/index.ts'
import { apiError, isRejectedBy } from '../../utils/api-error.ts'
import { withUser } from '../../utils/db.ts'
import { createLink } from '../../utils/invitation-link.ts'
import { deliver } from '../../utils/invitations.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidBody } from '../../utils/validate.ts'

const invalid = (field: string, message: string) =>
  apiError('VALIDATION_ERROR', { details: [{ field, message }] })

/** 保護者になれるのは、在籍中の大人。ロールは問わない（organization.md 5.5） */
async function canBeGuardian(tx: UserTransaction, userId: number): Promise<boolean> {
  const roles = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .innerJoin(users, and(eq(users.id, memberships.userId), isNull(users.deletedAt)))
    .where(eq(memberships.userId, userId))
  const parents = await tx
    .select()
    .from(guardianStudents)
    .where(eq(guardianStudents.studentId, userId))
    .limit(1)
  return (
    roles.some(({ role }) => role === 'CLUB_MEMBER') &&
    !roles.some(({ role }) => role === 'STUDENT') &&
    parents.length === 0
  )
}

/** 招待して、リンクの入ったメールを送る（ADM-03）。決まりは account.md 5.2 */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const input = await readValidBody(event, invitationSchema)
  const { token, stored } = createLink()

  const id = await withUser(userId, async (tx) => {
    const { email, departmentId, guardianId } = input
    if (departmentId !== null) {
      const [department] = await tx
        .select({ closedAt: departments.closedAt })
        .from(departments)
        .where(eq(departments.id, departmentId))
      if (!department) throw invalid('departmentId', '範囲を選んでください')
      if (department.closedAt) throw apiError('DEPARTMENT_CLOSED')
    }
    if (guardianId !== null && !(await canBeGuardian(tx, guardianId))) {
      throw invalid('guardianId', GUARDIAN_MESSAGE)
    }
    const [same] = await tx
      .select({ deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.email, email))
    if (same) throw apiError(same.deletedAt ? 'FORMER_MEMBER' : 'ALREADY_REGISTERED')

    const [created] = await tx
      .insert(invitations)
      .values({ ...input, ...stored, invitedBy: userId })
      .returning({ id: invitations.id })
    return created!.id
  }).catch((error: unknown) => {
    // 同時に 2 回送られても 1 つしか作られないよう、DB の制約だけで見分ける
    if (isRejectedBy(error, 'invitations_open_email_unique')) throw apiError('INVITATION_EXISTS')
    throw error
  })
  return deliver(userId, id, token, stored.tokenHash)
})
