import { asc, eq, or } from 'drizzle-orm'
import type { Viewer } from '../../shared/navigation.ts'
import type { Membership } from '../../shared/roles.ts'
import type { UserTransaction } from '../db/client.ts'
import { departments, guardianStudents, memberships } from '../db/schema/index.ts'

/** ログイン中の人のロール・所属・子どもかどうか。閉鎖した部門の所属は入れない */
export async function readViewer(
  tx: UserTransaction,
  userId: number,
): Promise<Viewer & { memberships: Membership[] }> {
  const mine = await tx
    .select({
      role: memberships.role,
      departmentId: memberships.departmentId,
      departmentName: departments.name,
      closedAt: departments.closedAt,
    })
    .from(memberships)
    .leftJoin(departments, eq(departments.id, memberships.departmentId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(departments.sortOrder), asc(memberships.id))
  const family = await tx
    .select()
    .from(guardianStudents)
    .where(or(eq(guardianStudents.guardianId, userId), eq(guardianStudents.studentId, userId)))

  // 閉鎖した部門は、事務局以外には名前が読めず（NULL）、事務局には閉鎖した日時が入っている
  const active = mine.filter((m) => !m.departmentId || (m.departmentName && !m.closedAt))
  return {
    roles: [...new Set(active.map((m) => m.role))],
    // 部門が閉鎖しても、子どもの制限は外さない（account.md 1.3）
    isChild: mine.some((m) => m.role === 'STUDENT') || family.some((f) => f.studentId === userId),
    hasChildren: family.some((f) => f.guardianId === userId),
    memberships: active.map(({ role, departmentId, departmentName }) => ({
      role,
      departmentId,
      departmentName,
    })),
  }
}
