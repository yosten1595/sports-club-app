import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgPolicy,
  pgTable,
  pgView,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { ROLES } from '../../../shared/roles.ts'
import {
  activeUserId,
  appUser,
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
    // 変えられる列は、GRANT で代表番号だけに絞る（drizzle/0018）
    pgPolicy('club_settings_update', { for: 'update', to: appUser, using: isOffice }),
    // ログイン画面に名前を出すため。読める列は、名前だけにしている（drizzle/0007）
    authPolicy('club_settings', 'select'),
  ],
)

/**
 * 部門。閉鎖しても行は残す（ER 図 2.9）。
 * 代表番号の列は、事務局を含めて app_user からは読めない（drizzle/0003_app_user_grants.sql）。下の contactDirectory から読む。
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
    // 閉鎖の印は、まだだれも付けられない（作るときも、変えるとき（drizzle/0018 の GRANT）も）
    pgPolicy('departments_insert', {
      for: 'insert',
      to: appUser,
      withCheck: sql`${isOffice} AND ${t.closedAt} IS NULL`,
    }),
    pgPolicy('departments_update', { for: 'update', to: appUser, using: isOffice }),
    pgPolicy('departments_delete', { for: 'delete', to: appUser, using: isOffice }),
    // 招待の内容を見せる・閉鎖を確かめるため。読める列は、drizzle/0011 で絞る
    authPolicy('departments', 'select'),
  ],
)

/**
 * 電話番号を見せるビュー（calendar-contacts.md 9 章）。DB の持ち主の権限で動くので、だれに見せるかをビューの中に書く。
 * 今は、事務局が代表番号を直すための部門の行だけ。部門の人・指導者・事務局の行は、連絡先の実装で足す。
 */
export const contactDirectory = pgView('contact_directory', {
  kind: text('kind', { enum: ['DEPARTMENT'] }).notNull(),
  id: refId('id').notNull(),
  name: varchar('name', { length: 41 }).notNull(),
  phone: varchar('phone', { length: 11 }),
})
  // 条件を確かめる前の行が、問い合わせの側の関数に渡らないようにする
  .with({ securityBarrier: true })
  .as(
    sql`SELECT 'DEPARTMENT' AS kind, d.id, d.name, d.representative_phone AS phone FROM departments d WHERE ${isOffice}`,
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
