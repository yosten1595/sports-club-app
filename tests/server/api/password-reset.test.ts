import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rateLimits, sessions, users, verifications } from '../../../server/db/schema/index.ts'
import { sendPasswordReset } from '../../../server/utils/auth/password-reset.ts'
import { hashToken } from '../../../server/utils/invitation-link.ts'
import { APP_ORIGIN, useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createMember, PASSWORD } from '../../support/factories.ts'
import { mailbox } from '../../support/mail.ts'

vi.mock('nodemailer', () => import('../../support/mail.ts'))

// パスワードの再設定（ACC-04。account.md 5.5・5.6）
const database = useTestDatabase()
const api = useTestApi(database)

const MINUTE = 60 * 1000
const START = new Date('2027-01-10T03:00:00Z')
const NEW_PASSWORD = 'new-password1'
const unusable = {
  status: 404,
  body: {
    error: {
      code: 'NOT_FOUND',
      message: 'このリンクは使えません。もう一度メールを送ってください',
    },
  },
}

beforeEach(async () => {
  await database.db.delete(rateLimits)
  mailbox.sent.length = 0
  mailbox.failure = undefined
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const newMember = async () => {
  const user = await createMember(database.db)
  return { id: user.id, email: user.email! }
}
const request = (email: unknown, ip?: string) =>
  api.request('POST', '/api/auth/password-reset/request', { body: { email }, ip })
const verify = (token: unknown, ip?: string) =>
  api.request('POST', '/api/auth/password-reset/verify', { body: { token }, ip })
const reset = (token: string, password = NEW_PASSWORD) =>
  api.request('POST', '/api/auth/password-reset', { body: { token, password } })
const linksOf = (userId: number) =>
  database.db
    .select()
    .from(verifications)
    .where(eq(verifications.value, String(userId)))

/** メールを送り、届いたリンクの値を返す */
async function newLink(email: string) {
  await sendPasswordReset(email)
  return mailbox.token(email)!
}
const loginStatus = async (email: string, password: string) =>
  (await api.login(email, password)).status
const statusOfMe = async (cookie: string) =>
  (await api.request('GET', '/api/me', { cookie })).status

describe('再設定のメールを頼む', () => {
  it('メールが届き、そのリンクでパスワードを決め直せる', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: START })
    const { id, email } = await newMember()
    // 大文字や前後の空白が混ざっても、同じアドレスとして扱う
    expect(await request(` ${email.toUpperCase()} `)).toMatchObject({ status: 204, body: null })
    await vi.waitFor(() => expect(mailbox.sent).toHaveLength(1))

    const mail = mailbox.last(email)!
    const token = mailbox.token(email)!
    expect(mail.subject).toBe('[クラブ連絡アプリ] パスワードの再設定')
    for (const text of [mail.text, mail.html]) {
      expect(text).toContain(`${APP_ORIGIN}/password/reset/${token}`)
      // 1 時間後を、日本時間で書く
      expect(text).toContain('1月10日 13:00 まで、1 回だけ使えます')
    }
    // DB には、リンクの値のハッシュだけを持つ
    const links = await linksOf(id)
    expect(links.map(({ identifier }) => identifier)).toEqual([hashToken(token)])
    expect(JSON.stringify(links)).not.toContain(token)

    expect(await verify(token)).toMatchObject({ status: 200, body: { email } })
    expect(Object.keys((await verify(token)).body)).toEqual(['email'])
    expect(await reset(token)).toMatchObject({ status: 204, body: null, cookie: '' })
    expect(await loginStatus(email, NEW_PASSWORD)).toBe(204)
    expect(await loginStatus(email, PASSWORD)).toBe(401)
  })

  it('登録のない・やめた人のアドレスでも応答が同じで、メールもリンクも作らない', async () => {
    const member = await newMember()
    const left = await newMember()
    await database.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, left.id))

    const answers = []
    for (const email of [member.email, left.email, 'nobody@example.com']) {
      const { status, headers, body } = await request(email)
      answers.push({ status, headers: Object.fromEntries(headers), body })
    }
    expect(answers[1]).toEqual(answers[0])
    expect(answers[2]).toEqual(answers[0])

    await vi.waitFor(() => expect(mailbox.last(member.email)).toBeTruthy())
    await sendPasswordReset(left.email)
    await sendPasswordReset('nobody@example.com')
    expect(mailbox.sent.map(({ to }) => to)).toEqual([member.email])
    expect(await linksOf(left.id)).toEqual([])
  })

  it('利用者を調べてメールを送るのを待たずに、応答を返す（時間の差で登録の有無が分からない）', async () => {
    const { email } = await newMember()
    await database.db.transaction(async (tx) => {
      // 調べる処理が進めないようにしても、応答は返る
      await tx.execute(sql`LOCK TABLE users IN ACCESS EXCLUSIVE MODE`)
      // 待つ作りになっていたら、ロックと待ち合って止まるので、時間を区切って失敗にする
      const late = new Promise((resolve) => setTimeout(resolve, 2000, '応答が返らない'))
      expect(await Promise.race([request(email), late])).toMatchObject({ status: 204 })
      expect(mailbox.sent).toEqual([])
    })
    await vi.waitFor(() => expect(mailbox.last(email)).toBeTruthy())
  })

  it('途中で失敗しても応答は同じで、ログにメールアドレスを残さない', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { email } = await newMember()
    await database.db.execute(sql`ALTER TABLE verifications RENAME TO verifications_broken`)
    try {
      expect((await request(email)).status).toBe(204)
      await vi.waitFor(() => expect(logged).toHaveBeenCalled())
    } finally {
      await database.db.execute(sql`ALTER TABLE verifications_broken RENAME TO verifications`)
    }
    mailbox.failure = Object.assign(new Error(`${email} に送れません`), { code: 'ECONNREFUSED' })
    expect((await request(email)).status).toBe(204)
    await vi.waitFor(() => expect(logged).toHaveBeenCalledTimes(2))
    const text = logged.mock.calls.flat().join('\n')
    expect(text).toContain('[再設定]')
    expect(text).toContain('ECONNREFUSED')
    expect(text).not.toContain(email)
  })

  it.each(['', 'sakura01', 'a@b', undefined])('形の違うアドレス（%s）は 400', async (email) => {
    expect(await request(email)).toMatchObject({
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', details: [{ field: 'email' }] } },
    })
  })
})

describe('頼む回数の制限（同じアドレスに 1 時間に 3 回）', () => {
  it('登録の有無に関係なく、4 回目は別の IP からでも 429。1 時間たつと頼める', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: START })
    const { email } = await newMember()
    for (const address of [email, 'nobody@example.com']) {
      vi.setSystemTime(START)
      for (let i = 0; i < 3; i++) expect((await request(address)).status).toBe(204)
      const blocked = await request(address.toUpperCase(), '198.51.100.20')
      expect(blocked).toMatchObject({
        status: 429,
        body: {
          error: {
            code: 'TOO_MANY_REQUESTS',
            message: '回数が多すぎます。60 分ほど待ってからお試しください',
          },
        },
      })
      expect(blocked.headers.get('retry-after')).toBe('3600')
      vi.setSystemTime(START.getTime() + 60 * MINUTE)
      expect((await request(address)).status).toBe(204)
    }
    // ほかのアドレスには影響しない
    expect((await request((await newMember()).email)).status).toBe(204)
    await vi.waitFor(() => expect(mailbox.sent).toHaveLength(5))
  })
})

describe('新しいパスワードにする', () => {
  it('すべての端末のログインが切れる。ほかの人のログインとリンクは、そのまま', async () => {
    const { email } = await newMember()
    const other = await newMember()
    const phone = (await api.login(email, PASSWORD)).cookie
    const pc = (await api.login(email, PASSWORD)).cookie
    const others = (await api.login(other.email, PASSWORD)).cookie
    const othersLink = await newLink(other.email)
    expect([await statusOfMe(phone), await statusOfMe(pc)]).toEqual([200, 200])

    expect((await reset(await newLink(email))).status).toBe(204)
    expect([await statusOfMe(phone), await statusOfMe(pc)]).toEqual([401, 401])
    expect(await statusOfMe(others)).toBe(200)
    expect((await verify(othersLink)).status).toBe(200)
    expect(await loginStatus(other.email, PASSWORD)).toBe(204)
  })

  it('もう一度頼んでも前のリンクは使え、1 つを使うと、残りもすべて使えなくなる', async () => {
    const { id, email } = await newMember()
    const [first, second] = [await newLink(email), await newLink(email)]
    expect((await verify(second)).status).toBe(200)
    expect((await reset(first)).status).toBe(204)
    for (const token of [first, second]) {
      expect(await verify(token)).toMatchObject(unusable)
      expect(await reset(token, 'another-password1')).toMatchObject(unusable)
    }
    expect(await linksOf(id)).toEqual([])
    expect(await loginStatus(email, NEW_PASSWORD)).toBe(204)
  })

  it.each([
    ['同じリンク', false],
    ['別のリンク', true],
  ])('%sを同時に 2 つ使っても、変えられるのは 1 回だけ', async (_, isAnother) => {
    const { id, email } = await newMember()
    const first = await newLink(email)
    const second = isAnother ? await newLink(email) : first
    let resetting: ReturnType<typeof reset>[] = []
    // 利用者の行をロックしておき、2 つの処理が必ず重なるようにする
    await database.db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, id)).for('update')
      resetting = [reset(first, 'password-a1'), reset(second, 'password-b1')]
      await vi.waitFor(async () => {
        const { rows } = await database.db.execute(
          sql`SELECT FROM pg_stat_activity
              WHERE datname = current_database() AND usename = 'app_auth' AND wait_event_type = 'Lock'`,
        )
        expect(rows).toHaveLength(2)
      }, 4000)
    })
    const results = (await Promise.all(resetting)).map(({ status }) => status)
    expect(results.toSorted()).toEqual([204, 404])
    // 成功と答えたほうのパスワードになっている
    expect(await loginStatus(email, 'password-a1')).toBe(results[0] === 204 ? 204 : 401)
    expect(await loginStatus(email, 'password-b1')).toBe(results[1] === 204 ? 204 : 401)
  })

  it('途中で失敗したら何も変わらず、リンクをもう一度使える', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { email } = await newMember()
    const token = await newLink(email)
    await database.db.execute(sql`ALTER TABLE sessions RENAME TO sessions_broken`)
    try {
      expect((await reset(token)).status).toBe(500)
    } finally {
      await database.db.execute(sql`ALTER TABLE sessions_broken RENAME TO sessions`)
    }
    expect(await loginStatus(email, PASSWORD)).toBe(204)
    expect((await reset(token)).status).toBe(204)
  })

  it('決まりに合わないパスワードは 400 で、リンクは使えるまま', async () => {
    const { email } = await newMember()
    const token = await newLink(email)
    expect(await reset(token, 'password')).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          details: [
            {
              field: 'password',
              message: 'パスワードは 8 文字以上で、英字と数字を入れてください',
            },
          ],
        },
      },
    })
    expect((await verify(token)).status).toBe(200)
  })
})

describe('使えないリンク', () => {
  it('1 時間の 1 秒前は使え、ちょうどで使えなくなる。切れたものは、次に頼んだときに消える', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: START })
    const { id, email } = await newMember()
    const token = await newLink(email)
    vi.setSystemTime(START.getTime() + 60 * MINUTE - 1000)
    expect((await verify(token)).status).toBe(200)
    vi.setSystemTime(START.getTime() + 60 * MINUTE)
    expect(await verify(token)).toMatchObject(unusable)
    expect(await reset(token)).toMatchObject(unusable)

    const fresh = await newLink(email)
    const links = await linksOf(id)
    expect(links.map(({ identifier }) => identifier)).toEqual([hashToken(fresh)])
  })

  it('でたらめな値・DB にあるハッシュ・頼んだあとにやめた人のリンクも、同じ 404', async () => {
    const { id, email } = await newMember()
    const token = await newLink(email)
    await database.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, id))
    for (const value of [token, hashToken(token), 'unknown', '']) {
      expect(await verify(value)).toMatchObject(unusable)
      expect(await reset(value)).toMatchObject(unusable)
    }
    expect(await database.db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([])
  })

  it('同じ IP で 10 回まで。確かめるのも決め直すのも同じ数に入り、使えるリンクは数えない', async () => {
    const { email } = await newMember()
    const token = await newLink(email)
    for (let i = 0; i < 11; i++) expect((await verify(token)).status).toBe(200)
    for (let i = 0; i < 9; i++) expect((await verify('unknown')).status).toBe(404)
    expect((await reset('unknown')).status).toBe(404)
    expect((await reset(token)).status).toBe(429)
    expect((await verify(token)).status).toBe(429)
    expect((await verify(token, '198.51.100.20')).status).toBe(200)
  })
})
