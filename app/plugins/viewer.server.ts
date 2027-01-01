import { appendResponseHeader, setResponseHeader } from 'h3'

/**
 * 画面をサーバーで描く前に、ログイン中の人を読む。ブラウザには useViewer の値として届く。
 * ログイン・ログアウトのあとは画面を読み込み直すので、ブラウザの中で読み直すことはない。
 */
export default defineNuxtPlugin(async () => {
  const event = useRequestEvent()!
  // 共用の端末で、ログアウトのあとに前の人の画面が残らないようにする
  setResponseHeader(event, 'cache-control', 'no-store')

  const response = await useRequestFetch().raw('/api/me', { ignoreResponseError: true })
  // 期限を延ばした Cookie・消す Cookie は、ここで渡さないとブラウザに届かない（account.md 5.4）
  for (const cookie of response.headers.getSetCookie()) {
    appendResponseHeader(event, 'set-cookie', cookie)
  }

  if (response.ok) useViewer().value = response._data!
  // エラーの画面を描いているときは、もう一度エラーにしない（描けなくなる）
  else if (response.status !== 401 && !useError().value) throw createError({ statusCode: 500 })
})
