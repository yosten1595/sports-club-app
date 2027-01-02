import type { H3Event } from 'h3'

/** リクエストの URL から、? の後ろを除いたもの */
export const pathOf = (event: H3Event) => event.path.split('?')[0]!

export const isApiPath = (event: H3Event) => /^\/+api(\/|$)/i.test(pathOf(event))

/** ログに残してよい URL。招待・パスワードの再設定のリンクの値は伏せる（account.md 6 章） */
export const safePathOf = (event: H3Event) =>
  pathOf(event).replace(/^(\/+(?:invite|password\/+reset)\/+).+/i, '$1***')
