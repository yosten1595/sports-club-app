import { defineEventHandler, setResponseStatus } from 'h3'
import { childPasswordSchema } from '../../../../../shared/validation/child.ts'
import { apiError } from '../../../../utils/api-error.ts'
import { resetChildPassword } from '../../../../utils/auth/children.ts'
import { readChild } from '../../../../utils/children.ts'
import { withUser } from '../../../../utils/db.ts'
import { requireAdult } from '../../../../utils/require-adult.ts'
import { readId, readValidBody } from '../../../../utils/validate.ts'

/** ログイン ID だけの子のパスワードを設定し直す（ACC-04）。家族の中のことなので、記録には残さない */
export default defineEventHandler(async (event) => {
  const { userId } = await requireAdult(event)
  const childId = readId(event)
  const child = await withUser(userId, (tx) => readChild(tx, userId, childId))
  // メールアドレスのある子は、自分のメールで再設定する
  if (child.email !== null) throw apiError('FORBIDDEN')
  const { password } = await readValidBody(event, childPasswordSchema)
  await resetChildPassword(childId, password)
  setResponseStatus(event, 204)
  return null
})
