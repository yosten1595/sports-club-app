import pg from 'pg'
import { createWithUser, type UserTransaction } from '../db/client.ts'
import { requireEnv } from './env.ts'

/** 環境変数 variable の接続先につなぐ */
export function openPool(variable: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: requireEnv(variable) })
  // 使っていない接続が切れたときに、サーバーごと落ちないようにする（次に使うときは新しくつなぐ）
  pool.on('error', (error) => console.error('DB の接続が切れました：', error.message))
  return pool
}

let connected: ReturnType<typeof createWithUser> | undefined

/** DB を使う処理は、必ずこの関数の中で行う。userId はログイン中の人の ID（API の共通の決まり 3.1） */
export function withUser<T>(userId: number, run: (tx: UserTransaction) => Promise<T>): Promise<T> {
  connected ??= createWithUser(openPool('DATABASE_URL'))
  return connected(userId, run)
}
