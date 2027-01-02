import { and, asc, eq, isNull } from 'drizzle-orm'
import type { UserTransaction } from '../db/client.ts'
import { guardianStudents, users } from '../db/schema/index.ts'
import { apiError } from './api-error.ts'
import { activeMemberships, selectMemberships } from './viewer.ts'

/**
 * 自分の子。作った順。childId を渡すと、その子だけにする。
 * 事務局には、DB の制限（RLS）がかかっても全員が見えるので、親子の結び付きをここで必ず確かめる。
 */
export async function readChildren(tx: UserTransaction, guardianId: number, childId?: number) {
  const children = await tx
    .select({
      id: users.id,
      familyName: users.familyName,
      givenName: users.givenName,
      familyNameKana: users.familyNameKana,
      givenNameKana: users.givenNameKana,
      name: users.name,
      nameKana: users.nameKana,
      email: users.email,
      loginId: users.loginId,
    })
    .from(guardianStudents)
    .innerJoin(users, eq(users.id, guardianStudents.studentId))
    .where(
      and(
        eq(guardianStudents.guardianId, guardianId),
        isNull(users.deletedAt),
        childId === undefined ? undefined : eq(users.id, childId),
      ),
    )
    .orderBy(asc(users.id))
  const rows = await selectMemberships(
    tx,
    children.map(({ id }) => id),
  )
  return children.map((child) => ({
    ...child,
    memberships: activeMemberships(rows.filter(({ userId }) => userId === child.id)),
  }))
}

/** 自分の子。ほかの人の子なら、いないときと同じ 404 */
export async function readChild(tx: UserTransaction, guardianId: number, childId: number) {
  const [child] = await readChildren(tx, guardianId, childId)
  if (!child) throw apiError('NOT_FOUND')
  return child
}
