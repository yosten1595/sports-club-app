import { beforeAll, expect, it } from 'vitest'
import { clubSettings } from '../../../server/db/schema/index.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, createUser, PASSWORD } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)
let cookie: string

beforeAll(async () => {
  const { db } = database
  await db.insert(clubSettings).values({ name: 'みどり台スポーツクラブ' })
  const open = await createDepartment(db)
  const closed = await createDepartment(db, { closedAt: new Date() })
  const office = await createMember(db, {}, [['OFFICE']])
  await createMember(db, {}, [
    ['COACH', open.id],
    ['GUARDIAN', closed.id],
  ])
  // 部門なしは、この 2 人だけ
  await createMember(db)
  await createMember(db, {}, [['GUARDIAN', closed.id]])
  // やめた人
  await createUser(db, { deletedAt: new Date() })
  cookie = (await api.login(office.email!, PASSWORD)).cookie
})

const request = (method: string, body?: unknown) =>
  api.request(method, '/api/club-settings', { cookie, body })

it('クラブの名前・代表番号と、会員の人数を返す。閉鎖した部門だけの人は、部門なしに数える', async () => {
  const { status, body } = await request('GET')
  expect(status).toBe(200)
  expect(body).toEqual({
    name: 'みどり台スポーツクラブ',
    representativePhone: null,
    updatedAt: expect.any(String),
    memberCount: 4,
    noDepartmentCount: 2,
  })
})

it('代表番号だけを変える。ほかの人が先に変えていたら 409', async () => {
  const { updatedAt } = (await request('GET')).body
  const body = { representativePhone: '03-1234-5678', name: '別の名前', updatedAt }
  const changed = await request('PATCH', body)
  expect(changed.status).toBe(200)
  expect(changed.body).toMatchObject({
    name: 'みどり台スポーツクラブ',
    representativePhone: '03-1234-5678',
    memberCount: 4,
  })
  const again = await request('PATCH', { ...body, representativePhone: null })
  expect([again.status, again.body.error.code]).toEqual([409, 'CONFLICT'])
  expect(await database.db.select().from(clubSettings)).toMatchObject([
    { representativePhone: '0312345678' },
  ])
})

it('電話番号の形が違えば 400', async () => {
  const { updatedAt } = (await request('GET')).body
  expect((await request('PATCH', { representativePhone: '123', updatedAt })).status).toBe(400)
})
