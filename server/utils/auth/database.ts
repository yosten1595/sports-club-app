import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../../db/schema/index.ts'
import { openPool } from '../db.ts'

const connect = () => drizzle(openPool('AUTH_DATABASE_URL'), { schema })

let connected: ReturnType<typeof connect> | undefined

/**
 * ログイン用の DB のユーザー（app_auth）でつないだ DB。**server/utils/auth/ の中だけで使う**（account.md 9 章）。
 * 行ごとの制限（RLS）がかからないので、ほかの処理では withUser を使う。
 */
export const authDb = () => (connected ??= connect())
