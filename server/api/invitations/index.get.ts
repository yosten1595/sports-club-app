import { and, desc, lt } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { INVITATION_STATUSES } from '../../../shared/validation/invitation.ts'
import { invitations } from '../../db/schema/index.ts'
import { withUser } from '../../utils/db.ts'
import { hasStatus, selectInvitations, toInvitation } from '../../utils/invitations.ts'
import { pageQuery, toPage } from '../../utils/paging.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidQuery } from '../../utils/validate.ts'

const querySchema = z.object({ status: z.enum(INVITATION_STATUSES).optional(), ...pageQuery })

/** 招待の一覧。新しい順（ADM-03） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const { status, cursor, limit } = readValidQuery(event, querySchema)
  const rows = await withUser(userId, (tx) =>
    selectInvitations(
      tx,
      and(status && hasStatus(status), cursor ? lt(invitations.id, cursor) : undefined),
    )
      .orderBy(desc(invitations.id))
      .limit(limit + 1),
  )
  return toPage(rows.map(toInvitation), limit)
})
