import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  clubSettings,
  departments,
  guardianStudents,
  invitations,
  memberships,
  roleChangeLogs,
  users,
} from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createUser, userValues } from '../../support/factories.ts'

const database = useTestDatabase()

/** DB が、指定した名前の制約で断ったことを確かめる（ほかの理由の失敗を、成功と取り違えないため） */
async function expectRejectedBy(constraint: string, query: PromiseLike<unknown>) {
  const error = await Promise.resolve(query).then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error, '保存できてしまった').toBeInstanceOf(Error)
  expect((error as Error).cause).toMatchObject({ constraint })
}

describe('users', () => {
  it('メールアドレスだけ・ログイン ID だけの人を、どちらも何人でも保存できる', async () => {
    await createUser(database.db)
    await createUser(database.db)
    await createUser(database.db, { email: null, loginId: 'sakura01' })
    const child = await createUser(database.db, { email: null, loginId: 'yamato01' })

    expect(child).toMatchObject({ email: null, loginId: 'yamato01', phonePublic: false })
  })

  it('ログインの手段がない人は保存できない', async () => {
    await expectRejectedBy(
      'users_login_method_check',
      database.db.insert(users).values(userValues({ email: null })),
    )
  })

  it.each(['abc', 'Sakura01', 'sakura_1', 'さくら01'])(
    'ログイン ID「%s」は保存できない',
    async (loginId) => {
      await expectRejectedBy(
        'users_login_id_check',
        database.db.insert(users).values(userValues({ loginId })),
      )
    },
  )

  it('同じメールアドレス・同じログイン ID は 2 人に付けられない', async () => {
    await createUser(database.db, { email: 'same@example.com', loginId: 'same0001' })

    await expectRejectedBy(
      'users_email_unique',
      database.db.insert(users).values(userValues({ email: 'same@example.com' })),
    )
    await expectRejectedBy(
      'users_login_id_unique',
      database.db.insert(users).values(userValues({ loginId: 'same0001' })),
    )
  })

  it('表示用の名前・ふりがなが、姓・名とずれていると保存できない', async () => {
    await expectRejectedBy(
      'users_name_check',
      database.db.insert(users).values(userValues({ name: '山田太郎' })),
    )
    await expectRejectedBy(
      'users_name_kana_check',
      database.db.insert(users).values(userValues({ nameKana: 'やまだ じろう' })),
    )
  })
})

describe('club_settings', () => {
  it('1 行だけ持てる', async () => {
    await database.db.insert(clubSettings).values({ name: 'みらいスポーツクラブ' })

    await expectRejectedBy(
      'club_settings_single_row_check',
      database.db.insert(clubSettings).values({ id: 2, name: '2 つ目' }),
    )
  })
})

describe('departments', () => {
  it('閉鎖した部門と同じ名前の部門は作れない', async () => {
    const closed = await createDepartment(database.db, { closedAt: new Date() })

    await expectRejectedBy(
      'departments_name_unique',
      database.db.insert(departments).values({ name: closed.name, sortOrder: 2 }),
    )
  })

  it('所属のある部門は消せない', async () => {
    const user = await createUser(database.db)
    const department = await createDepartment(database.db)
    await database.db
      .insert(memberships)
      .values({ userId: user.id, departmentId: department.id, role: 'COACH' })

    await expectRejectedBy(
      'memberships_department_id_departments_id_fk',
      database.db.delete(departments).where(eq(departments.id, department.id)),
    )
  })
})

describe('memberships', () => {
  const cases: { role: Role; needsDepartment: boolean }[] = [
    { role: 'CLUB_MEMBER', needsDepartment: false },
    { role: 'OFFICE', needsDepartment: false },
    { role: 'COACH', needsDepartment: true },
    { role: 'GUARDIAN', needsDepartment: true },
    { role: 'STUDENT', needsDepartment: true },
  ]

  it.each(cases)('$role は、部門の有無が合うときだけ保存できる', async (testCase) => {
    const { role, needsDepartment } = testCase
    const user = await createUser(database.db)
    const department = await createDepartment(database.db)
    const withDepartment = { userId: user.id, departmentId: department.id, role }
    const withoutDepartment = { userId: user.id, departmentId: null, role }

    await expectRejectedBy(
      'memberships_role_scope_check',
      database.db.insert(memberships).values(needsDepartment ? withoutDepartment : withDepartment),
    )
    await database.db
      .insert(memberships)
      .values(needsDepartment ? withDepartment : withoutDepartment)
  })

  it('決まっていないロールは保存できない', async () => {
    const user = await createUser(database.db)

    await expectRejectedBy(
      'memberships_role_scope_check',
      database.db.insert(memberships).values({ userId: user.id, role: 'ADMIN' as Role }),
    )
  })

  it('同じ所属は二重に付けられないが、ロールか部門が違えば付けられる', async () => {
    const user = await createUser(database.db)
    const soccer = await createDepartment(database.db)
    const athletics = await createDepartment(database.db)
    await database.db.insert(memberships).values([
      { userId: user.id, role: 'CLUB_MEMBER' },
      { userId: user.id, departmentId: soccer.id, role: 'COACH' },
      { userId: user.id, departmentId: soccer.id, role: 'GUARDIAN' },
      { userId: user.id, departmentId: athletics.id, role: 'GUARDIAN' },
    ])

    await expectRejectedBy(
      'memberships_user_department_role_unique',
      database.db
        .insert(memberships)
        .values({ userId: user.id, departmentId: soccer.id, role: 'COACH' }),
    )
    await expectRejectedBy(
      'memberships_user_club_role_unique',
      database.db.insert(memberships).values({ userId: user.id, role: 'CLUB_MEMBER' }),
    )
  })
})

describe('guardian_students', () => {
  it('自分を自分の子にはできない', async () => {
    const user = await createUser(database.db)

    await expectRejectedBy(
      'guardian_students_not_self_check',
      database.db.insert(guardianStudents).values({ guardianId: user.id, studentId: user.id }),
    )
  })

  it('同じ親子は二重に結び付けられないが、保護者は 2 人いてよい', async () => {
    const mother = await createUser(database.db)
    const father = await createUser(database.db)
    const child = await createUser(database.db)
    await database.db.insert(guardianStudents).values([
      { guardianId: mother.id, studentId: child.id },
      { guardianId: father.id, studentId: child.id },
    ])

    await expectRejectedBy(
      'guardian_students_guardian_id_student_id_pk',
      database.db.insert(guardianStudents).values({ guardianId: mother.id, studentId: child.id }),
    )
  })
})

describe('日時', () => {
  it('変えると updated_at が進み、読んだ値で同じ行を探せる（同時の変更の確かめに使う）', async () => {
    const user = await createUser(database.db, { updatedAt: new Date('2026-01-01T00:00:00Z') })

    const [changed] = await database.db
      .update(users)
      .set({ phone: '09012345678' })
      .where(eq(users.id, user.id))
      .returning()
    expect(changed!.updatedAt.getTime()).toBeGreaterThan(user.updatedAt.getTime())

    // DB が入れた日時（defaultNow）も、JavaScript の Date に直した値と一致する
    const found = await database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.createdAt, user.createdAt))
    expect(found).toContainEqual({ id: user.id })
  })
})

describe('invitations', () => {
  const valuesOf = (values: Partial<typeof invitations.$inferInsert>) => ({
    email: 'invited@example.com',
    role: 'CLUB_MEMBER' as const,
    tokenHash: randomUUID().padEnd(64, '0'),
    expiresAt: new Date(0),
    ...values,
  })
  const insert = (values: Partial<typeof invitations.$inferInsert>) =>
    database.db.insert(invitations).values(valuesOf(values))

  it('同じアドレスに残せる招待は 1 つ。登録済み・取り消しなら、また作れる', async () => {
    await insert({ acceptedAt: new Date() })
    await insert({ revokedAt: new Date() })
    await insert({})
    await expectRejectedBy('invitations_open_email_unique', insert({}))
    await expectRejectedBy('invitations_email_lowercase_check', insert({ email: 'A@example.com' }))
  })

  it('ロールと部門・保護者の組み合わせが違うと保存できない', async () => {
    const { id: departmentId } = await createDepartment(database.db)
    const { id: guardianId } = await createUser(database.db)
    const scope = 'invitations_role_scope_check'
    await expectRejectedBy(scope, insert({ role: 'OFFICE', departmentId }))
    await expectRejectedBy(scope, insert({ role: 'COACH' }))
    await expectRejectedBy(
      'invitations_guardian_check',
      insert({ role: 'COACH', departmentId, guardianId }),
    )
  })
})

describe('role_change_logs', () => {
  it('操作の種類と、ロール・保護者の有無が合うときだけ保存できる', async () => {
    const { id: targetUserId } = await createUser(database.db)
    const { id: relatedUserId } = await createUser(database.db)
    const role = 'COACH' as const
    const shapes = [{}, { role }, { relatedUserId }, { role, relatedUserId }]
    // 上の 4 つのうち、保存できるものの番号
    const allowed = { GRANT: 1, REVOKE: 1, LINK: 2, UNLINK: 2, PASSWORD_RESET: 0, UNKNOWN: -1 }
    for (const [name, index] of Object.entries(allowed)) {
      const action = name as 'GRANT'
      for (const [i, shape] of shapes.entries()) {
        const insert = database.db.insert(roleChangeLogs).values({ targetUserId, action, ...shape })
        if (i === index) await insert
        else await expectRejectedBy('role_change_logs_shape_check', insert)
      }
    }
  })
})
