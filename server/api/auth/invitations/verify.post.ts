import { defineEventHandler } from 'h3'
import { linkSchema } from '../../../../shared/validation/registration.ts'
import { apiError } from '../../../utils/api-error.ts'
import { tryLink } from '../../../utils/auth/link.ts'
import { findInvitation, UNUSABLE_INVITATION } from '../../../utils/auth/registration.ts'
import { readValidBody } from '../../../utils/validate.ts'

/** 招待のリンクを確かめて、内容を返す（ACC-01）。URL に入れるとログに残るので、リンクの値は本文で受け取る */
export default defineEventHandler(async (event) => {
  const { token } = await readValidBody(event, linkSchema)
  const invitation = await tryLink(event, () => findInvitation(token))
  if (!invitation) throw apiError('NOT_FOUND', { message: UNUSABLE_INVITATION })
  return invitation
})
