import { createError, type H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { invitations } from '../../server/db/schema/index.ts'
import handleError from '../../server/error-handler.ts'
import { safePathOf } from '../../server/utils/api-path.ts'
import { hashToken } from '../../server/utils/invitation-link.ts'
import { logRequest } from '../../server/utils/request-log.ts'
import { useTestApi } from '../support/api.ts'
import { useTestDatabase } from '../support/database.ts'
import { createMember, PASSWORD } from '../support/factories.ts'
import { mailbox } from '../support/mail.ts'

vi.mock('nodemailer', () => import('../support/mail.ts'))

const database = useTestDatabase()
const api = useTestApi(database, logRequest)

afterEach(() => vi.restoreAllMocks())

it('リクエストごとに 1 行の JSON を残し、秘密の値・メールアドレス・名前は入れない', async () => {
  const user = await createMember(database.db)
  const token = 'secret-token'
  await database.db.insert(invitations).values({
    email: 'secret@example.com',
    role: 'CLUB_MEMBER',
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + 60_000),
  })
  const lines: string[] = []
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void lines.push(args.join(' ')))
  }

  const { cookie } = await api.login(user.email!, PASSWORD)
  await api.request('GET', '/api/me?q=secret', { cookie })
  await api.request('GET', '/api/unknown')
  await api.request('POST', '/api/auth/invitations/verify', { body: { token } })
  const accepted = await api.request('POST', '/api/auth/invitations/accept', {
    body: {
      token,
      familyName: '秘密',
      givenName: '秘密',
      familyNameKana: 'ひみつ',
      givenNameKana: 'ひみつ',
      password: 'secret-password1',
    },
  })
  expect(accepted.status).toBe(200)

  const line = (method: string, path: string, status: number, userId: number | null = null) => ({
    time: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
    method,
    path,
    status,
    ms: expect.any(Number),
    userId,
  })
  expect(lines.map((text) => JSON.parse(text))).toEqual([
    line('POST', '/api/auth/login', 204),
    line('GET', '/api/me', 200, user.id),
    line('GET', '/api/unknown', 401),
    line('POST', '/api/auth/invitations/verify', 200),
    line('POST', '/api/auth/invitations/accept', 200),
  ])
  const allLines = [...lines]

  // 再設定。使えないリンクでも、値は残さない
  lines.length = 0
  await api.request('POST', '/api/auth/password-reset/request', { body: { email: user.email } })
  await vi.waitFor(() => expect(mailbox.last(user.email!)).toBeTruthy())
  const resetToken = mailbox.token(user.email!)!
  const body = { token: resetToken, password: 'secret-password2' }
  await api.request('POST', '/api/auth/password-reset/verify', { body })
  await api.request('POST', '/api/auth/password-reset', { body })
  await api.request('POST', '/api/auth/password-reset', { body })
  expect(lines.map((text) => JSON.parse(text))).toEqual([
    line('POST', '/api/auth/password-reset/request', 204),
    line('POST', '/api/auth/password-reset/verify', 200),
    line('POST', '/api/auth/password-reset', 204),
    line('POST', '/api/auth/password-reset', 404),
  ])
  allLines.push(...lines)

  const text = allLines.join('\n')
  expect(text).not.toMatch(/secret|秘密|ひみつ/)
  for (const value of [user.email!, PASSWORD, resetToken, cookie.split('=')[1]!]) {
    expect(text).not.toContain(value)
  }
})

const eventOf = (path: string) => ({ path, method: 'GET' }) as H3Event

it.each([
  ['/invite/abc-DEF_1', '/invite/***'],
  ['/invite/abc/_payload.json?x=abc', '/invite/***'],
  ['//Invite//abc', '//Invite//***'],
  ['/password/reset/abc', '/password/reset/***'],
  ['/password/forgot', '/password/forgot'],
  ['/login?redirect=/invite/abc', '/login'],
  ['/admin/users/12', '/admin/users/12'],
])('ログの URL：%s は %s', (path, expected) => {
  expect(safePathOf(eventOf(path))).toBe(expected)
})

describe('画面を描くときの思わぬエラー', () => {
  it('リンクの値を伏せて書き、Nuxt にはもう書かせない。中身は画面に出さない', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = createError(new Error('内部の事情'))
    error.unhandled = true
    await handleError(error, eventOf('/invite/secret-token'))
    expect(log).toHaveBeenCalledOnce()
    expect(log.mock.calls[0]![0]).toContain('GET /invite/***')
    expect(log.mock.calls[0]![0]).toContain('内部の事情')
    expect(log.mock.calls[0]![0]).not.toContain('secret-token')
    expect(error).toMatchObject({ unhandled: false, fatal: false, message: 'Server Error' })
  })

  it('分かって投げたエラー（404 など）は、そのまま Nuxt に任せる', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = createError({ statusCode: 404, message: '見つかりませんでした' })
    await handleError(error, eventOf('/unknown'))
    expect(log).not.toHaveBeenCalled()
    expect(error.message).toBe('見つかりませんでした')
  })
})
