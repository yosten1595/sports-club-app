import { setResponseHeader, type H3Event } from 'h3'
import { apiError } from './api-error.ts'

/** 回数が多すぎるときのエラー。待つ時間を、ヘッダーと文に入れる */
export function tooManyRequests(event: H3Event, waitSeconds: number) {
  setResponseHeader(event, 'retry-after', waitSeconds)
  return apiError('TOO_MANY_REQUESTS', {
    message: `回数が多すぎます。${Math.ceil(waitSeconds / 60)} 分ほど待ってからお試しください`,
  })
}
