/** API のエラーから、画面に出す文を取り出す。つながらないときなど、文がなければ決まった文にする */
export function errorMessage(error: unknown): string {
  const { data } = (error ?? {}) as { data?: { error?: { message?: unknown } } }
  const message = data?.error?.message
  return typeof message === 'string' ? message : 'うまくいきませんでした。もう一度お試しください'
}
