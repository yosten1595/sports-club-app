import { defineEventHandler } from 'h3'
import { linkSchema } from '../../../../shared/validation/registration.ts'
import { apiError } from '../../../utils/api-error.ts'
import { tryLink } from '../../../utils/auth/link.ts'
import { findResetTarget, UNUSABLE_RESET_LINK } from '../../../utils/auth/password-reset.ts'
import { readValidBody } from '../../../utils/validate.ts'

/** 再設定のリンクを確かめて、だれのものかを返す（ACC-04）。URL に入れるとログに残るので、リンクの値は本文で受け取る */
export default defineEventHandler(async (event) => {
  const { token } = await readValidBody(event, linkSchema)
  const target = await tryLink(event, () => findResetTarget(token))
  if (!target) throw apiError('NOT_FOUND', { message: UNUSABLE_RESET_LINK })
  return target
})
