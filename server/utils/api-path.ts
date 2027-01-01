import type { H3Event } from 'h3'

/** リクエストの URL から、? の後ろを除いたもの */
export const pathOf = (event: H3Event) => event.path.split('?')[0]!

export const isApiPath = (event: H3Event) => /^\/+api(\/|$)/i.test(pathOf(event))
