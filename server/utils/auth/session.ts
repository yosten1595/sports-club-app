import { APIError } from 'better-auth/api'
import { appendResponseHeader, getHeader, type H3Event } from 'h3'
import { auth, CLIENT_IP_HEADER, isActiveMember } from './better-auth.ts'
import { clientIp } from './client-ip.ts'

/** Better Auth に渡すヘッダー。届いたものをそのまま渡さず、要るものだけにする */
function headersFor(event: H3Event) {
  const headers = new Headers({ [CLIENT_IP_HEADER]: clientIp(event) })
  for (const name of ['cookie', 'user-agent']) {
    const value = getHeader(event, name)
    if (value) headers.set(name, value)
  }
  return headers
}

/** Better Auth が作った Cookie を、応答に付ける */
function forwardCookies(event: H3Event, headers: Headers) {
  for (const cookie of headers.getSetCookie()) appendResponseHeader(event, 'set-cookie', cookie)
}

/** Better Auth が「だめ」と答えたエラーか（DB の失敗などの 500 は含めない） */
const isRejected = (error: unknown) => error instanceof APIError && error.statusCode < 500

/**
 * パスワードを確かめて、ログインした状態にする。できなければ false。
 * 理由（アカウントがない・パスワード違い・やめた人）は分けない（account.md 5.5）。
 */
export async function logIn(event: H3Event, account: string, password: string): Promise<boolean> {
  const headers = headersFor(event)
  try {
    // ログイン ID に @ は使えないので、@ があればメールアドレス
    const result = account.includes('@')
      ? await auth().api.signInEmail({
          body: { email: account, password },
          headers,
          returnHeaders: true,
        })
      : await auth().api.signInUsername({
          body: { username: account, password },
          headers,
          returnHeaders: true,
        })
    forwardCookies(event, result.headers)
    return true
  } catch (error) {
    if (isRejected(error)) return false
    throw error
  }
}

/** この端末のセッションを消す。ログインしていなくても失敗にしない */
export async function logOut(event: H3Event): Promise<void> {
  const { headers } = await auth().api.signOut({ headers: headersFor(event), returnHeaders: true })
  forwardCookies(event, headers)
}

/** ログイン中の人の ID。ログインしていない・セッションが切れた・やめた人なら undefined */
export async function findSessionUserId(event: H3Event): Promise<number | undefined> {
  if (!getHeader(event, 'cookie')) return undefined
  try {
    const { response, headers } = await auth().api.getSession({
      headers: headersFor(event),
      returnHeaders: true,
    })
    forwardCookies(event, headers)
    // Better Auth が返す ID は文字列（account.md 8.1）
    const userId = response ? Number(response.user.id) : undefined
    return userId && (await isActiveMember(userId)) ? userId : undefined
  } catch (error) {
    if (isRejected(error)) return undefined
    throw error
  }
}
