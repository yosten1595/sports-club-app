import { defineEventHandler } from 'h3'
import { registrationSchema } from '../../../../shared/validation/registration.ts'
import { apiError, describeError } from '../../../utils/api-error.ts'
import { tryLink } from '../../../utils/auth/link.ts'
import { register, UNUSABLE_INVITATION } from '../../../utils/auth/registration.ts'
import { logIn } from '../../../utils/auth/session.ts'
import { readValidBody } from '../../../utils/validate.ts'

/** 招待から登録して、ログインした状態にする（ACC-01）。流れは account.md 10.1 */
export default defineEventHandler(async (event) => {
  const input = await readValidBody(event, registrationSchema)
  const registered = await tryLink(event, () => register(input))
  if (!registered) throw apiError('NOT_FOUND', { message: UNUSABLE_INVITATION })

  // 登録はもうできているので、ここで失敗してもエラーにしない。画面は loggedIn が false ならログイン画面を開く
  const loggedIn = await logIn(event, registered.email, input.password).catch((error: unknown) => {
    console.error(`[登録] ログインした状態にできませんでした\n${describeError(error)}`)
    return false
  })
  return { loggedIn }
})
