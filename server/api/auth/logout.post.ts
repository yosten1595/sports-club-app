import { defineEventHandler, setResponseStatus } from 'h3'
import { logOut } from '../../utils/auth/session.ts'

/** この端末だけログアウトする（ACC-03） */
export default defineEventHandler(async (event) => {
  await logOut(event)
  setResponseStatus(event, 204)
  return null
})
