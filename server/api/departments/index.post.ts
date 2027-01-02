import { sql } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { departmentSchema } from '../../../shared/validation/department.ts'
import { departments } from '../../db/schema/index.ts'
import { withUser } from '../../utils/db.ts'
import { readDepartment, rethrowDepartmentError } from '../../utils/departments.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidBody } from '../../utils/validate.ts'

/** 部門を追加する（ADM-02）。並びは、いちばん後ろ */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const input = await readValidBody(event, departmentSchema)
  return withUser(userId, async (tx) => {
    const [created] = await tx
      .insert(departments)
      .values({
        ...input,
        sortOrder: sql`(SELECT coalesce(max(sort_order), 0) + 1 FROM departments)`,
      })
      .returning({ id: departments.id })
    return readDepartment(tx, created!.id)
  }).catch(rethrowDepartmentError)
})
