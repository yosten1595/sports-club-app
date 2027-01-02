import { beforeAll, describe, expect, it, vi } from 'vitest'
import { clubSettings, guardianStudents, invitations } from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { apiRoutes, useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../../support/factories.ts'

vi.mock('nodemailer', () => import('../../support/mail.ts'))

// 権限表のテスト：ロール × 操作のすべての組み合わせ（要件定義書 4.1・各機能定義書の 2 章）。
// API を足したら、下の OPERATIONS に足す。足し忘れると、最後のテストが失敗する
const database = useTestDatabase()
const api = useTestApi(database)

const PEOPLE = ['事務局', '指導者', '保護者', '生徒', '部門なしの子', '会員'] as const
type Person = (typeof PEOPLE)[number]
const ROLES: Partial<Record<Person, Role>> = {
  事務局: 'OFFICE',
  指導者: 'COACH',
  保護者: 'GUARDIAN',
  生徒: 'STUDENT',
}

interface Operation {
  name: string
  method: string
  /** server/api/ の URL。:id には prepare が返した ID が入る */
  url: string
  /** URL の後ろに付けるもの */
  query?: string
  /** できる人と、そのときのステータス（ほかの人の子では、大人に返す 404） */
  allowed: readonly Person[]
  status: number
  /** できない人に返すステータス */
  denied?: number
  /** 1 回ごとに、対象のデータを新しく作る */
  prepare?: (userId: number) => Promise<number>
  body?: () => unknown
}

const newInvitation = async () => {
  const [created] = await database.db
    .insert(invitations)
    .values({
      email: `${uniqueText()}@example.com`,
      role: 'CLUB_MEMBER',
      tokenHash: uniqueText().padEnd(64, '0'),
      expiresAt: new Date(Date.now() + 60_000),
    })
    .returning()
  return created!.id
}

/** ログイン ID だけの子（email を渡せば、メールアドレスのある子）を作り、その保護者と結び付ける */
const newChild = async (guardianId: number, email: string | null = null) => {
  const child = await createMember(database.db, { email, loginId: uniqueText() })
  await database.db.insert(guardianStudents).values({ guardianId, studentId: child.id })
  return child.id
}
/** だれも使っていない部門 */
const newDepartment = async () =>
  (await createDepartment(database.db, { updatedAt: new Date(UPDATED_AT) })).id
const newChildOfOther = async () => newChild((await createMember(database.db)).id)

const UPDATED_AT = '2027-01-01T00:00:00.000Z'
const ADULTS = ['事務局', '指導者', '保護者', '会員'] as const
const office = { allowed: ['事務局'], denied: 404 } as const
const NAME = {
  familyName: '山田',
  givenName: '花子',
  familyNameKana: 'やまだ',
  givenNameKana: 'はなこ',
}
const OPERATIONS: Operation[] = [
  { name: '自分の情報を見る', method: 'GET', url: '/api/me', allowed: PEOPLE, status: 200 },
  {
    name: '設定の画面に出す、自分の情報を見る',
    method: 'GET',
    url: '/api/me/profile',
    allowed: PEOPLE,
    status: 200,
  },
  {
    name: '自分の名前・ふりがなを変える',
    method: 'PATCH',
    url: '/api/me/profile',
    allowed: ADULTS,
    status: 200,
    denied: 403,
    body: () => NAME,
  },
  {
    name: '自分の携帯番号を登録する・連絡先に載せる',
    method: 'PATCH',
    url: '/api/me/profile',
    allowed: ['事務局', '指導者'],
    status: 200,
    denied: 403,
    body: () => ({ phone: '09012345678', phonePublic: true }),
  },
  {
    name: '自分の子の一覧を見る',
    method: 'GET',
    url: '/api/me/children',
    allowed: ADULTS,
    status: 200,
    denied: 403,
  },
  {
    name: '子どものアカウントを作る',
    method: 'POST',
    url: '/api/me/children',
    allowed: ['保護者', '会員'],
    status: 200,
    denied: 403,
    body: () => ({ ...NAME, loginId: uniqueText(), password: PASSWORD, departmentId: null }),
  },
  {
    name: '自分の子の名前・ふりがなを変える',
    method: 'PATCH',
    url: '/api/me/children/:id',
    allowed: ADULTS,
    status: 200,
    denied: 403,
    prepare: (userId) => newChild(userId),
    body: () => NAME,
  },
  {
    name: 'ほかの人の子の名前・ふりがなを変える',
    method: 'PATCH',
    url: '/api/me/children/:id',
    allowed: ADULTS,
    status: 404,
    denied: 403,
    prepare: newChildOfOther,
    body: () => NAME,
  },
  {
    name: '自分の子のパスワードを設定し直す（ログイン ID だけの子）',
    method: 'POST',
    url: '/api/me/children/:id/password',
    allowed: ADULTS,
    status: 204,
    denied: 403,
    prepare: (userId) => newChild(userId),
    body: () => ({ password: PASSWORD }),
  },
  {
    name: '自分の子のパスワードを設定し直す（メールアドレスのある子）',
    method: 'POST',
    url: '/api/me/children/:id/password',
    allowed: [],
    status: 204,
    denied: 403,
    prepare: (userId) => newChild(userId, `${uniqueText()}@example.com`),
    body: () => ({ password: PASSWORD }),
  },
  {
    name: 'ほかの人の子のパスワードを設定し直す',
    method: 'POST',
    url: '/api/me/children/:id/password',
    allowed: ADULTS,
    status: 404,
    denied: 403,
    prepare: newChildOfOther,
    body: () => ({ password: PASSWORD }),
  },
  {
    name: '招待の一覧を見る',
    method: 'GET',
    url: '/api/invitations',
    ...office,
    status: 200,
  },
  {
    name: '招待する',
    method: 'POST',
    url: '/api/invitations',
    ...office,
    status: 200,
    body: () => ({ email: `${uniqueText()}@example.com`, departmentId: null, role: 'CLUB_MEMBER' }),
  },
  {
    name: '招待を再送する',
    method: 'POST',
    url: '/api/invitations/:id/resend',
    ...office,
    status: 200,
    prepare: newInvitation,
  },
  {
    name: '招待を取り消す',
    method: 'POST',
    url: '/api/invitations/:id/revoke',
    ...office,
    status: 204,
    prepare: newInvitation,
  },
  {
    name: '部門の一覧を見る',
    method: 'GET',
    url: '/api/departments',
    ...office,
    status: 200,
  },
  {
    name: '部門を追加する',
    method: 'POST',
    url: '/api/departments',
    ...office,
    status: 200,
    body: () => ({ name: uniqueText(), representativePhone: null }),
  },
  {
    name: '部門の名前と代表番号を変える',
    method: 'PATCH',
    url: '/api/departments/:id',
    ...office,
    status: 200,
    prepare: newDepartment,
    body: () => ({ name: uniqueText(), representativePhone: null, updatedAt: UPDATED_AT }),
  },
  {
    name: '部門を削除する',
    method: 'DELETE',
    url: '/api/departments/:id',
    ...office,
    status: 204,
    prepare: newDepartment,
  },
  {
    name: 'クラブの代表番号と会員の人数を見る',
    method: 'GET',
    url: '/api/club-settings',
    ...office,
    status: 200,
  },
  {
    name: 'クラブの代表番号を変える',
    method: 'PATCH',
    url: '/api/club-settings',
    ...office,
    status: 200,
    prepare: async () => {
      await database.db.update(clubSettings).set({ updatedAt: new Date(UPDATED_AT) })
      return 0
    },
    body: () => ({ representativePhone: null, updatedAt: UPDATED_AT }),
  },
  {
    name: '保護者の候補を探す',
    method: 'GET',
    url: '/api/users/guardian-candidates',
    query: `?q=${encodeURIComponent('山田')}`,
    ...office,
    status: 200,
  },
]

const cookies = {} as Record<Person, string>
const ids = {} as Record<Person, number>

beforeAll(async () => {
  await database.db.insert(clubSettings).values({ name: 'みらいスポーツクラブ' })
  const department = await createDepartment(database.db)
  const parent = await createMember(database.db)
  for (const person of PEOPLE) {
    const role = ROLES[person]
    const departmentId = role === 'OFFICE' ? undefined : department.id
    const user = await createMember(database.db, {}, role ? [[role, departmentId]] : [])
    if (person === '部門なしの子') {
      await database.db
        .insert(guardianStudents)
        .values({ guardianId: parent.id, studentId: user.id })
    }
    ids[person] = user.id
    cookies[person] = (await api.login(user.email!, PASSWORD)).cookie
  }
})

describe.each(OPERATIONS)('$name', (operation) => {
  it.each(PEOPLE)('%s', async (person) => {
    const { method, url, query = '', allowed, status, denied, prepare, body } = operation
    const path = url.replace(':id', String(await prepare?.(ids[person]))) + query
    const response = await api.request(method, path, { cookie: cookies[person], body: body?.() })
    expect(response.status).toBe(allowed.includes(person) ? status : denied)
  })
})

it('ログインが必要な API は、すべて権限表にある', () => {
  const listed = [...new Set(OPERATIONS.map(({ method, url }) => `${method} ${url}`))]
  const all = apiRoutes
    .filter(({ method, url }) => method && !url.startsWith('/api/auth/'))
    .map(({ method, url }) => `${method} ${url}`)
  expect(listed.sort()).toEqual(all.sort())
})
