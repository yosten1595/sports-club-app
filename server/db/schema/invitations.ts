import { sql } from 'drizzle-orm'
import { char, check, pgPolicy, pgTable, uniqueIndex, varchar } from 'drizzle-orm/pg-core'
import { ROLES } from '../../../shared/roles.ts'
import { activeUserId, appUser, authPolicy, isOffice, readPolicy } from './access.ts'
import { createdAt, primaryId, refId, timestamptz } from './columns.ts'
import { departments } from './organization.ts'
import { users } from './users.ts'

/** 招待（account.md 5.2）。リンクの値は持たず、ハッシュだけを持つ */
export const invitations = pgTable(
  'invitations',
  {
    id: primaryId(),
    /** 小文字にそろえて入れる */
    email: varchar('email', { length: 254 }).notNull(),
    departmentId: refId('department_id').references(() => departments.id),
    role: varchar('role', { length: 20, enum: ROLES }).notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    /** 登録したときに結び付ける保護者 */
    guardianId: refId('guardian_id').references(() => users.id),
    /** 最初の事務局の招待（pnpm office:invite）では空 */
    invitedBy: refId('invited_by').references(() => users.id),
    /** メールを送れた日時。空なら、まだ送れていない */
    sentAt: timestamptz('sent_at'),
    expiresAt: timestamptz('expires_at').notNull(),
    acceptedAt: timestamptz('accepted_at'),
    revokedAt: timestamptz('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [
    // 同じアドレスに、残っている招待は 1 つだけ（期限切れも「残っている」に数える）
    uniqueIndex('invitations_open_email_unique')
      .on(t.email)
      .where(sql`${t.acceptedAt} IS NULL AND ${t.revokedAt} IS NULL`),
    check('invitations_email_lowercase_check', sql`${t.email} = lower(${t.email})`),
    check(
      'invitations_role_scope_check',
      sql`(${t.role} IN ('CLUB_MEMBER', 'OFFICE') AND ${t.departmentId} IS NULL) OR (${t.role} IN ('COACH', 'GUARDIAN', 'STUDENT') AND ${t.departmentId} IS NOT NULL)`,
    ),
    check(
      'invitations_guardian_check',
      sql`${t.guardianId} IS NULL OR ${t.role} IN ('STUDENT', 'CLUB_MEMBER')`,
    ),
    readPolicy('invitations', isOffice),
    // 「招待した人」は本人の ID でしか入れられず、はじめから登録済みなどにもできない。
    // あとから変えられる列は、GRANT で絞る（drizzle/0009）
    pgPolicy('invitations_insert', {
      for: 'insert',
      to: appUser,
      withCheck: sql`${isOffice} AND ${t.invitedBy} = ${activeUserId} AND ${t.sentAt} IS NULL AND ${t.acceptedAt} IS NULL AND ${t.revokedAt} IS NULL`,
    }),
    pgPolicy('invitations_update', {
      for: 'update',
      to: appUser,
      using: isOffice,
      withCheck: isOffice,
    }),
    authPolicy('invitations', 'all'),
  ],
)
