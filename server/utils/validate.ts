import { readBody, type H3Event } from 'h3'
import type { ZodType } from 'zod'
import { apiError } from './api-error.ts'

/** リクエストの本文を、shared/ の入力の決まりで確かめて返す。決まりにない項目は捨てる（API の共通の決まり 4 章） */
export async function readValidBody<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  const result = schema.safeParse(await readBody(event))
  if (result.success) return result.data
  throw apiError('VALIDATION_ERROR', {
    details: result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
  })
}
