import { defineEventHandler, setResponseStatus } from 'h3'
import { passwordResetSchema } from '../../../../shared/validation/password-reset.ts'
import { apiError } from '../../../utils/api-error.ts'
import { tryLink } from '../../../utils/auth/link.ts'
import { resetPassword, UNUSABLE_RESET_LINK } from '../../../utils/auth/password-reset.ts'
import { readValidBody } from '../../../utils/validate.ts'

/** 新しいパスワードにする（ACC-04）。ログインはせず、画面はログイン画面を開く */
export default defineEventHandler(async (event) => {
  const input = await readValidBody(event, passwordResetSchema)
  // 使えないリンクを undefined にして、回数に数える
  const isReset = await tryLink(event, async () => (await resetPassword(input)) || undefined)
  if (!isReset) throw apiError('NOT_FOUND', { message: UNUSABLE_RESET_LINK })
  setResponseStatus(event, 204)
  return null
})
