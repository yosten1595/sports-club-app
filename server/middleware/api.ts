import { defineEventHandler, getHeader, setResponseHeader } from 'h3'
import { apiError } from '../utils/api-error.ts'
import { isApiPath, pathOf } from '../utils/api-path.ts'
import { findSessionUserId } from '../utils/auth/session.ts'
import { requireEnv } from '../utils/env.ts'
import { requireUserId } from '../utils/require-user.ts'

/** ログインしなくても使える API。**ここに書いていないものは、すべてログインが必要**（API の共通の決まり 2 章） */
export const PUBLIC_APIS: ReadonlySet<string> = new Set([
  'GET /api/auth/club',
  'POST /api/auth/invitations/accept',
  'POST /api/auth/invitations/verify',
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'POST /api/auth/password-reset',
  'POST /api/auth/password-reset/request',
  'POST /api/auth/password-reset/verify',
])

/** すべての API の前に行う、共通の確かめ */
export default defineEventHandler(async (event) => {
  if (!isApiPath(event)) return

  // 個人の情報を、ブラウザや途中の機器に残さない（API の共通の決まり 10 章）
  setResponseHeader(event, 'cache-control', 'no-store')

  // ほかのサイトに置かれたボタンから、ログイン中の人の Cookie で操作されるのを防ぐ
  const isReadOnly = event.method === 'GET' || event.method === 'HEAD'
  if (!isReadOnly && getHeader(event, 'origin') !== new URL(requireEnv('APP_URL')).origin) {
    throw apiError('FORBIDDEN')
  }

  if (PUBLIC_APIS.has(`${event.method} ${pathOf(event)}`)) return
  event.context.userId = await findSessionUserId(event)
  requireUserId(event)
})
