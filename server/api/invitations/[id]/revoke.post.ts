import { and, eq } from 'drizzle-orm'
import { defineEventHandler, setResponseStatus } from 'h3'
import { invitations } from '../../../db/schema/index.ts'
import { apiError } from '../../../utils/api-error.ts'
import { withUser } from '../../../utils/db.ts'
import { isOpen } from '../../../utils/invitations.ts'
import { requireOffice } from '../../../utils/require-office.ts'
import { readId } from '../../../utils/validate.ts'

/** 取り消す。リンクはすぐに使えなくなる（ADM-03） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const id = readId(event)
  await withUser(userId, async (tx) => {
    const changed = await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, id), isOpen))
      .returning({ id: invitations.id })
    if (changed.length) return
    const found = await tx
      .select({ id: invitations.id })
      .from(invitations)
      .where(eq(invitations.id, id))
    throw apiError(found.length ? 'INVITATION_CLOSED' : 'NOT_FOUND')
  })
  setResponseStatus(event, 204)
  return null
})
