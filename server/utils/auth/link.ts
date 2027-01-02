import type { H3Event } from 'h3'
import { tooManyRequests } from '../too-many-requests.ts'
import { clientIp } from './client-ip.ts'
import { countLink } from './rate-limit.ts'

/**
 * メールのリンクを使う処理 run を、回数を数えながら行う（account.md 5.6）。上限を超えていたら 429。
 * 数えたまま残すのは、run が undefined（使えないリンク）を返したときだけ。
 */
export async function tryLink<T>(
  event: H3Event,
  run: () => Promise<T | undefined>,
): Promise<T | undefined> {
  const counted = await countLink(clientIp(event))
  if ('waitSeconds' in counted) throw tooManyRequests(event, counted.waitSeconds)
  let isUnusable = false
  try {
    const result = await run()
    isUnusable = result === undefined
    return result
  } finally {
    if (!isUnusable) await counted.succeeded()
  }
}
