import { send, setResponseStatus, type H3Error, type H3Event } from 'h3'
import { describeError, toErrorResponse } from './utils/api-error.ts'
import { isApiPath, safePathOf } from './utils/api-path.ts'

const logError = (label: string, error: H3Error, event: H3Event) =>
  console.error(
    `[${label}] ${event.method} ${safePathOf(event)}\n${describeError(error.cause ?? error)}`,
  )

/**
 * API のエラーを、共通の形の JSON で返す（API の共通の決まり 5 章）。画面のエラーは Nuxt に任せる。
 * nuxt.config.ts で、Nuxt のエラーの処理より前に入れている。
 */
export default async function handleError(error: H3Error, event: H3Event) {
  if (event.handled) return
  if (!isApiPath(event)) {
    // Nuxt は、思わぬエラーの URL をそのままログに出す。リンクの値が残らないよう、先に伏せて書き、Nuxt には書かせない
    // （開発中は、Nuxt のくわしいエラーの画面を使いたいので、そのまま任せる）
    if (!import.meta.dev && (error.unhandled || error.fatal)) {
      logError('画面のエラー', error, event)
      // 中身を画面に出さない
      if (error.unhandled) Object.assign(error, { message: 'Server Error', data: undefined })
      Object.assign(error, { unhandled: false, fatal: false })
    }
    return
  }
  const { status, body } = toErrorResponse(error)
  if (status >= 500) logError('API のエラー', error, event)
  setResponseStatus(event, status)
  await send(event, JSON.stringify(body), 'application/json')
}
