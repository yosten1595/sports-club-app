import { asc, isNotNull, isNull } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { departments } from '../../db/schema/index.ts'
import { withUser } from '../../utils/db.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidQuery } from '../../utils/validate.ts'

const querySchema = z.object({ status: z.enum(['ACTIVE', 'CLOSED']).optional() })

/** 部門の一覧。作った順（ADM-02）。人数は、クラブと部門の管理（SCR-51）の実装で足す */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const { status } = readValidQuery(event, querySchema)
  const items = await withUser(userId, (tx) =>
    tx
      .select({ id: departments.id, name: departments.name, closedAt: departments.closedAt })
      .from(departments)
      .where(status && (status === 'ACTIVE' ? isNull : isNotNull)(departments.closedAt))
      .orderBy(asc(departments.sortOrder), asc(departments.id)),
  )
  return { items }
})
