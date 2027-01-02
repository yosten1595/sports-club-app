import { getQuery, getRouterParam, readBody, type H3Event } from 'h3'
import { z, type ZodType } from 'zod'
import { apiError } from './api-error.ts'

/** リクエストの本文を、shared/ の入力の決まりで確かめて返す。決まりにない項目は捨てる（API の共通の決まり 4 章） */
export async function readValidBody<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  return validate(await readBody(event), schema)
}

/** URL の ? の後ろを確かめて返す */
export const readValidQuery = <T>(event: H3Event, schema: ZodType<T>): T =>
  validate(getQuery(event), schema)

/** URL の中の ID。数でなければ、そのデータはないので 404 */
export function readId(event: H3Event): number {
  const value = getRouterParam(event, 'id') ?? ''
  if (!/^[1-9]\d{0,14}$/.test(value)) throw apiError('NOT_FOUND')
  return Number(value)
}

/** 画面が読み込んだときの updatedAt。何人かで変えるものを直す API が受け取る（API の共通の決まり 7.1） */
export const versionFields = {
  updatedAt: z.iso.datetime('読み込み直してください').transform((text) => new Date(text)),
}

/** 値を確かめて返す。だめなら、項目ごとの理由を付けた 400 */
export function validate<T>(value: unknown, schema: ZodType<T>): T {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  throw apiError('VALIDATION_ERROR', {
    details: result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
  })
}
