import { createError, type H3Error } from 'h3'

/** API のエラーのコードと、ステータス・画面に出す文（API の共通の決まり 5 章・各機能定義書の「エラー・例外」） */
const ERRORS = {
  VALIDATION_ERROR: [400, '入力内容を確かめてください'],
  UNAUTHORIZED: [401, 'ログインしてください'],
  INVALID_CREDENTIALS: [401, 'メールアドレス（ログイン ID）またはパスワードが違います'],
  FORBIDDEN: [403, 'この操作はできません'],
  NOT_FOUND: [404, '見つかりませんでした'],
  ALREADY_REGISTERED: [
    409,
    'この人は登録済みです。部門やロールは、ユーザーの詳細で追加してください',
  ],
  FORMER_MEMBER: [409, 'この人は以前の会員です。ユーザーの詳細で戻してください'],
  CONFLICT: [409, 'ほかの人が先に変更しました。読み込み直してください'],
  INVITATION_EXISTS: [409, '招待中です。招待の一覧で再送するか、取り消してください'],
  INVITATION_CLOSED: [409, 'この招待は、もう変更できません'],
  DEPARTMENT_CLOSED: [409, 'この部門は閉鎖されています'],
  DEPARTMENT_NAME_TAKEN: [409, '同じ名前の部門があります'],
  DEPARTMENT_IN_USE: [409, '記録が残っているため削除できません。閉鎖してください'],
  LOGIN_ID_TAKEN: [409, 'このログイン ID は使われています'],
  PAYLOAD_TOO_LARGE: [413, '送る内容が大きすぎます'],
  TOO_MANY_REQUESTS: [429, '回数が多すぎます。しばらく待ってからお試しください'],
  INTERNAL_ERROR: [500, 'うまくいきませんでした。もう一度お試しください'],
} as const satisfies Record<string, [status: number, message: string]>

export type ApiErrorCode = keyof typeof ERRORS

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    message: string
    /** 入力の間違い（400）のときだけ。項目ごとの理由 */
    details?: { field: string; message: string }[]
  }
}

/** API のエラーを作る。`throw apiError('NOT_FOUND')` のように使う */
export function apiError(
  code: ApiErrorCode,
  options: { message?: string; details?: ApiErrorBody['error']['details'] } = {},
): H3Error<ApiErrorBody> {
  const [statusCode, defaultMessage] = ERRORS[code]
  const { message = defaultMessage, details } = options
  return createError({
    statusCode,
    message,
    data: { error: { code, message, ...(details && { details }) } },
  })
}

/** DB が、その名前の制約で断ったエラーか */
export const isRejectedBy = (error: unknown, constraint: string): boolean =>
  error instanceof Error &&
  (('constraint' in error && error.constraint === constraint) ||
    isRejectedBy(error.cause, constraint))

/** ほかのテーブルから参照されている行を消そうとして、DB が断ったエラーか */
export const isStillReferenced = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === '23503') || isStillReferenced(error.cause))

/** h3 が自分で投げたエラー（JSON が壊れている・その URL がない など）を、このアプリの形にする */
const CODE_BY_STATUS: Partial<Record<number, ApiErrorCode>> = {
  400: 'VALIDATION_ERROR',
  404: 'NOT_FOUND',
  405: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
}

/** 投げられたエラーから、応答のステータスと中身を決める。思わぬエラーは、中身を見せずに 500 にする */
export function toErrorResponse(error: H3Error): { status: number; body: ApiErrorBody } {
  const body = error.data as ApiErrorBody | undefined
  if (body?.error?.code && body.error.code in ERRORS) {
    return { status: error.statusCode, body }
  }
  const code = (!error.unhandled && CODE_BY_STATUS[error.statusCode]) || 'INTERNAL_ERROR'
  const known = apiError(code)
  return { status: known.statusCode, body: known.data! }
}

/**
 * ログに残す、エラーの説明。Drizzle のエラーの文には、SQL に渡した値（メールアドレスなど）が入るので、
 * そのままは出さず、SQL の文と、元の DB のエラーだけにする（API の共通の決まり 12 章）。
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Error ではないものが投げられました'
  if ('query' in error && 'params' in error) {
    return `DB の処理に失敗：${String(error.query)}\n${describeError(error.cause)}`
  }
  const code = 'code' in error ? ` [${String(error.code)}]` : ''
  const cause = error.cause instanceof Error ? `\n原因：${describeError(error.cause)}` : ''
  return `${error.stack ?? error.message}${code}${cause}`
}
