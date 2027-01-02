import { and, eq, exists, isNull, notExists } from 'drizzle-orm'
import { QueryBuilder } from 'drizzle-orm/pg-core'
import type { UserTransaction } from '../db/client.ts'
import { guardianStudents, memberships, users } from '../db/schema/index.ts'

const query = new QueryBuilder()
const hasRole = (role: 'CLUB_MEMBER' | 'STUDENT') =>
  query
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, users.id), eq(memberships.role, role)))

/** 保護者になれる人を選ぶ、users の条件。在籍中の大人で、ロールは問わない（organization.md 5.5） */
export const isPossibleGuardian = and(
  isNull(users.deletedAt),
  exists(hasRole('CLUB_MEMBER')),
  notExists(hasRole('STUDENT')),
  notExists(
    query
      .select({ id: guardianStudents.studentId })
      .from(guardianStudents)
      .where(eq(guardianStudents.studentId, users.id)),
  ),
)

export async function canBeGuardian(tx: UserTransaction, userId: number): Promise<boolean> {
  const found = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), isPossibleGuardian))
  return found.length > 0
}
