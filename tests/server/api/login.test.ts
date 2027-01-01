import { inspect } from 'node:util'
import { and, eq, sql } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { memberships, sessions, users } from '../../../server/db/schema/index.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createMember, PASSWORD } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)

const DAY = 24 * 60 * 60 * 1000
const leave = {
  クラブ会員の所属が消えた: (userId: number) =>
    database.db
      .delete(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, 'CLUB_MEMBER'))),
  やめた日時が入った: (userId: number) =>
    database.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, userId)),
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** ログインして、次のリクエストに付ける Cookie を返す */
async function cookieOf(account: string, ip?: string) {
  const { status, cookie } = await api.login(account, PASSWORD, { ip })
  expect(status).toBe(204)
  return cookie
}
const statusOfMe = async (cookie: string) =>
  (await api.request('GET', '/api/me', { cookie })).status

describe('ログイン', () => {
  it.each([
    ['メールアドレス', { email: 'mail1@example.com' }, 'mail1@example.com'],
    ['大文字の混ざったメールアドレス', { email: 'mail2@example.com' }, ' Mail2@Example.com '],
    ['メールアドレスのない子のログイン ID', { email: null, loginId: 'sakura01' }, 'sakura01'],
    ['大文字の混ざったログイン ID', { email: null, loginId: 'yamato01' }, 'Yamato01'],
  ])('%sでログインすると、自分の情報が見られる', async (_, values, account) => {
    const user = await createMember(database.db, values)
    const response = await api.login(account, PASSWORD)
    expect(response).toMatchObject({ status: 204, body: null })

    const me = await api.request('GET', '/api/me', { cookie: response.cookie })
    expect(me).toMatchObject({ status: 200, body: { id: user.id, name: '山田 太郎' } })
  })

  it('Cookie は、JavaScript から読めず、HTTPS だけで送られ、30 日残る', async () => {
    await createMember(database.db, { email: 'cookie@example.com' })
    const { headers } = await api.login('cookie@example.com', PASSWORD)
    const cookies = headers.getSetCookie()
    expect(cookies).toHaveLength(1)
    const attributes = cookies[0]!.split('; ').slice(1)
    expect(attributes).toEqual(
      expect.arrayContaining(['HttpOnly', 'Secure', 'SameSite=Lax', `Max-Age=${30 * 86400}`]),
    )
  })

  it('アカウントがない・パスワード違い・やめた人で、応答がまったく同じ', async () => {
    await createMember(database.db, { email: 'wrong@example.com' })
    await createMember(database.db, { email: null, loginId: 'wrong01' })
    const left1 = await createMember(database.db, { email: 'left1@example.com' })
    const left2 = await createMember(database.db, { email: null, loginId: 'left02' })
    await leave.クラブ会員の所属が消えた(left1.id)
    await leave.やめた日時が入った(left2.id)

    const attempts: [account: string, password: string][] = [
      ['nobody@example.com', PASSWORD],
      ['nobody01', PASSWORD],
      ['形が@おかしい', PASSWORD],
      ['ログイン', PASSWORD],
      ['wrong@example.com', `${PASSWORD}x`],
      ['wrong01', `${PASSWORD}x`],
      ['left1@example.com', PASSWORD],
      ['left02', PASSWORD],
    ]
    for (const [account, password] of attempts) {
      const { status, headers, body } = await api.login(account, password)
      expect({ account, status, headers: Object.fromEntries(headers), body }).toEqual({
        account,
        status: 401,
        headers: { 'cache-control': 'no-store', 'content-type': 'application/json' },
        body: {
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'メールアドレス（ログイン ID）またはパスワードが違います',
          },
        },
      })
    }
    for (const { id } of [left1, left2]) {
      const rows = await database.db.select().from(sessions).where(eq(sessions.userId, id))
      expect(rows).toEqual([])
    }
  })

  it('入力の間違いは、項目ごとの理由を付けて 400 にする', async () => {
    const empty = await api.login('  ', '')
    expect(empty).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } })
    expect(empty.body.error.details).toEqual([
      { field: 'account', message: 'メールアドレスかログイン ID を入力してください' },
      { field: 'password', message: 'パスワードを入力してください' },
    ])
    expect((await api.login('a', 'x'.repeat(128))).status).toBe(401)
    expect((await api.login('a', 'x'.repeat(129))).status).toBe(400)
  })

  it('とても長い端末の名前（User-Agent）でもログインできる', async () => {
    await createMember(database.db, { email: 'agent@example.com' })
    const headers = { 'user-agent': 'x'.repeat(1000) }
    expect((await api.login('agent@example.com', PASSWORD, { headers })).status).toBe(204)
  })

  it('メールアドレスとパスワードが、ログに出ない', async () => {
    const logs: unknown[] = []
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => void logs.push(...args))
    }
    vi.spyOn(process.stdout, 'write').mockImplementation((text) => !!logs.push(text))
    await createMember(database.db, { email: 'secret@example.com' })
    await api.login('secret@example.com', 'secret-password1')
    await api.login('secret-nobody@example.com', 'secret-password1')
    await api.login('secret@example.com', PASSWORD)
    vi.restoreAllMocks()
    expect(logs.map(String).join('\n')).not.toMatch(/secret|correct-password/)
  })
})

describe('セッション', () => {
  it('DB が失敗したら、中身を見せずに 500 にし、セッションの値をログに残さない', async () => {
    await createMember(database.db, { email: 'broken@example.com' })
    const cookie = await cookieOf('broken@example.com')
    const token = decodeURIComponent(cookie.split('=')[1]!).split('.')[0]!
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    await database.db.execute(sql`ALTER TABLE sessions RENAME TO sessions_broken`)
    try {
      const response = await api.request('GET', '/api/me', { cookie })
      expect(response).toMatchObject({ status: 500, body: { error: { code: 'INTERNAL_ERROR' } } })
    } finally {
      await database.db.execute(sql`ALTER TABLE sessions_broken RENAME TO sessions`)
    }
    const text = logged.mock.calls.map((args) => inspect(args, { depth: 10 })).join('\n')
    expect(text).toContain('sessions')
    expect(text).not.toContain(token)
  })

  it('ログアウトすると、前の Cookie はすぐに使えない。ほかの端末は続く', async () => {
    await createMember(database.db, { email: 'logout@example.com' })
    const phone = await cookieOf('logout@example.com')
    const pc = await cookieOf('logout@example.com')

    const response = await api.request('POST', '/api/auth/logout', { cookie: phone })
    expect(response.status).toBe(204)
    expect(response.headers.getSetCookie().join()).toContain('Max-Age=0')
    expect(await statusOfMe(phone)).toBe(401)
    expect(await statusOfMe(pc)).toBe(200)
  })

  it('ログインしていなくても、ログアウトは成功にする', async () => {
    expect((await api.request('POST', '/api/auth/logout')).status).toBe(204)
  })

  it.each(Object.keys(leave) as (keyof typeof leave)[])(
    '%s人は、ログインしたままでも、すぐに使えない',
    async (reason) => {
      const email = `${crypto.randomUUID()}@example.com`
      const user = await createMember(database.db, { email })
      const cookie = await cookieOf(email)
      expect(await statusOfMe(cookie)).toBe(200)
      await leave[reason](user.id)
      expect(await statusOfMe(cookie)).toBe(401)
      // DB を読まない API でも、404 ではなく 401（共通の処理で止める）
      expect((await api.request('GET', '/api/unknown', { cookie })).status).toBe(401)
    },
  )

  it('書き換えた Cookie は使えない', async () => {
    await createMember(database.db, { email: 'tamper@example.com' })
    const cookie = await cookieOf('tamper@example.com')
    const [name, value] = cookie.split('=') as [string, string]
    const token = decodeURIComponent(value).split('.')[0]
    expect(await statusOfMe(`${name}=${token}`)).toBe(401)
    expect(await statusOfMe(`${name}=${token}.${'A'.repeat(43)}%3D`)).toBe(401)
  })

  it('30 日使わないと切れる', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T00:00:00Z') })
    await createMember(database.db, { email: 'expire@example.com' })
    const cookie = await cookieOf('expire@example.com')
    vi.setSystemTime(Date.now() + 30 * DAY + 1000)
    expect(await statusOfMe(cookie)).toBe(401)
  })

  it('使っていれば、1 日に 1 回、そこから 30 日に延びる', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T00:00:00Z') })
    await createMember(database.db, { email: 'extend@example.com' })
    const cookie = await cookieOf('extend@example.com')
    const useAgain = () => api.request('GET', '/api/me', { cookie })

    vi.setSystemTime(Date.now() + DAY - 1000)
    expect((await useAgain()).headers.getSetCookie()).toEqual([])
    vi.setSystemTime(Date.now() + 19 * DAY)
    expect((await useAgain()).headers.getSetCookie().join()).toContain(`Max-Age=${30 * 86400}`)
    vi.setSystemTime(Date.now() + 29 * DAY)
    expect((await useAgain()).status).toBe(200)
  })
})
