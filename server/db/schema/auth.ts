import { char, index, integer, pgTable, unique, varchar } from 'drizzle-orm/pg-core'
import { authPolicy } from './access.ts'
import { createdAt, primaryId, refId, timestamptz, updatedAt } from './columns.ts'
import { users } from './users.ts'

// ログインのためのテーブル（ER 図 2.1.1）。ふつうの処理用のユーザー（app_user）は、どれにも触れない

/** パスワードのハッシュ。Better Auth の account にあたる */
export const accounts = pgTable(
  'accounts',
  {
    id: primaryId(),
    userId: refId('user_id')
      .notNull()
      .references(() => users.id),
    /** いつも 'credential'（パスワードでのログイン） */
    providerId: varchar('provider_id', { length: 20 }).notNull(),
    /** userId と同じ値 */
    accountId: varchar('account_id', { length: 20 }).notNull(),
    password: varchar('password', { length: 255 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('accounts_provider_account_unique').on(t.providerId, t.accountId),
    unique('accounts_user_unique').on(t.userId),
    authPolicy('accounts', 'all'),
  ],
)

/** ログイン中の端末。Better Auth の session にあたる。行を消すと、その端末はすぐに使えなくなる */
export const sessions = pgTable(
  'sessions',
  {
    id: primaryId(),
    userId: refId('user_id')
      .notNull()
      .references(() => users.id),
    token: varchar('token', { length: 64 }).notNull().unique(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: varchar('user_agent', { length: 255 }),
    expiresAt: timestamptz('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('sessions_user_index').on(t.userId), authPolicy('sessions', 'all')],
)

/**
 * パスワードの再設定のリンク（account.md 5.5）。Better Auth の verification と同じ形。
 * リンクの値はハッシュにして持つ。使ったら、その人の行をすべて消す。
 */
export const verifications = pgTable(
  'verifications',
  {
    id: primaryId(),
    /** リンクの値のハッシュ */
    identifier: varchar('identifier', { length: 64 }).notNull(),
    /** 利用者の ID */
    value: varchar('value', { length: 20 }).notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('verifications_identifier_index').on(t.identifier),
    authPolicy('verifications', 'all'),
  ],
)

/** 回数の制限の数（account.md 5.6）。IP アドレスやメールアドレスは、ハッシュにして持つ */
export const rateLimits = pgTable(
  'rate_limits',
  {
    keyHash: char('key_hash', { length: 64 }).primaryKey(),
    count: integer('count').notNull(),
    windowStartedAt: timestamptz('window_started_at').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
  },
  (t) => [index('rate_limits_expires_index').on(t.expiresAt), authPolicy('rate_limits', 'all')],
)
