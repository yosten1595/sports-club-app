import { and, asc, eq, type SQL, sql } from 'drizzle-orm'
import type { UserTransaction } from '../db/client.ts'
import {
  contactDirectory,
  departments,
  invitations,
  memberships,
  roleChangeLogs,
} from '../db/schema/index.ts'
import { apiError, isRejectedBy } from './api-error.ts'
import { formatPhone } from './phone.ts'

/** その部門を指している行の数。件数は、事務局だけが数えられる（RLS） */
const countOf = (table: typeof memberships | typeof invitations | typeof roleChangeLogs) =>
  sql<number>`(SELECT count(*)::int FROM ${table} WHERE ${table.departmentId} = ${departments.id})`

/** 事務局に見せる部門。作った順（ADM-02） */
export async function selectDepartments(tx: UserTransaction, where?: SQL) {
  const rows = await tx
    .select({
      id: departments.id,
      name: departments.name,
      representativePhone: contactDirectory.phone,
      closedAt: departments.closedAt,
      updatedAt: departments.updatedAt,
      // 指導者と保護者を兼ねる人も、1 人と数える
      memberCount: sql<number>`(SELECT count(DISTINCT ${memberships.userId})::int FROM ${memberships} WHERE ${memberships.departmentId} = ${departments.id})`,
      /** 1 つでもあれば削除できない（organization.md 5.2） */
      usage: {
        memberships: countOf(memberships),
        invitations: countOf(invitations),
        roleChangeLogs: countOf(roleChangeLogs),
      },
    })
    .from(departments)
    .innerJoin(
      contactDirectory,
      and(eq(contactDirectory.kind, 'DEPARTMENT'), eq(contactDirectory.id, departments.id)),
    )
    .where(where)
    .orderBy(asc(departments.sortOrder), asc(departments.id))
  return rows.map(({ representativePhone: phone, ...row }) => ({
    ...row,
    representativePhone: phone && formatPhone(phone),
  }))
}

export async function readDepartment(tx: UserTransaction, id: number) {
  const [department] = await selectDepartments(tx, eq(departments.id, id))
  if (!department) throw apiError('NOT_FOUND')
  return department
}

/** 同じ名前の部門があって保存できなかったときは、409 にする。同時に保存されても、DB の制約が見分ける */
export function rethrowDepartmentError(error: unknown): never {
  if (isRejectedBy(error, 'departments_name_unique')) throw apiError('DEPARTMENT_NAME_TAKEN')
  throw error
}
