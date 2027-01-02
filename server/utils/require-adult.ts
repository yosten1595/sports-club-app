import type { H3Event } from 'h3'
import { apiError } from './api-error.ts'
import { withUser } from './db.ts'
import { requireUserId } from './require-user.ts'
import { readViewer } from './viewer.ts'

/**
 * 大人だけが使う API の最初に呼ぶ。子どものアカウントなら 403（account.md 2 章）。
 * 入力を読むより前に呼ぶ（API の共通の決まり 3.2）。
 */
export async function requireAdult(event: H3Event) {
  const userId = requireUserId(event)
  const viewer = await withUser(userId, (tx) => readViewer(tx, userId))
  if (viewer.isChild) throw apiError('FORBIDDEN')
  return { userId, viewer }
}
