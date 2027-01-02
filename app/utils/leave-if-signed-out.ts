/**
 * 画面を開いている間にセッションが切れていたら、ログイン画面に移す。ログインすると、今の画面に戻る。
 * 画面を読み込み直して、前の人の情報をブラウザの中から消す（account.md 6 章）。
 */
export async function leaveIfSignedOut({ response }: { response: { _data?: unknown } }) {
  // サーバーで描くときは、先に middleware/auth.global.ts が確かめている
  if (import.meta.server || errorCode({ data: response._data }) !== 'UNAUTHORIZED') return
  const redirect = encodeURIComponent(useRouter().currentRoute.value.fullPath)
  await navigateTo(`/login?redirect=${redirect}`, { external: true, replace: true })
}
