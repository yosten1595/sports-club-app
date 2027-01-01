import { isIPv4, isIPv6 } from 'node:net'
import { getRequestIP, type H3Event } from 'h3'

/**
 * 利用者の IP アドレス。つないできた相手のものだけを使い、だれでも書き換えられる X-Forwarded-For は見ない。
 * 本番環境を決めたら、そこが付けるヘッダーから取るように直す（account.md 5.6）。
 */
export const clientIp = (event: H3Event) => getRequestIP(event) ?? 'unknown'

/** 回数を数える単位。IPv6 は、1 つの契約で使い放題になる下の 64 ビットを除く（account.md 5.6） */
export function ipUnit(ip: string): string {
  const mapped = ip.replace(/^::ffff:/i, '')
  if (isIPv4(mapped)) return mapped
  const address = ip.split('%')[0]!
  if (!isIPv6(address)) return ip
  // URL にすると、大文字・小文字や 0 の書き方がそろう。「::」は、足りない分の 0 に戻す
  const [head, tail] = new URL(`http://[${address}]`).hostname.slice(1, -1).split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const zeros = Array<string>(8 - left.length - right.length).fill('0')
  const groups = tail === undefined ? left : [...left, ...zeros, ...right]
  return `${groups.slice(0, 4).join(':')}::/64`
}
