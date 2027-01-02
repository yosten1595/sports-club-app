import { eq, sql } from 'drizzle-orm'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createWithUser } from '../../../server/db/client.ts'
import {
  clubSettings,
  contactDirectory,
  departments,
  guardianStudents,
  invitations,
  memberships,
  roleChangeLogs,
  users,
} from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createUser } from '../../support/factories.ts'

// サーバーの処理を通さずに、アプリと同じ DB のユーザー（app_user）で直接問い合わせる。
// 見える行は organization.md 9 章・account.md 9 章の表のとおり。

const database = useTestDatabase()

const DEPARTMENTS = ['サッカー', '野球', '閉鎖した部門'] as const
type Department = (typeof DEPARTMENTS)[number]

/** 登場する人と、その所属。閉鎖した部門にも、サッカーの指導者・保護者がいる */
const PEOPLE = {
  事務局: [['CLUB_MEMBER'], ['OFFICE']],
  指導者: [['CLUB_MEMBER'], ['COACH', 'サッカー'], ['COACH', '閉鎖した部門']],
  保護者: [['CLUB_MEMBER'], ['GUARDIAN', 'サッカー'], ['GUARDIAN', '閉鎖した部門']],
  生徒: [['CLUB_MEMBER'], ['STUDENT', 'サッカー']],
  会員: [['CLUB_MEMBER']],
  同じ部門の保護者: [['CLUB_MEMBER'], ['GUARDIAN', 'サッカー']],
  同じ部門の生徒: [['CLUB_MEMBER'], ['STUDENT', 'サッカー']],
  野球の指導者: [['CLUB_MEMBER'], ['COACH', '野球']],
  野球の保護者: [['CLUB_MEMBER'], ['GUARDIAN', '野球']],
  野球の生徒: [['CLUB_MEMBER'], ['STUDENT', '野球']],
  閉鎖した部門の保護者: [['CLUB_MEMBER'], ['GUARDIAN', '閉鎖した部門']],
  閉鎖した部門の生徒: [['CLUB_MEMBER'], ['STUDENT', '閉鎖した部門']],
  // クラブをやめると、所属が消え、やめた日時が入る。片方だけでも見えなくなることを確かめるための 2 人
  クラブ会員の所属がない人: [['OFFICE']],
  やめた日時が入った人: [['CLUB_MEMBER'], ['OFFICE']],
} satisfies Record<string, [Role, Department?][]>
type Person = keyof typeof PEOPLE

const FAMILIES: [guardian: Person, child: Person][] = [
  ['保護者', '生徒'],
  ['同じ部門の保護者', '同じ部門の生徒'],
  ['野球の保護者', '野球の生徒'],
  ['閉鎖した部門の保護者', '閉鎖した部門の生徒'],
]

const everyone = Object.keys(PEOPLE) as Person[]
const allFamilies = FAMILIES.map(([guardian, child]) => `${guardian}→${child}`)
const rolesOf = (person: Person): [Role, Department?][] => PEOPLE[person]
const membershipsOf = (...people: Person[]) =>
  people.flatMap((person) => rolesOf(person).map((membership) => [person, ...membership].join(':')))

const ids = {} as Record<Person, number>
const personOf = (id: number) => everyone.find((person) => ids[person] === id) ?? `知らない人 ${id}`

let pool: pg.Pool
let withUser: ReturnType<typeof createWithUser>

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: database.appUserUrl })
  withUser = createWithUser(pool)

  await database.db.insert(clubSettings).values({ name: 'みらいスポーツクラブ' })
  const departmentIds = {} as Record<Department, number>
  for (const name of DEPARTMENTS) {
    const department = await createDepartment(database.db, {
      name,
      representativePhone: '0312345678',
      closedAt: name === '閉鎖した部門' ? new Date() : null,
    })
    departmentIds[name] = department.id
  }
  for (const person of everyone) {
    const deletedAt = person === 'やめた日時が入った人' ? new Date() : null
    ids[person] = (await createUser(database.db, { deletedAt })).id
    for (const [role, department] of rolesOf(person)) {
      await database.db.insert(memberships).values({
        userId: ids[person],
        role,
        departmentId: department ? departmentIds[department] : null,
      })
    }
  }
  await database.db
    .insert(guardianStudents)
    .values(FAMILIES.map(([g, c]) => ({ guardianId: ids[g], studentId: ids[c] })))
})

afterAll(() => pool.end())

/** その人に見える行を、テーブルごとに読める名前で返す */
function readAll(userId: number) {
  return withUser(userId, async (tx) => {
    const departmentNames = new Map(
      (await database.db.select().from(departments)).map((d) => [d.id, d.name]),
    )
    return {
      clubSettings: (await tx.select().from(clubSettings)).map((row) => row.name),
      departments: (await tx.select({ name: departments.name }).from(departments))
        .map((row) => row.name)
        .sort(),
      users: (await tx.select().from(users)).map((row) => personOf(row.id)).sort(),
      memberships: (await tx.select().from(memberships))
        .map((row) =>
          [personOf(row.userId), row.role, departmentNames.get(row.departmentId ?? 0)]
            .filter(Boolean)
            .join(':'),
        )
        .sort(),
      guardianStudents: (await tx.select().from(guardianStudents))
        .map((row) => `${personOf(row.guardianId)}→${personOf(row.studentId)}`)
        .sort(),
    }
  })
}

const NOTHING = {
  clubSettings: [],
  departments: [],
  users: [],
  memberships: [],
  guardianStudents: [],
}

describe('ロールごとに見える行', () => {
  const openDepartments = ['サッカー', '野球']
  const cases: {
    person: Person
    departments: string[]
    users: Person[]
    guardianStudents: string[]
  }[] = [
    {
      person: '事務局',
      departments: [...DEPARTMENTS],
      users: everyone,
      guardianStudents: allFamilies,
    },
    {
      // 指導している生徒の親子は見えるが、users（電話番号などを含む）は見えない。閉鎖した部門の親子も見えない
      person: '指導者',
      departments: openDepartments,
      users: ['指導者'],
      guardianStudents: ['保護者→生徒', '同じ部門の保護者→同じ部門の生徒'],
    },
    {
      person: '保護者',
      departments: openDepartments,
      users: ['保護者', '生徒'],
      guardianStudents: ['保護者→生徒'],
    },
    {
      // 子から、保護者の users は見えない
      person: '生徒',
      departments: openDepartments,
      users: ['生徒'],
      guardianStudents: ['保護者→生徒'],
    },
    { person: '会員', departments: openDepartments, users: ['会員'], guardianStudents: [] },
  ]

  it.each(cases)('$person', async (expected) => {
    expect(await readAll(ids[expected.person])).toEqual({
      clubSettings: ['みらいスポーツクラブ'],
      departments: expected.departments.toSorted(),
      users: expected.users.toSorted(),
      // 所属は、users が見える人の分だけが見える
      memberships: membershipsOf(...expected.users).sort(),
      guardianStudents: expected.guardianStudents.toSorted(),
    })
  })
})

describe('在籍中でない人', () => {
  it('いない人の ID では、何も見えない', async () => {
    expect(await readAll(999_999_999)).toEqual(NOTHING)
  })

  it.each<Person>(['クラブ会員の所属がない人', 'やめた日時が入った人'])(
    '%sは、事務局の所属が残っていても、何も見えない',
    async (person) => {
      expect(await readAll(ids[person])).toEqual(NOTHING)
    },
  )
})

describe('app_user ができないこと', () => {
  const PERMISSION_DENIED = '42501'

  async function expectDenied(statement: string) {
    const query = withUser(ids.事務局, (tx) => tx.execute(sql.raw(statement)))
    const error = await query.then(
      () => undefined,
      (reason: unknown) => reason,
    )
    expect(error, `できてしまった：${statement}`).toBeInstanceOf(Error)
    expect((error as Error).cause).toMatchObject({ code: PERMISSION_DENIED })
  }

  it('部門の代表番号は、事務局でも直接読めない', async () => {
    await expectDenied('SELECT representative_phone FROM departments')
  })

  it.each([
    ['users', 'deleted_at'],
    ['memberships', 'created_at'],
    ['guardian_students', 'created_at'],
  ])('%s は、事務局でもまだ書けない', async (table, column) => {
    await expectDenied(`INSERT INTO ${table} DEFAULT VALUES`)
    await expectDenied(`UPDATE ${table} SET ${column} = now()`)
    await expectDenied(`DELETE FROM ${table}`)
  })

  it.each([
    "INSERT INTO club_settings (name) VALUES ('x')",
    "UPDATE club_settings SET name = 'x'",
    'DELETE FROM club_settings',
    'UPDATE departments SET closed_at = now()',
    'UPDATE departments SET sort_order = 1',
    "INSERT INTO departments (name, sort_order, closed_at) VALUES ('x', 1, now())",
    'INSERT INTO role_change_logs DEFAULT VALUES',
    'UPDATE role_change_logs SET actor_id = NULL',
    'DELETE FROM role_change_logs',
    "UPDATE contact_directory SET phone = '0'",
  ])('事務局でもできない：%s', expectDenied)

  it.each(['app_user', 'app_auth'])('%s は、RLS を飛ばせるユーザーではない', async (name) => {
    const { rows } = await database.db.execute(
      sql`SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = ${name}`,
    )
    expect(rows).toEqual([
      { rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false },
    ])
  })
})

describe('自分と自分の子の情報を変える', () => {
  const change = (person: Person) =>
    withUser(ids[person], async (tx) => {
      const changed = await tx
        .update(users)
        .set({ phone: '09012345678' })
        .returning({ id: users.id })
      return changed.map(({ id }) => personOf(id)).sort()
    })

  it('条件を付けずに変えても、変わるのは自分と自分の子だけ。子ども・やめた人は、自分も変えられない', async () => {
    const isGone: Person[] = ['クラブ会員の所属がない人', 'やめた日時が入った人']
    for (const person of everyone) {
      const isStudent = rolesOf(person).some(([role]) => role === 'STUDENT')
      const expected = isStudent || isGone.includes(person) ? [] : [person]
      const children = FAMILIES.flatMap(([guardian, child]) => (guardian === person ? [child] : []))
      expect(await change(person), person).toEqual([...expected, ...children].sort())
    }
  })

  it('部門なしの子も、変えられない', async () => {
    const child = await createUser(database.db)
    await database.db.insert(memberships).values({ userId: child.id, role: 'CLUB_MEMBER' })
    await database.db.insert(guardianStudents).values({ guardianId: ids.会員, studentId: child.id })
    const changed = await withUser(child.id, (tx) =>
      tx.update(users).set({ phone: null }).returning(),
    )
    expect(changed).toEqual([])
    await database.db.delete(guardianStudents).where(eq(guardianStudents.studentId, child.id))
    await database.db.delete(memberships).where(eq(memberships.userId, child.id))
    await database.db.delete(users).where(eq(users.id, child.id))
  })

  it.each(['id', 'email', 'login_id'])('%s は変えられない', async (column) => {
    const query = withUser(ids.会員, (tx) =>
      tx.execute(sql.raw(`UPDATE users SET ${column} = NULL`)),
    )
    await expect(query).rejects.toMatchObject({ cause: { code: '42501' } })
  })
})

describe('部門とクラブの代表番号', () => {
  it('変える・消すことと、代表番号・権限変更の記録を読むことは、事務局だけ', async () => {
    await database.db
      .insert(roleChangeLogs)
      .values({ targetUserId: ids.会員, action: 'GRANT', role: 'CLUB_MEMBER' })
    const unused = await createDepartment(database.db)
    for (const person of everyone) {
      const counts = withUser(ids[person], async (tx) => {
        const phone = { representativePhone: '0312345678' }
        return {
          phones: (await tx.select().from(contactDirectory)).length,
          logs: (await tx.select().from(roleChangeLogs)).length,
          club: (await tx.update(clubSettings).set(phone)).rowCount,
          changed: (await tx.update(departments).set(phone)).rowCount,
          deleted: (await tx.delete(departments).where(eq(departments.id, unused.id))).rowCount,
        }
      })
      const all = DEPARTMENTS.length + 1
      expect(await counts, person).toEqual(
        person === '事務局'
          ? { phones: all, logs: 1, club: 1, changed: all, deleted: 1 }
          : { phones: 0, logs: 0, club: 0, changed: 0, deleted: 0 },
      )
      if (person === '事務局') {
        await database.db.insert(departments).values(unused)
        continue
      }
      const insert = withUser(ids[person], (tx) =>
        tx.insert(departments).values({ name: '新しい部門', sortOrder: 1 }),
      )
      await expect(insert, person).rejects.toMatchObject({ cause: { code: '42501' } })
    }
    await database.db.delete(departments).where(eq(departments.id, unused.id))
  })
})

describe('招待', () => {
  const values = (invitedBy: number, email: string) => ({
    email,
    role: 'CLUB_MEMBER' as const,
    tokenHash: email.padEnd(64, '0'),
    expiresAt: new Date(),
    invitedBy,
  })
  const causeOf = (query: Promise<unknown>) =>
    query.then(
      () => undefined,
      (reason: Error) => reason.cause,
    )

  it('事務局だけが、読める・作れる・変えられる', async () => {
    await withUser(ids.事務局, (tx) =>
      tx.insert(invitations).values(values(ids.事務局, 'office@example.com')),
    )
    for (const person of everyone) {
      const isOffice = person === '事務局'
      const { read, changed } = await withUser(ids[person], async (tx) => ({
        read: (await tx.select().from(invitations)).length,
        changed: (await tx.update(invitations).set({ revokedAt: null }).returning()).length,
      }))
      expect({ person, read, changed }).toEqual({
        person,
        read: Number(isOffice),
        changed: Number(isOffice),
      })
      if (isOffice) continue
      const insert = withUser(ids[person], (tx) =>
        tx.insert(invitations).values(values(ids[person], 'other@example.com')),
      )
      expect(await causeOf(insert), person).toMatchObject({ code: '42501' })
    }
  })

  it('事務局でも、ほかの人の名前で招待できない。宛先・ロール・登録済みの印を変えられず、消せない', async () => {
    const insert = withUser(ids.事務局, (tx) =>
      tx.insert(invitations).values(values(ids.指導者, 'fake@example.com')),
    )
    expect(await causeOf(insert)).toMatchObject({ code: '42501' })
    const accepted = withUser(ids.事務局, (tx) =>
      tx
        .insert(invitations)
        .values({ ...values(ids.事務局, 'done@example.com'), acceptedAt: new Date() }),
    )
    expect(await causeOf(accepted)).toMatchObject({ code: '42501' })
    for (const statement of [
      `UPDATE invitations SET email = 'x@example.com'`,
      `UPDATE invitations SET role = 'OFFICE'`,
      'UPDATE invitations SET accepted_at = now()',
      'DELETE FROM invitations',
    ]) {
      const query = withUser(ids.事務局, (tx) => tx.execute(sql.raw(statement)))
      expect(await causeOf(query), statement).toMatchObject({ code: '42501' })
    }
  })
})

describe('ログイン用のユーザー（app_auth）', () => {
  it.each(['accounts', 'sessions', 'verifications', 'rate_limits'])(
    '%s は、app_user では読めない',
    async (table) => {
      const error = await withUser(ids.事務局, (tx) =>
        tx.execute(sql.raw(`SELECT FROM ${table}`)),
      ).then(
        () => undefined,
        (reason: Error) => reason.cause,
      )
      expect(error).toMatchObject({ code: '42501' })
    },
  )

  it('決めたテーブルと操作だけを使える', async () => {
    const { rows } = await database.db.execute<{ allowed: string }>(
      sql`SELECT table_name || ':' || string_agg(privilege_type, ',' ORDER BY privilege_type) AS allowed
          FROM information_schema.role_table_grants WHERE grantee = 'app_auth'
          GROUP BY table_name ORDER BY table_name`,
    )
    expect(rows.map((row) => row.allowed)).toEqual([
      'accounts:INSERT,SELECT',
      'guardian_students:INSERT,SELECT',
      'invitations:SELECT',
      'memberships:INSERT,SELECT',
      'rate_limits:DELETE,INSERT,SELECT,UPDATE',
      'role_change_logs:INSERT',
      'sessions:DELETE,INSERT,SELECT,UPDATE',
      'users:INSERT,SELECT',
      'verifications:DELETE,INSERT,SELECT',
    ])

    // 列ごとに許しているもの。代表番号は読めず、できた利用者・招待の中身は変えられない
    const { rows: columns } = await database.db.execute<{ allowed: string }>(
      sql`SELECT c.relname || '.' || a.attname || ':' || p.privilege_type AS allowed
          FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid, aclexplode(a.attacl) p
          WHERE p.grantee = 'app_auth'::regrole ORDER BY allowed`,
    )
    expect(columns.map((row) => row.allowed)).toEqual([
      'accounts.password:UPDATE',
      'accounts.updated_at:UPDATE',
      'club_settings.name:SELECT',
      'departments.closed_at:SELECT',
      'departments.id:SELECT',
      'departments.name:SELECT',
      'invitations.accepted_at:UPDATE',
      'users.updated_at:UPDATE',
    ])
  })
})

it('RLS を付け忘れたテーブルがない', async () => {
  const { rows } = await database.db.execute<{ name: string }>(
    sql`SELECT relname AS name FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relrowsecurity`,
  )
  expect(rows).toEqual([])
})

describe('ログイン中の人の ID の受け渡し', () => {
  it('ID を伝えていないと 0 行。同じ接続を使い回しても、前の人の ID が残らない', async () => {
    // 接続を 1 本だけにして、必ず同じ接続を使い回す
    const single = new pg.Pool({ connectionString: database.appUserUrl, max: 1 })
    const withUserOnSingle = createWithUser(single)
    const countWithoutId = async () =>
      (await single.query('SELECT count(*)::int AS count FROM users')).rows
    try {
      expect(await countWithoutId()).toEqual([{ count: 0 }])

      const seen = await withUserOnSingle(ids.事務局, (tx) => tx.select().from(users))
      expect(seen).toHaveLength(everyone.length)
      expect(await countWithoutId()).toEqual([{ count: 0 }])

      const failed = withUserOnSingle(ids.事務局, () => Promise.reject(new Error('途中で失敗')))
      await expect(failed).rejects.toThrow('途中で失敗')
      expect(await countWithoutId()).toEqual([{ count: 0 }])
    } finally {
      await single.end()
    }
  })
})
