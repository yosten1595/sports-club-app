import { expect, it } from 'vitest'
import { clubSettings } from '../../../server/db/schema/index.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'

const database = useTestDatabase()
const api = useTestApi(database)

it('ログインしていなくても、クラブの名前だけを返す', async () => {
  // まだ決めていないとき
  expect(await api.request('GET', '/api/auth/club')).toMatchObject({
    status: 200,
    body: { name: null },
  })

  await database.db
    .insert(clubSettings)
    .values({ name: 'みどり台スポーツクラブ', representativePhone: '0451234567' })
  const { status, body } = await api.request('GET', '/api/auth/club')
  expect(status).toBe(200)
  expect(body).toEqual({ name: 'みどり台スポーツクラブ' })
})
