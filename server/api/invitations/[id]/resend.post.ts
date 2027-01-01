import { and, eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { departments, invitations } from '../../../db/schema/index.ts'
import { apiError } from '../../../utils/api-error.ts'
import { withUser } from '../../../utils/db.ts'
import { createLink } from '../../../utils/invitation-link.ts'
import { deliver, isOpen } from '../../../utils/invitations.ts'
import { requireOffice } from '../../../utils/require-office.ts'
import { readId } from '../../../utils/validate.ts'

/** 新しいリンクで送り直す。前のリンクは使えなくなり、期限は 7 日に戻る（ADM-03） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const id = readId(event)
  const { token, stored } = createLink()

  await withUser(userId, async (tx) => {
    const [found] = await tx
      .select({ closedAt: departments.closedAt })
      .from(invitations)
      .leftJoin(departments, eq(departments.id, invitations.departmentId))
      .where(eq(invitations.id, id))
    if (!found) throw apiError('NOT_FOUND')

    // 「まだ使えるか」は、変えるのと同時に確かめる。先に読むと、その間の登録・取り消しに気づけない
    const changed = await tx
      .update(invitations)
      .set({ ...stored, sentAt: null })
      .where(and(eq(invitations.id, id), isOpen))
      .returning({ id: invitations.id })
    if (!changed.length) throw apiError('INVITATION_CLOSED')
    if (found.closedAt) throw apiError('DEPARTMENT_CLOSED')
  })
  return deliver(userId, id, token, stored.tokenHash)
})
