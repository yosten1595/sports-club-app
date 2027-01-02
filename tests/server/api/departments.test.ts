import { beforeAll, expect, it } from 'vitest'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)
let cookie: string

beforeAll(async () => {
  const { db } = database
  await createDepartment(db, { name: '陸上部門', sortOrder: 3 })
  await createDepartment(db, { name: '卓球部門', sortOrder: 2, closedAt: new Date(0) })
  await createDepartment(db, {
    name: 'サッカー部門',
    sortOrder: 1,
    representativePhone: '0312345678',
  })
  const office = await createMember(db, {}, [['OFFICE']])
  cookie = (await api.login(office.email!, PASSWORD)).cookie
})

const list = (query = '') => api.request('GET', `/api/departments${query}`, { cookie })

it.each([
  ['', ['サッカー部門', '卓球部門', '陸上部門']],
  ['?status=ACTIVE', ['サッカー部門', '陸上部門']],
  ['?status=CLOSED', ['卓球部門']],
])('部門を、決めた順に返す（%s）', async (query, names) => {
  const { status, body } = await list(query)
  expect(status).toBe(200)
  expect(body.items.map((item: { name: string }) => item.name)).toEqual(names)
})

it('返すのは、決めた項目だけ', async () => {
  expect((await list('?status=CLOSED')).body).toEqual({
    items: [{ id: expect.any(Number), name: '卓球部門', closedAt: '1970-01-01T00:00:00.000Z' }],
  })
})

it('ない状態は 400', async () => {
  expect((await list('?status=ALL')).status).toBe(400)
})
