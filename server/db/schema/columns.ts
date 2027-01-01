import { bigint, timestamp } from 'drizzle-orm/pg-core'

/** 連番の ID。規模から見て JavaScript の安全な整数を超えないので、数値で扱う（API の共通の決まり 1.3） */
export const primaryId = () =>
  bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity()

/** ほかのテーブルの ID を指す列 */
export const refId = (name: string) => bigint(name, { mode: 'number' })

/**
 * 日時（UTC）。JavaScript の Date と同じミリ秒までにそろえる。
 * DB だけがマイクロ秒を持つと、画面から戻った updatedAt と比べたとき（API の共通の決まり 7.1）に必ずずれるため。
 */
export const timestamptz = (name: string) => timestamp(name, { withTimezone: true, precision: 3 })

export const createdAt = () => timestamptz('created_at').notNull().defaultNow()

export const updatedAt = () =>
  timestamptz('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())
