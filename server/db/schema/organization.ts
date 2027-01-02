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
import {
  activeUserId,
  authPolicy,
  childIds,
  coachedStudentIds,
  isActive,
  isOffice,
  readPolicy,
} from './access.ts'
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
  (t) => [
    check('club_settings_single_row_check', sql`${t.id} = 1`),
    readPolicy('club_settings', isActive),
    // ログイン画面に名前を出すため。読める列は、名前だけにしている（drizzle/0007）
    authPolicy('club_settings', 'select'),
  ],
)

/**
 * 部門。閉鎖しても行は残す（ER 図 2.9）。
 * 代表番号の列は、事務局を含めて app_user からは読めない（drizzle/0003_app_user_grants.sql）。
 * そのため、withUser の中で列を選ばずに全部の列を読むと、エラーになる。
 */
export const departments = pgTable(
  'departments',
  {
    id: primaryId(),
    name: varchar('name', { length: 30 }).notNull().unique(),
    representativePhone: varchar('representative_phone', { length: 11 }),
    sortOrder: smallint('sort_order').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    closedAt: timestamptz('closed_at'),
  },
  (t) => [
    readPolicy('departments', sql`${isOffice} OR (${t.closedAt} IS NULL AND ${isActive})`),
    // 招待の内容を見せる・閉鎖を確かめるため。読める列は、drizzle/0011 で絞る
    authPolicy('departments', 'select'),
  ],
)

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
    readPolicy(
      'memberships',
      sql`${isOffice} OR ${t.userId} = ${activeUserId} OR ${t.userId} IN ${childIds}`,
    ),
    authPolicy('memberships', 'all'),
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
    readPolicy(
      'guardian_students',
      sql`${isOffice} OR ${t.guardianId} = ${activeUserId} OR ${t.studentId} = ${activeUserId} OR ${t.studentId} IN ${coachedStudentIds}`,
    ),
    authPolicy('guardian_students', 'all'),
  ],
)
