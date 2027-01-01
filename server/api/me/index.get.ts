import { asc, eq, or } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import type { Viewer } from '../../../shared/navigation.ts'
import {
  clubSettings,
  departments,
  guardianStudents,
  memberships,
  users,
} from '../../db/schema/index.ts'
import { apiError } from '../../utils/api-error.ts'
import { withUser } from '../../utils/db.ts'
import { requireUserId } from '../../utils/require-user.ts'

/** 自分の名前・所属・子どもかどうか（ACC-05・ACC-06） */
export default defineEventHandler((event) => {
  const userId = requireUserId(event)
  return withUser(userId, async (tx) => {
    const [user] = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.id, userId))
    // ログインの確かめのあとで、クラブをやめた
    if (!user) throw apiError('UNAUTHORIZED')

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

    const [club] = await tx.select({ name: clubSettings.name }).from(clubSettings)

    // 閉鎖した部門は、事務局以外には名前が読めず（NULL）、事務局には閉鎖した日時が入っている
    const active = mine.filter((m) => !m.departmentId || (m.departmentName && !m.closedAt))
    const viewer: Viewer = {
      roles: [...new Set(active.map((m) => m.role))],
      // 部門が閉鎖しても、子どもの制限は外さない（account.md 1.3）
      isChild: mine.some((m) => m.role === 'STUDENT') || family.some((f) => f.studentId === userId),
      hasChildren: family.some((f) => f.guardianId === userId),
    }
    return {
      ...user,
      ...viewer,
      clubName: club?.name ?? null,
      memberships: active.map(({ role, departmentId, departmentName }) => ({
        role,
        departmentId,
        departmentName,
      })),
    }
  })
})
