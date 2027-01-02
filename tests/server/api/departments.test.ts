import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  departments,
  invitations,
  memberships,
  roleChangeLogs,
} from '../../../server/db/schema/index.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)
let cookie: string
let officeId: number

beforeAll(async () => {
  const office = await createMember(database.db, {}, [['OFFICE']])
  officeId = office.id
  cookie = (await api.login(office.email!, PASSWORD)).cookie
})

const request = (method: string, path = '', body?: unknown) =>
  api.request(method, `/api/departments${path}`, { cookie, body })
const rowOf = async (id: number) =>
  (await database.db.select().from(departments).where(eq(departments.id, id)))[0]
const errorCode = (response: { status: number; body: { error?: { code: string } } | null }) => [
  response.status,
  response.body?.error?.code,
]
const newName = () => `部門 ${uniqueText()}`

describe('一覧', () => {
  let soccer: { id: number }

  beforeAll(async () => {
    const { db } = database
    await createDepartment(db, { name: '陸上部門', sortOrder: 3 })
    await createDepartment(db, { name: '卓球部門', sortOrder: 2, closedAt: new Date(0) })
    soccer = await createDepartment(db, {
      name: 'サッカー部門',
      sortOrder: 1,
      representativePhone: '0312345678',
    })
    // 2 人・所属は 3 つ
    await createMember(db, {}, [
      ['COACH', soccer.id],
      ['GUARDIAN', soccer.id],
    ])
    await createMember(db, {}, [['STUDENT', soccer.id]])
    await db.insert(invitations).values({
      email: 'invited@example.com',
      departmentId: soccer.id,
      role: 'COACH',
      tokenHash: '0'.repeat(64),
      expiresAt: new Date(),
      revokedAt: new Date(),
    })
  })

  it.each([
    ['', ['サッカー部門', '卓球部門', '陸上部門']],
    ['?status=ACTIVE', ['サッカー部門', '陸上部門']],
    ['?status=CLOSED', ['卓球部門']],
  ])('部門を、作った順に返す（%s）', async (query, names) => {
    const { status, body } = await request('GET', query)
    expect(status).toBe(200)
    expect(body.items.map((item: { name: string }) => item.name)).toEqual(names)
  })

  it('代表番号・人数（兼ねる人は 1 人）・使われている件数を返す。返すのは、決めた項目だけ', async () => {
    const { body } = await request('GET')
    expect(body.items[0]).toEqual({
      id: soccer.id,
      name: 'サッカー部門',
      representativePhone: '03-1234-5678',
      closedAt: null,
      updatedAt: expect.any(String),
      memberCount: 2,
      usage: { memberships: 3, invitations: 1, roleChangeLogs: 0 },
    })
    expect(body.items[1]).toMatchObject({
      representativePhone: null,
      closedAt: '1970-01-01T00:00:00.000Z',
      memberCount: 0,
      usage: { memberships: 0, invitations: 0, roleChangeLogs: 0 },
    })
  })

  it('ない状態は 400', async () => {
    expect((await request('GET', '?status=ALL')).status).toBe(400)
  })
})

describe('追加する', () => {
  it('いちばん後ろに、活動中の部門を作る', async () => {
    const name = newName()
    const { status, body } = await request('POST', '', {
      name: ` ${name} `,
      representativePhone: '03-1234-5678',
      // 決まりにない項目は捨てる
      closedAt: '2027-01-01T00:00:00Z',
    })
    expect(status).toBe(200)
    expect(body).toMatchObject({ name, representativePhone: '03-1234-5678', closedAt: null })
    expect(await rowOf(body.id)).toMatchObject({ representativePhone: '0312345678' })
    expect((await request('GET')).body.items.at(-1).id).toBe(body.id)
  })

  it('同じ名前は、閉鎖した部門でも 409', async () => {
    const { name } = await createDepartment(database.db, { closedAt: new Date() })
    const response = await request('POST', '', { name, representativePhone: null })
    expect(errorCode(response)).toEqual([409, 'DEPARTMENT_NAME_TAKEN'])
  })

  it.each([
    ['name', { name: 'あ'.repeat(31), representativePhone: null }],
    ['representativePhone', { name: '水泳部門', representativePhone: '123' }],
  ])('入力の間違い（%s）は 400', async (field, body) => {
    const response = await request('POST', '', body)
    expect(response.status).toBe(400)
    expect(response.body.error.details).toMatchObject([{ field }])
  })
})

describe('編集する', () => {
  const edit = (id: number, updatedAt: string | Date, values: object = {}) =>
    request('PATCH', `/${id}`, { name: newName(), representativePhone: null, updatedAt, ...values })

  it('名前と代表番号を変える。続けて変えるときは、返ってきた updatedAt を使う', async () => {
    const { id, updatedAt } = await createDepartment(database.db, { closedAt: new Date() })
    const name = newName()
    const first = await edit(id, updatedAt, { name, representativePhone: '0312345678' })
    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ id, name, representativePhone: '03-1234-5678' })
    expect(first.body.updatedAt).not.toBe(updatedAt.toISOString())
    expect((await edit(id, first.body.updatedAt)).body.representativePhone).toBeNull()
  })

  it('ほかの人が先に変えていたら 409 で、変えない', async () => {
    const { id, updatedAt } = await createDepartment(database.db)
    const { name } = (await edit(id, updatedAt)).body
    expect(errorCode(await edit(id, updatedAt))).toEqual([409, 'CONFLICT'])
    expect(await rowOf(id)).toMatchObject({ name })
  })

  it('ほかの部門と同じ名前は 409。自分の名前のままなら保存できる', async () => {
    const other = await createDepartment(database.db)
    const { id, name, updatedAt } = await createDepartment(database.db)
    const taken = await edit(id, updatedAt, { name: other.name })
    expect(errorCode(taken)).toEqual([409, 'DEPARTMENT_NAME_TAKEN'])
    expect((await edit(id, updatedAt, { name })).status).toBe(200)
  })

  it('updatedAt がなければ 400、ない部門は、入力が間違っていても 404', async () => {
    const { id } = await createDepartment(database.db)
    expect((await request('PATCH', `/${id}`, { name: '陸上' })).status).toBe(400)
    expect((await request('PATCH', '/999999', {})).status).toBe(404)
  })
})

describe('削除する', () => {
  it('どこからも使われていない部門を消す。もう一度消すと 404', async () => {
    const { id } = await createDepartment(database.db)
    expect((await request('DELETE', `/${id}`)).status).toBe(204)
    expect(await rowOf(id)).toBeUndefined()
    expect((await request('DELETE', `/${id}`)).status).toBe(404)
  })

  it.each<[string, (departmentId: number) => Promise<unknown>]>([
    [
      '所属',
      (departmentId) =>
        database.db.insert(memberships).values({ userId: officeId, departmentId, role: 'COACH' }),
    ],
    [
      '取り消した招待',
      (departmentId) =>
        database.db.insert(invitations).values({
          email: `${uniqueText()}@example.com`,
          departmentId,
          role: 'COACH',
          tokenHash: uniqueText().padEnd(64, '0'),
          expiresAt: new Date(),
          revokedAt: new Date(),
        }),
    ],
    [
      '権限変更の記録',
      (departmentId) =>
        database.db
          .insert(roleChangeLogs)
          .values({ targetUserId: officeId, action: 'GRANT', departmentId, role: 'COACH' }),
    ],
  ])('%s が 1 件でもあれば 409 で、消さない', async (_, use) => {
    const { id } = await createDepartment(database.db)
    await use(id)
    expect(errorCode(await request('DELETE', `/${id}`))).toEqual([409, 'DEPARTMENT_IN_USE'])
    expect(await rowOf(id)).toBeDefined()
    const { items } = (await request('GET')).body
    const { usage } = items.find((item: { id: number }) => item.id === id)
    expect(Object.values(usage).toSorted()).toEqual([0, 0, 1])
  })
})
