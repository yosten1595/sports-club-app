import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  unique,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { ROLES } from '../../../shared/roles.ts'
import { createdAt, primaryId, refId, timestamptz, updatedAt } from './columns.ts'
import { users } from './users.ts'

/** クラブの設定。1 行だけ */
export const clubSettings = pgTable(
  'club_settings',
  {
    id: smallint('id').primaryKey().default(1),
    name: varchar('name', { length: 30 }).notNull(),
    representativePhone: varchar('representative_phone', { length: 11 }),
    updatedAt: updatedAt(),
  },
  (t) => [check('club_settings_single_row_check', sql`${t.id} = 1`)],
)

/** 部門。閉鎖しても行は残す（ER 図 2.9） */
export const departments = pgTable('departments', {
  id: primaryId(),
  name: varchar('name', { length: 30 }).notNull().unique(),
  representativePhone: varchar('representative_phone', { length: 11 }),
  sortOrder: smallint('sort_order').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  closedAt: timestamptz('closed_at'),
})

/** 所属（ユーザー × 範囲 × ロール）。クラブ会員と事務局は部門が空（ER 図 2.1） */
export const memberships = pgTable(
  'memberships',
  {
    id: primaryId(),
    userId: refId('user_id')
      .notNull()
      .references(() => users.id),
    departmentId: refId('department_id').references(() => departments.id),
    role: varchar('role', { length: 20, enum: ROLES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('memberships_user_department_role_unique').on(t.userId, t.departmentId, t.role),
    // 一意制約は、部門が NULL の行の重複を防げないので、別に作る
    uniqueIndex('memberships_user_club_role_unique')
      .on(t.userId, t.role)
      .where(sql`${t.departmentId} IS NULL`),
    index('memberships_department_role_index').on(t.departmentId, t.role),
    check(
      'memberships_role_scope_check',
      sql`(${t.role} IN ('CLUB_MEMBER', 'OFFICE') AND ${t.departmentId} IS NULL) OR (${t.role} IN ('COACH', 'GUARDIAN', 'STUDENT') AND ${t.departmentId} IS NOT NULL)`,
    ),
  ],
)

/** 保護者と子の結び付き */
export const guardianStudents = pgTable(
  'guardian_students',
  {
    guardianId: refId('guardian_id')
      .notNull()
      .references(() => users.id),
    studentId: refId('student_id')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.guardianId, t.studentId] }),
    // 「子どもか」「その子の保護者はだれか」を子のほうから調べる
    index('guardian_students_student_index').on(t.studentId),
    check('guardian_students_not_self_check', sql`${t.guardianId} <> ${t.studentId}`),
  ],
)
