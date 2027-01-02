import { defineEventHandler, setResponseStatus } from 'h3'
import { resetRequestSchema } from '../../../../shared/validation/password-reset.ts'
import { describeError } from '../../../utils/api-error.ts'
import { sendPasswordReset } from '../../../utils/auth/password-reset.ts'
import { countResetRequest } from '../../../utils/auth/rate-limit.ts'
import { tooManyRequests } from '../../../utils/too-many-requests.ts'
import { readValidBody } from '../../../utils/validate.ts'

/** 再設定のメールを頼む（ACC-04）。登録の有無が分からないよう、いつも同じ応答を、同じ速さで返す */
export default defineEventHandler(async (event) => {
  const { email } = await readValidBody(event, resetRequestSchema)
  const waitSeconds = await countResetRequest(email)
  if (waitSeconds !== undefined) throw tooManyRequests(event, waitSeconds)

  // わざと待たない。失敗しても、応答では知らせない
  sendPasswordReset(email).catch((error: unknown) => {
    console.error(`[再設定] メールを送れませんでした\n${describeError(error)}`)
  })
  setResponseStatus(event, 204)
  return null
})
