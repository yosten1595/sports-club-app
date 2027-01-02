import type { H3Event } from 'h3'
import { safePathOf } from './api-path.ts'

/**
 * リクエストごとに、1 行の JSON をログに残す（API の共通の決まり 12 章）。応答を返し終わったときに書く。
 * 画面の部品のファイル（/_nuxt/ など）は、数が多いだけなので残さない。
 */
export function logRequest(event: H3Event) {
  const path = safePathOf(event)
  if (path.startsWith('/_')) return
  const startedAt = Date.now()
  event.node.res.once('close', () => {
    console.log(
      JSON.stringify({
        time: new Date(startedAt).toISOString(),
        method: event.method,
        path,
        status: event.node.res.statusCode,
        ms: Date.now() - startedAt,
        userId: event.context.userId ?? null,
      }),
    )
  })
}
