import { defineEventHandler, setResponseHeader, setResponseStatus } from 'h3'
import { loginSchema } from '../../../shared/validation/auth.ts'
import { apiError } from '../../utils/api-error.ts'
import { clientIp } from '../../utils/auth/client-ip.ts'
import { countLogin } from '../../utils/auth/rate-limit.ts'
import { logIn } from '../../utils/auth/session.ts'
import { readValidBody } from '../../utils/validate.ts'

/** ログインする（ACC-03）。流れは account.md 10.2 */
export default defineEventHandler(async (event) => {
  const { account, password } = await readValidBody(event, loginSchema)

  const counted = await countLogin(clientIp(event), account)
  if ('waitSeconds' in counted) {
    setResponseHeader(event, 'retry-after', counted.waitSeconds)
    const minutes = Math.ceil(counted.waitSeconds / 60)
    throw apiError('TOO_MANY_REQUESTS', {
      message: `回数が多すぎます。${minutes} 分ほど待ってからお試しください`,
    })
  }

  if (!(await logIn(event, account, password))) throw apiError('INVALID_CREDENTIALS')
  await counted.succeeded()
  setResponseStatus(event, 204)
  return null
})
