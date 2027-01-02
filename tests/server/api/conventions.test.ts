import { DrizzleQueryError } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { PUBLIC_APIS } from '../../../server/middleware/api.ts'
import { describeError, toErrorResponse } from '../../../server/utils/api-error.ts'
import { apiRoutes, APP_ORIGIN, useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createMember, PASSWORD } from '../../support/factories.ts'

// すべての API に共通の決まり（docs/06_api_conventions.md）
const database = useTestDatabase()
const api = useTestApi(database)

const bodyOf = (code: string) => ({ error: { code, message: expect.any(String) } })

describe('ログインの確かめ', () => {
  // 増やすときは、ログインの前に使うものか（API の共通の決まり 2 章）を確かめる
  it('ログインしなくても使える API は、決めたものだけ', () => {
    expect([...PUBLIC_APIS].sort()).toEqual([
      'GET /api/auth/club',
      'POST /api/auth/invitations/accept',
      'POST /api/auth/invitations/verify',
      'POST /api/auth/login',
      'POST /api/auth/logout',
      'POST /api/auth/password-reset',
      'POST /api/auth/password-reset/request',
      'POST /api/auth/password-reset/verify',
    ])
  })

  const closed = apiRoutes
    .map(({ method = 'GET', url }) => ({
      method,
      path: url.replace('**', 'unknown').replace(/:\w+/g, '1'),
    }))
    .filter(({ method, path }) => !PUBLIC_APIS.has(`${method} ${path}`))

  it.each(closed)('$method $path は、ログインしていないと 401', async ({ method, path }) => {
    const response = await api.request(method, path)
    expect(response).toMatchObject({ status: 401, body: bodyOf('UNAUTHORIZED') })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('データを変える API の、送り元の確かめ', () => {
  it.each([
    ['ほかのサイト', 'https://evil.example.com'],
    ['似た名前のサイト', `${APP_ORIGIN}.evil.example.com`],
    ['HTTPS でない同じ名前', 'http://club.example.com'],
    ['送り元がない', ''],
  ])('%sからは 403 で、ログアウトもされない', async (_, origin) => {
    const user = await createMember(database.db)
    const { cookie } = await api.login(user.email!, PASSWORD)
    const headers = { origin }
    const response = await api.request('POST', '/api/auth/logout', { cookie, headers })
    expect(response).toMatchObject({ status: 403, body: bodyOf('FORBIDDEN') })
    // 読むだけの API は、送り元を見ない（画面を開くときは Origin が付かない）
    expect((await api.request('GET', '/api/me', { cookie, headers })).status).toBe(200)
  })
})

describe('エラーの形', () => {
  it('ない URL・ないメソッドは 404', async () => {
    const user = await createMember(database.db)
    const { cookie } = await api.login(user.email!, PASSWORD)
    for (const [method, path] of [
      ['GET', '/api/unknown'],
      ['DELETE', '/api/me'],
    ] as const) {
      const response = await api.request(method, path, { cookie })
      expect(response).toMatchObject({ status: 404, body: bodyOf('NOT_FOUND') })
    }
  })

  it('壊れた JSON は 400', async () => {
    const response = await api.request('POST', '/api/auth/login', { body: '{"account":' })
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } })
  })

  it('思わぬエラーは、中身を見せずに 500', () => {
    const error = Object.assign(new Error('SELECT secret'), { statusCode: 404, unhandled: true })
    const { status, body } = toErrorResponse(error as never)
    expect({ status, body }).toEqual({ status: 500, body: bodyOf('INTERNAL_ERROR') })
    expect(JSON.stringify(body)).not.toContain('secret')
  })

  it('ログに残す説明に、SQL に渡した値を入れない', () => {
    const cause = Object.assign(new Error('duplicate key'), { code: '23505' })
    const error = new DrizzleQueryError('select $1', ['secret@example.com'], cause)
    const text = describeError(new Error('外側', { cause: error }))
    expect(text).toContain('select $1')
    expect(text).toContain('23505')
    expect(text).not.toContain('secret@example.com')
  })
})
