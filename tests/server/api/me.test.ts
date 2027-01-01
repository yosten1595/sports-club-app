import { beforeAll, expect, it } from 'vitest'
import { clubSettings, guardianStudents } from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)

const ids: Record<string, number> = {}

beforeAll(async () => {
  await database.db.insert(clubSettings).values({ name: 'クラブ' })
  // 作った順と、並べる順を逆にする
  ids.陸上 = (await createDepartment(database.db, { name: '陸上', sortOrder: 2 })).id
  ids.サッカー = (await createDepartment(database.db, { name: 'サッカー', sortOrder: 1 })).id
  ids.閉鎖 = (
    await createDepartment(database.db, { name: '閉鎖', sortOrder: 0, closedAt: new Date() })
  ).id
})

type Case = {
  who: string
  has: [Role, string?][]
  family?: 'guardian' | 'child'
  roles: Role[]
  isChild?: boolean
  hasChildren?: boolean
  departments?: string[]
}
const cases: Case[] = [
  {
    who: '事務局（閉鎖した部門の指導者だった）',
    has: [['OFFICE'], ['COACH', '閉鎖']],
    roles: ['CLUB_MEMBER', 'OFFICE'],
  },
  {
    who: '指導者で、ほかの部門の保護者',
    has: [
      ['GUARDIAN', '陸上'],
      ['COACH', 'サッカー'],
      ['COACH', '閉鎖'],
    ],
    family: 'guardian',
    roles: ['CLUB_MEMBER', 'COACH', 'GUARDIAN'],
    hasChildren: true,
    departments: ['COACH:サッカー', 'GUARDIAN:陸上'],
  },
  {
    who: '2 つの部門の保護者',
    has: [
      ['GUARDIAN', 'サッカー'],
      ['GUARDIAN', '陸上'],
    ],
    roles: ['CLUB_MEMBER', 'GUARDIAN'],
    departments: ['GUARDIAN:サッカー', 'GUARDIAN:陸上'],
  },
  { who: '会員', has: [], roles: ['CLUB_MEMBER'] },
  {
    who: '保護者のいない生徒',
    has: [['STUDENT', 'サッカー']],
    roles: ['CLUB_MEMBER', 'STUDENT'],
    isChild: true,
    departments: ['STUDENT:サッカー'],
  },
  {
    who: '閉鎖した部門だけの生徒（子どもの制限は残る）',
    has: [['STUDENT', '閉鎖']],
    roles: ['CLUB_MEMBER'],
    isChild: true,
  },
  { who: '部門なしの子', has: [], family: 'child', roles: ['CLUB_MEMBER'], isChild: true },
]

it.each(cases)('$who', async (expected) => {
  const user = await createMember(
    database.db,
    {},
    expected.has.map(([role, name]) => [role, name ? ids[name] : undefined]),
  )
  if (expected.family) {
    const other = await createMember(database.db)
    const [guardianId, studentId] =
      expected.family === 'guardian' ? [user.id, other.id] : [other.id, user.id]
    await database.db.insert(guardianStudents).values({ guardianId, studentId })
  }

  const { cookie } = await api.login(user.email!, PASSWORD)
  const { status, body } = await api.request('GET', '/api/me', { cookie })
  expect(status).toBe(200)
  const { memberships, roles, ...rest } = body
  // 決めた項目だけを返す（メールアドレスや電話番号を、うっかり足さない）
  expect(rest).toEqual({
    id: user.id,
    name: '山田 太郎',
    clubName: 'クラブ',
    isChild: expected.isChild ?? false,
    hasChildren: expected.hasChildren ?? false,
  })
  expect(roles.toSorted()).toEqual(expected.roles.toSorted())
  const inDepartments = memberships.filter((m: { departmentId: number | null }) => m.departmentId)
  expect(
    inDepartments.map(
      (m: { role: Role; departmentName: string }) => `${m.role}:${m.departmentName}`,
    ),
  ).toEqual(expected.departments ?? [])
})
