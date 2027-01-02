import { sql } from 'drizzle-orm'
import { boolean, check, pgPolicy, pgTable, varchar } from 'drizzle-orm/pg-core'
import {
  activeUserId,
  appUser,
  authPolicy,
  childIds,
  isChild,
  isOffice,
  readPolicy,
} from './access.ts'
import { createdAt, primaryId, timestamptz, updatedAt } from './columns.ts'

/** 利用者。Better Auth の user にあたる（ER 図 2.1.1） */
export const users = pgTable(
  'users',
  {
    id: primaryId(),
    email: varchar('email', { length: 254 }).unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    loginId: varchar('login_id', { length: 20 }).unique(),
    familyName: varchar('family_name', { length: 20 }).notNull(),
    givenName: varchar('given_name', { length: 20 }).notNull(),
    familyNameKana: varchar('family_name_kana', { length: 20 }).notNull(),
    givenNameKana: varchar('given_name_kana', { length: 20 }).notNull(),
    name: varchar('name', { length: 41 }).notNull(),
    nameKana: varchar('name_kana', { length: 41 }).notNull(),
    phone: varchar('phone', { length: 11 }),
    phonePublic: boolean('phone_public').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamptz('deleted_at'),
  },
  (t) => [
    check('users_login_method_check', sql`${t.email} IS NOT NULL OR ${t.loginId} IS NOT NULL`),
    check('users_login_id_check', sql`${t.loginId} ~ '^[a-z0-9]{4,20}$'`),
    check('users_name_check', sql`${t.name} = ${t.familyName} || ' ' || ${t.givenName}`),
    check(
      'users_name_kana_check',
      sql`${t.nameKana} = ${t.familyNameKana} || ' ' || ${t.givenNameKana}`,
    ),
    readPolicy('users', sql`${isOffice} OR ${t.id} = ${activeUserId} OR ${t.id} IN ${childIds}`),
    // 自分と自分の子だけ。子どもは、自分の名前も変えられない（account.md 2 章）。変えられる列は、GRANT で絞る（drizzle/0014）
    pgPolicy('users_update', {
      for: 'update',
      to: appUser,
      using: sql`(${t.id} = ${activeUserId} OR ${t.id} IN ${childIds}) AND NOT ${isChild}`,
    }),
    authPolicy('users', 'all'),
  ],
)
