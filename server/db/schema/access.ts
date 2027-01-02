import { sql, type SQL } from 'drizzle-orm'
import { pgPolicy, pgRole } from 'drizzle-orm/pg-core'

/**
 * ふつうの処理用の DB のユーザー。RLS を飛ばせない（技術構成書 5.1）。
 * パスワードを SQL に書かないため、作るのは server/db/migrate.ts で行う。
 */
export const appUser = pgRole('app_user').existing()

/**
 * ログイン用の DB のユーザー。server/utils/auth/ の中だけで使う（account.md 9 章）。
 * ログインの前は「ログイン中の人の ID」がないので、行ごとには絞らない。代わりに、触れるテーブルと操作を絞る。
 */
export const authUser = pgRole('app_auth').existing()

/**
 * ポリシーで使う、ログイン中の人についての条件。app.* は drizzle/0001_access_functions.sql の関数。
 * (SELECT …) で包むと、行ごとではなく、問い合わせごとに 1 回だけ調べる。
 */
export const activeUserId = sql`(SELECT app.active_user_id())`
export const isActive = sql`${activeUserId} IS NOT NULL`
export const isOffice = sql`(SELECT app.is_office())`
export const isChild = sql`(SELECT app.is_child())`
export const childIds = sql`(SELECT app.child_ids())`
export const coachedStudentIds = sql`(SELECT app.coached_student_ids())`

/** 条件に合う行だけを、ふつうの処理用のユーザーが読めるようにする */
export const readPolicy = (table: string, using: SQL) =>
  pgPolicy(`${table}_select`, { for: 'select', to: appUser, using })

/** ログイン用のユーザーが、すべての行を使えるようにする。使える操作は、GRANT（drizzle/ の SQL）と合わせる */
export const authPolicy = (table: string, operation: 'select' | 'insert' | 'all') =>
  pgPolicy(`${table}_auth`, {
    for: operation,
    to: authUser,
    ...(operation !== 'insert' && { using: sql`true` }),
    ...(operation !== 'select' && { withCheck: sql`true` }),
  })
