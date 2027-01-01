import type { H3Event } from 'h3'
import { apiError } from './api-error.ts'

declare module 'h3' {
  interface H3EventContext {
    /** ログイン中の人の ID。server/middleware/api.ts が入れる */
    userId?: number
  }
}

/** ログイン中の人の ID。ログインしていなければ 401 */
export function requireUserId(event: H3Event): number {
  const { userId } = event.context
  if (userId === undefined) throw apiError('UNAUTHORIZED')
  return userId
}
