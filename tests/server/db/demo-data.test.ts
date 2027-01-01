import { expect, it } from 'vitest'
import { DEMO_PASSWORD, isDevelopmentDatabase, seedDemo } from '../../../scripts/demo-data.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'

const database = useTestDatabase()
const api = useTestApi(database)

it('5 つのロールの人でログインでき、2 回目は何もしない', async () => {
  expect(await seedDemo(database.db)).toBe(true)
  expect(await seedDemo(database.db)).toBe(false)

  const roles: Record<string, string[]> = {}
  for (const account of [
    'jimu@example.com',
    'coach@example.com',
    'parent@example.com',
    'sakura01',
    'member@example.com',
  ]) {
    const { cookie } = await api.login(account, DEMO_PASSWORD)
    roles[account] = (await api.request('GET', '/api/me', { cookie })).body.roles.toSorted()
  }
  expect(roles).toEqual({
    'jimu@example.com': ['CLUB_MEMBER', 'OFFICE'],
    'coach@example.com': ['CLUB_MEMBER', 'COACH', 'GUARDIAN'],
    'parent@example.com': ['CLUB_MEMBER', 'GUARDIAN'],
    sakura01: ['CLUB_MEMBER', 'STUDENT'],
    'member@example.com': ['CLUB_MEMBER'],
  })
})

it.each([
  ['postgresql://u:p@localhost:5435/sports_club', true],
  ['postgresql://u:p@db.example.com:5435/sports_club', false],
  ['postgresql://u:p@localhost:5432/sports_club', false],
  ['postgresql://u:p@localhost:5435/other', false],
])('%s が開発用の DB か：%s', (url, expected) => {
  expect(isDevelopmentDatabase(url)).toBe(expected)
})
