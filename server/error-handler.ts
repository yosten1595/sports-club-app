import { send, setResponseStatus, type H3Error, type H3Event } from 'h3'
import { describeError, toErrorResponse } from './utils/api-error.ts'
import { isApiPath } from './utils/api-path.ts'

/**
 * API のエラーを、共通の形の JSON で返す（API の共通の決まり 5 章）。画面のエラーは Nuxt に任せる。
 * nuxt.config.ts で、Nuxt のエラーの処理より前に入れている。
 */
export default async function handleApiError(error: H3Error, event: H3Event) {
  if (!isApiPath(event) || event.handled) return
  const { status, body } = toErrorResponse(error)
  if (status >= 500) {
    const path = event.path.split('?')[0]
    console.error(`[API のエラー] ${event.method} ${path}\n${describeError(error.cause ?? error)}`)
  }
  setResponseStatus(event, status)
  await send(event, JSON.stringify(body), 'application/json')
}
