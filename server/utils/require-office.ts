import { sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { apiError } from './api-error.ts'
import { withUser } from './db.ts'
import { requireUserId } from './require-user.ts'

/**
 * 事務局だけが使う API の最初に呼ぶ。事務局でなければ、あることも分からないよう 404 にする。
 * 入力を読むより前に呼ぶ（API の共通の決まり 3.2）。
 */
export async function requireOffice(event: H3Event): Promise<number> {
  const userId = requireUserId(event)
  const { rows } = await withUser(userId, (tx) =>
    tx.execute<{ allowed: boolean }>(sql`SELECT app.is_office() AS allowed`),
  )
  if (!rows[0]?.allowed) throw apiError('NOT_FOUND')
  return userId
}
