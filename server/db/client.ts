import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import type pg from 'pg'
import * as schema from './schema/index.ts'

const connect = (pool: pg.Pool) => drizzle(pool, { schema })

/** withUser の中で使う DB。ログイン中の人が見てよい行だけが返る */
export type UserTransaction = Parameters<
  Parameters<ReturnType<typeof connect>['transaction']>[0]
>[0]

/** withUser を作る。pool は、ふつうの処理用の DB のユーザー（app_user）でつないだもの */
export function createWithUser(pool: pg.Pool) {
  const db = connect(pool)

  /**
   * ログイン中の人の ID を DB に伝えてから、1 つのトランザクションで処理する（API の共通の決まり 3.1）。
   * 途中で失敗したら、すべて取り消される。
   */
  return function withUser<T>(
    userId: number,
    run: (tx: UserTransaction) => Promise<T>,
  ): Promise<T> {
    return db.transaction(async (tx) => {
      // 3 つ目の true は「このトランザクションの間だけ」。接続は使い回すので、次の処理に ID を残さない
      await tx.execute(sql`SELECT set_config('app.user_id', ${String(userId)}, true)`)
      return run(tx)
    })
  }
}
