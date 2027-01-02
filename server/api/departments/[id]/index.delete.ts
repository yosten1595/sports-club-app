import { eq } from 'drizzle-orm'
import { defineEventHandler, setResponseStatus } from 'h3'
import { departments } from '../../../db/schema/index.ts'
import { apiError, isStillReferenced } from '../../../utils/api-error.ts'
import { withUser } from '../../../utils/db.ts'
import { requireOffice } from '../../../utils/require-office.ts'
import { readId } from '../../../utils/validate.ts'

/**
 * 作り間違えた部門を消す（ADM-02）。使われているかは、先に数えず、DB の外部キーだけで見分ける。
 * 数えた直後に所属が付いても、間違えて消さないため。部門を指すテーブルが増えても、ここは直さなくてよい。
 */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const id = readId(event)
  const deleted = await withUser(userId, (tx) =>
    tx.delete(departments).where(eq(departments.id, id)).returning({ id: departments.id }),
  ).catch((error: unknown) => {
    throw isStillReferenced(error) ? apiError('DEPARTMENT_IN_USE') : error
  })
  if (!deleted.length) throw apiError('NOT_FOUND')
  setResponseStatus(event, 204)
  return null
})
