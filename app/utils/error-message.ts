import type { ApiErrorBody } from '~~/server/utils/api-error'

const bodyOf = (error: unknown) =>
  (error as { data?: Partial<ApiErrorBody> | null } | null | undefined)?.data?.error

/** API のエラーから、画面に出す文を取り出す。つながらないときなど、文がなければ決まった文にする */
export function errorMessage(error: unknown): string {
  const message: unknown = bodyOf(error)?.message
  return typeof message === 'string' ? message : 'うまくいきませんでした。もう一度お試しください'
}

/** 入力の間違いなら、項目ごとの理由。なければ空 */
export const errorDetails = (error: unknown) => bodyOf(error)?.details ?? []

/** API のエラーのコード（NOT_FOUND など）。API から届いたものでなければ undefined */
export const errorCode = (error: unknown) => bodyOf(error)?.code
