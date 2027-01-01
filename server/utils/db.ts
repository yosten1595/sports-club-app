import pg from 'pg'
import { createWithUser, type UserTransaction } from '../db/client.ts'

let connected: ReturnType<typeof createWithUser> | undefined

/** 最初に使うときにつなぐ。接続先は動かすときに読む（ビルドしたものに、パスワードを埋め込まないため） */
function connect() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL がありません')
  const pool = new pg.Pool({ connectionString })
  // 使っていない接続が切れたときに、サーバーごと落ちないようにする（次に使うときは新しくつなぐ）
  pool.on('error', (error) => console.error('DB の接続が切れました：', error.message))
  return createWithUser(pool)
}

/** DB を使う処理は、必ずこの関数の中で行う。userId はログイン中の人の ID（API の共通の決まり 3.1） */
export function withUser<T>(userId: number, run: (tx: UserTransaction) => Promise<T>): Promise<T> {
  connected ??= connect()
  return connected(userId, run)
}
