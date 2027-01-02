import { and, eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { departmentSchema } from '../../../../shared/validation/department.ts'
import { departments } from '../../../db/schema/index.ts'
import { apiError } from '../../../utils/api-error.ts'
import { withUser } from '../../../utils/db.ts'
import { readDepartment, rethrowDepartmentError } from '../../../utils/departments.ts'
import { requireOffice } from '../../../utils/require-office.ts'
import { readId, readValidBody, versionFields } from '../../../utils/validate.ts'

const bodySchema = departmentSchema.extend(versionFields)

/** 部門の名前・代表番号を変える（ADM-02）。閉鎖した部門も直せる */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const id = readId(event)
  await withUser(userId, (tx) => readDepartment(tx, id))
  const { updatedAt, ...input } = await readValidBody(event, bodySchema)
  return withUser(userId, async (tx) => {
    const changed = await tx
      .update(departments)
      .set(input)
      .where(and(eq(departments.id, id), eq(departments.updatedAt, updatedAt)))
      .returning({ id: departments.id })
    const department = await readDepartment(tx, id)
    if (!changed.length) throw apiError('CONFLICT')
    return department
  }).catch(rethrowDepartmentError)
})
