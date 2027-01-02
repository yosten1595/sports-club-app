import { sql } from 'drizzle-orm'
import { check, index, pgTable, varchar } from 'drizzle-orm/pg-core'
import { ROLES } from '../../../shared/roles.ts'
import { authPolicy, isOffice, readPolicy } from './access.ts'
import { createdAt, primaryId, refId } from './columns.ts'
import { departments } from './organization.ts'
import { users } from './users.ts'

/**
 * 権限変更の記録（organization.md 5.6）。**追加だけ**で、変えることも消すことも、DB が断る（drizzle/0011）。
 * 読めるのは事務局だけ。事務局が書くためのポリシーは、所属の付け外しの PR で足す。
 */
export const roleChangeLogs = pgTable(
  'role_change_logs',
  {
    id: primaryId(),
    /** 操作した人。最初の事務局の登録では空 */
    actorId: refId('actor_id').references(() => users.id),
    /** 対象の人。親子では、子 */
    targetUserId: refId('target_user_id')
      .notNull()
      .references(() => users.id),
    action: varchar('action', {
      length: 20,
      enum: ['GRANT', 'REVOKE', 'LINK', 'UNLINK', 'PASSWORD_RESET'],
    }).notNull(),
    departmentId: refId('department_id').references(() => departments.id),
    /** GRANT・REVOKE のときだけ */
    role: varchar('role', { length: 20, enum: ROLES }),
    /** 親子の保護者。LINK・UNLINK のときだけ */
    relatedUserId: refId('related_user_id').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('role_change_logs_target_index').on(t.targetUserId, t.id),
    check(
      'role_change_logs_shape_check',
      sql`(${t.action} IN ('GRANT', 'REVOKE') AND ${t.role} IS NOT NULL AND ${t.relatedUserId} IS NULL) OR (${t.action} IN ('LINK', 'UNLINK') AND ${t.role} IS NULL AND ${t.relatedUserId} IS NOT NULL) OR (${t.action} = 'PASSWORD_RESET' AND ${t.role} IS NULL AND ${t.relatedUserId} IS NULL)`,
    ),
    readPolicy('role_change_logs', isOffice),
    authPolicy('role_change_logs', 'insert'),
  ],
)
