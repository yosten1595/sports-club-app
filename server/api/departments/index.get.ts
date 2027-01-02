import { isNotNull, isNull } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { departments } from '../../db/schema/index.ts'
import { withUser } from '../../utils/db.ts'
import { selectDepartments } from '../../utils/departments.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidQuery } from '../../utils/validate.ts'

const querySchema = z.object({ status: z.enum(['ACTIVE', 'CLOSED']).optional() })

/** 部門の一覧（ADM-02） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const { status } = readValidQuery(event, querySchema)
  const where = status && (status === 'ACTIVE' ? isNull : isNotNull)(departments.closedAt)
  return { items: await withUser(userId, (tx) => selectDepartments(tx, where)) }
})
