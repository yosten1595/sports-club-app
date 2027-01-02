import { defineEventHandler } from 'h3'
import { canCreateChild } from '../../../../shared/navigation.ts'
import { AFFILIATION_MESSAGE, childSchema } from '../../../../shared/validation/child.ts'
import { apiError } from '../../../utils/api-error.ts'
import { createChild } from '../../../utils/auth/children.ts'
import { readChild } from '../../../utils/children.ts'
import { withUser } from '../../../utils/db.ts'
import { requireAdult } from '../../../utils/require-adult.ts'
import { readValidBody } from '../../../utils/validate.ts'
import { isClosed, selectMemberships } from '../../../utils/viewer.ts'

/** 子のアカウントを作る（ACC-02）。決まりは account.md 5.7 */
export default defineEventHandler(async (event) => {
  const { userId, viewer } = await requireAdult(event)
  if (!canCreateChild(viewer)) throw apiError('FORBIDDEN')
  const input = await readValidBody(event, childSchema)

  const { departmentId } = input
  if (departmentId !== null) {
    // 選べるのは、自分が保護者として所属している部門だけ。指導者として所属しているだけの部門は選べない
    const mine = await withUser(userId, (tx) => selectMemberships(tx, [userId]))
    const own = mine.find((m) => m.role === 'GUARDIAN' && m.departmentId === departmentId)
    if (!own) {
      throw apiError('VALIDATION_ERROR', {
        details: [{ field: 'departmentId', message: AFFILIATION_MESSAGE }],
      })
    }
    if (isClosed(own)) throw apiError('DEPARTMENT_CLOSED')
  }

  const childId = await createChild(userId, input)
  return withUser(userId, (tx) => readChild(tx, userId, childId))
})
