import { and, eq, isNull } from 'drizzle-orm'
import type { UserTransaction } from '../db/client.ts'
import { guardianStudents, memberships, users } from '../db/schema/index.ts'

/** 保護者になれるのは、在籍中の大人。ロールは問わない（organization.md 5.5） */
export async function canBeGuardian(tx: UserTransaction, userId: number): Promise<boolean> {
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
