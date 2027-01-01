import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rateLimits } from '../../../server/db/schema/index.ts'
import { countLogin } from '../../../server/utils/auth/rate-limit.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createMember, PASSWORD } from '../../support/factories.ts'

// 回数と時間は account.md 5.6 の表
const database = useTestDatabase()
const api = useTestApi(database)

const SECOND = 1000
const START = new Date('2027-01-10T09:00:00Z')
const GYM = '192.0.2.10'
const HOME = '198.51.100.20'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: START })
  await database.db.delete(rateLimits)
})
afterEach(() => vi.useRealTimers())

const pass = (seconds: number) => vi.setSystemTime(Date.now() + seconds * SECOND)
const newMember = async () => (await createMember(database.db)).email!

/** 続けて何回か送り、ステータスを並べて返す */
async function statuses(times: number, account: string, password: string, ip = GYM) {
  const results: number[] = []
  for (let i = 0; i < times; i++) results.push((await api.login(account, password, { ip })).status)
  return results
}
const five401 = [401, 401, 401, 401, 401]

describe('同じ IP・同じアカウント（1 分に 5 回）', () => {
  it('5 回失敗すると、6 回目は正しいパスワードでも 429。1 分たつとログインできる', async () => {
    const email = await newMember()
    expect(await statuses(5, email, 'wrong')).toEqual(five401)

    pass(10)
    const blocked = await api.login(email, PASSWORD, { ip: GYM })
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('retry-after')).toBe('50')
    expect(blocked.body.error).toEqual({
      code: 'TOO_MANY_REQUESTS',
      message: '回数が多すぎます。1 分ほど待ってからお試しください',
    })

    pass(49)
    expect(await statuses(1, email, PASSWORD)).toEqual([429])
    pass(1)
    expect(await statuses(1, email, PASSWORD)).toEqual([204])
  })

  it('1 分たつと、数え直しになる', async () => {
    const email = await newMember()
    await statuses(5, email, 'wrong')
    pass(60)
    expect(await statuses(6, email, 'wrong')).toEqual([...five401, 429])
  })

  it('大文字・小文字や前後の空白を変えても、同じアカウントと数える', async () => {
    const email = await newMember()
    expect(await statuses(5, email, 'wrong')).toEqual(five401)
    expect(await statuses(1, ` ${email.toUpperCase()} `, 'wrong')).toEqual([429])
  })

  it('登録のないアカウントでも、同じように 429 になる', async () => {
    expect(await statuses(6, 'nobody@example.com', 'wrong')).toEqual([...five401, 429])
  })

  it('同じ IP の別のアカウントは、ログインできる（体育館の Wi-Fi）', async () => {
    await statuses(6, await newMember(), 'wrong')
    expect(await statuses(1, await newMember(), PASSWORD)).toEqual([204])
  })

  it('別の IP からは、同じアカウントでもログインできる（本人を締め出さない）', async () => {
    const email = await newMember()
    await statuses(6, email, 'wrong', GYM)
    expect(await statuses(1, email, PASSWORD, HOME)).toEqual([204])
  })

  it('成功すると 0 に戻る', async () => {
    const email = await newMember()
    await statuses(4, email, 'wrong')
    expect(await statuses(1, email, PASSWORD)).toEqual([204])
    expect(await statuses(6, email, 'wrong')).toEqual([...five401, 429])
  })

  it('入力の間違い（400）は数えない', async () => {
    const email = await newMember()
    expect(await statuses(6, email, '')).toEqual(Array(6).fill(400))
    expect(await statuses(1, email, PASSWORD)).toEqual([204])
  })

  it('同時に 20 回送っても、パスワードを確かめるのは 5 回まで', async () => {
    const email = await newMember()
    const results = await Promise.all(
      Array.from({ length: 20 }, () => api.login(email, 'wrong', { ip: GYM })),
    )
    expect(results.filter(({ status }) => status === 401)).toHaveLength(5)
    expect(results.filter(({ status }) => status === 429)).toHaveLength(15)
  })
})

describe('同じ IP（10 分に 100 回）', () => {
  it('100 回失敗すると、101 回目は別のアカウントでも 429。10 分たつとログインできる', async () => {
    const email = await newMember()
    // パスワードの計算に時間がかかるので、99 回分は、数える処理だけを呼ぶ
    await Promise.all(Array.from({ length: 99 }, (_, i) => countLogin(GYM, `user${i}`)))
    // 成功した分は数えないので、あと 1 回失敗できる
    expect(await statuses(3, email, PASSWORD)).toEqual([204, 204, 204])
    expect(await statuses(1, 'last@example.com', 'wrong')).toEqual([401])

    const blocked = await api.login(email, PASSWORD, { ip: GYM })
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('retry-after')).toBe('600')
    expect(blocked.body.error.message).toContain('10 分ほど')
    expect(await statuses(1, email, PASSWORD, HOME)).toEqual([204])

    pass(10 * 60)
    expect(await statuses(1, email, PASSWORD)).toEqual([204])
  })
})

it('IP アドレスとメールアドレスを、そのまま DB に残さない', async () => {
  await statuses(1, 'trace@example.com', 'wrong')
  const rows = await database.db.select().from(rateLimits)
  expect(rows).toHaveLength(2)
  for (const { keyHash } of rows) expect(keyHash).toMatch(/^[0-9a-f]{64}$/)
})
