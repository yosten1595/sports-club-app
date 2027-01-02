import { asc, eq, inArray, or } from 'drizzle-orm'
import type { Viewer } from '../../shared/navigation.ts'
import type { Membership } from '../../shared/roles.ts'
import type { UserTransaction } from '../db/client.ts'
import { departments, guardianStudents, memberships } from '../db/schema/index.ts'

interface MembershipRow extends Membership {
  closedAt: Date | null
}

/** その人たちの所属。部門の並び順。閉鎖した部門のものも入る */
export const selectMemberships = (tx: UserTransaction, userIds: number[]) =>
  tx
    .select({
      userId: memberships.userId,
      role: memberships.role,
      departmentId: memberships.departmentId,
      departmentName: departments.name,
      closedAt: departments.closedAt,
    })
    .from(memberships)
    .leftJoin(departments, eq(departments.id, memberships.departmentId))
    .where(inArray(memberships.userId, userIds))
    .orderBy(asc(departments.sortOrder), asc(memberships.id))

/** 閉鎖した部門の所属か。事務局以外には部門の名前が読めず（NULL）、事務局には閉鎖した日時が入っている */
export const isClosed = ({ departmentId, departmentName, closedAt }: MembershipRow) =>
  departmentId !== null && (departmentName === null || closedAt !== null)

/** 閉鎖した部門の所属を除いて、画面に渡す形にする */
export const activeMemberships = (rows: readonly MembershipRow[]): Membership[] =>
  rows
    .filter((row) => !isClosed(row))
    .map(({ role, departmentId, departmentName }) => ({ role, departmentId, departmentName }))

/** ログイン中の人のロール・所属・子どもかどうか。閉鎖した部門の所属は入れない */
export async function readViewer(
  tx: UserTransaction,
  userId: number,
): Promise<Viewer & { memberships: Membership[] }> {
  const mine = await selectMemberships(tx, [userId])
  const family = await tx
    .select()
    .from(guardianStudents)
    .where(or(eq(guardianStudents.guardianId, userId), eq(guardianStudents.studentId, userId)))

  const active = activeMemberships(mine)
  return {
    roles: [...new Set(active.map((m) => m.role))],
    // 部門が閉鎖しても、子どもの制限は外さない（account.md 1.3）
    isChild: mine.some((m) => m.role === 'STUDENT') || family.some((f) => f.studentId === userId),
    hasChildren: family.some((f) => f.guardianId === userId),
    memberships: active,
  }
}
