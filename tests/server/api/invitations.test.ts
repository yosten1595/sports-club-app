import { inspect } from 'node:util'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { clubSettings, guardianStudents, invitations } from '../../../server/db/schema/index.ts'
import { hashToken } from '../../../server/utils/invitation-link.ts'
import { APP_ORIGIN, useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../../support/factories.ts'
import { mailbox } from '../../support/mail.ts'

vi.mock('nodemailer', () => import('../../support/mail.ts'))

const DAY = 24 * 60 * 60 * 1000
const database = useTestDatabase()
const api = useTestApi(database)

let cookie: string
let office: { id: number }
let soccer: { id: number }
let closed: { id: number }

beforeAll(async () => {
  await database.db.insert(clubSettings).values({ name: 'みどり台スポーツクラブ' })
  soccer = await createDepartment(database.db, { name: 'サッカー <A&B>' })
  closed = await createDepartment(database.db, { closedAt: new Date() })
  const user = await createMember(database.db, {}, [['OFFICE']])
  office = user
  cookie = (await api.login(user.email!, PASSWORD)).cookie
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  mailbox.failure = undefined
})

const newEmail = () => `${uniqueText()}@example.com`
const post = (path: string, body?: unknown) =>
  api.request('POST', `/api/invitations${path}`, { cookie, body })
const list = (query = '') => api.request('GET', `/api/invitations${query}`, { cookie })
const invite = (values: object = {}) =>
  post('', { email: newEmail(), departmentId: null, role: 'CLUB_MEMBER', ...values })
const rowOf = async (id: number) =>
  (await database.db.select().from(invitations).where(eq(invitations.id, id)))[0]!
const errorOf = (code: string) => ({ error: { code, message: expect.any(String) } })

describe('招待する', () => {
  it('招待を保存し、リンクの入ったメールを送る', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T15:30:00Z') })
    const email = newEmail()
    const { status, body } = await invite({
      email: ` ${email.toUpperCase()} `,
      departmentId: soccer.id,
      role: 'COACH',
    })
    expect(status).toBe(200)
    // 返す項目は決めたものだけ（リンクの値やハッシュを、うっかり足さない）
    expect(body).toEqual({
      id: expect.any(Number),
      email,
      role: 'COACH',
      departmentId: soccer.id,
      departmentName: 'サッカー <A&B>',
      guardianId: null,
      guardianName: null,
      invitedByName: '山田 太郎',
      registeredUserId: null,
      registeredUserName: null,
      acceptedAt: null,
      revokedAt: null,
      status: 'PENDING',
      mailFailed: false,
      sentAt: '2027-01-10T15:30:00.000Z',
      expiresAt: '2027-01-17T15:30:00.000Z',
      createdAt: expect.any(String),
    })

    const mail = mailbox.last(email)!
    const token = mailbox.token(email)!
    expect(mail.subject).toBe('[みどり台スポーツクラブ] クラブ連絡アプリへの招待')
    expect(mail.text).toContain(`${APP_ORIGIN}/invite/${token}`)
    expect(mail.text).toContain('サッカー <A&B>・指導者')
    // 期限は日本時間で書く
    expect(mail.text).toContain('1月18日 0:30')
    expect(mail.html).toContain(`href="${APP_ORIGIN}/invite/${token}"`)
    expect(mail.html).not.toContain('<A&B>')

    const row = await rowOf(body.id)
    expect(row).toMatchObject({ invitedBy: office.id, tokenHash: hashToken(token) })
    expect(JSON.stringify(row)).not.toContain(token)
    // 32 バイト
    expect(Buffer.from(token, 'base64url')).toHaveLength(32)
  })

  it('メールを送れなくても招待は残り、ログに宛先とリンクを出さない', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const email = newEmail()
    mailbox.failure = Object.assign(new Error(`550 <${email}> rejected`), { code: 'EENVELOPE' })
    const { status, body } = await invite({ email })
    expect(status).toBe(200)
    expect(body).toMatchObject({ status: 'PENDING', sentAt: null, mailFailed: true })
    expect(inspect(log.mock.calls)).toContain('EENVELOPE')
    expect(inspect(log.mock.calls)).not.toContain(email)

    mailbox.failure = undefined
    expect((await post(`/${body.id}/resend`)).body).toMatchObject({ mailFailed: false })
    expect(mailbox.token(email)).toBeDefined()
  })

  it.each([
    ['部門なしの指導者', { role: 'COACH' }, 'role'],
    ['部門の事務局', { role: 'OFFICE', departmentId: () => soccer.id }, 'role'],
    ['ないロール', { role: 'ADMIN' }, 'role'],
    ['ない部門', { role: 'COACH', departmentId: () => 999_999 }, 'departmentId'],
    ['形の違うアドレス', { email: 'yamada@' }, 'email'],
    ['255 文字のアドレス', { email: `a@${'b'.repeat(61)}.${'c.'.repeat(94)}com` }, 'email'],
    ['事務局に保護者', { role: 'OFFICE', guardianId: () => office.id }, 'guardianId'],
  ])('%sは 400', async (_, values, field) => {
    const resolved = Object.fromEntries(
      Object.entries(values).map(([key, v]) => [key, typeof v === 'function' ? v() : v]),
    )
    const { status, body } = await invite(resolved)
    expect(status).toBe(400)
    expect(body.error.details.map((d: { field: string }) => d.field)).toContain(field)
  })

  it('登録済み・やめた人・招待中（期限切れも）・閉鎖した部門は、それぞれの 409', async () => {
    const member = await createMember(database.db)
    const former = await createMember(database.db, { deletedAt: new Date() })
    const email = newEmail()
    const first = await invite({ email })
    const sent = mailbox.sent.length

    const refusals = async (values: object, code: string) =>
      expect(await invite(values)).toMatchObject({ status: 409, body: errorOf(code) })
    await refusals({ email: member.email!.toUpperCase() }, 'ALREADY_REGISTERED')
    await refusals({ email: former.email }, 'FORMER_MEMBER')
    await refusals({ email }, 'INVITATION_EXISTS')
    await refusals({ departmentId: closed.id, role: 'COACH' }, 'DEPARTMENT_CLOSED')
    await database.db
      .update(invitations)
      .set({ expiresAt: new Date(0) })
      .where(eq(invitations.id, first.body.id))
    await refusals({ email }, 'INVITATION_EXISTS')
    expect(mailbox.sent).toHaveLength(sent)

    // 取り消せば、作り直せる
    await post(`/${first.body.id}/revoke`)
    expect((await invite({ email })).status).toBe(200)
  })

  it('同時に 2 回送っても、招待もメールも 1 つだけ', async () => {
    const email = newEmail()
    const results = await Promise.all([invite({ email }), invite({ email })])
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409])
    expect(mailbox.sent.filter(({ to }) => to === email)).toHaveLength(1)
  })
})

describe('結び付ける保護者', () => {
  it('在籍中の大人なら、生徒・クラブ会員の招待で選べる', async () => {
    const coach = await createMember(database.db, {}, [['COACH', soccer.id]])
    const student = { departmentId: soccer.id, role: 'STUDENT', guardianId: coach.id }
    expect((await invite(student)).body).toMatchObject({
      guardianId: coach.id,
      guardianName: '山田 太郎',
    })
    expect((await invite({ guardianId: coach.id })).status).toBe(200)
  })

  it('子ども・やめた人・いない人は選べない', async () => {
    const student = await createMember(database.db, {}, [['STUDENT', soccer.id]])
    const child = await createMember(database.db)
    await database.db
      .insert(guardianStudents)
      .values({ guardianId: office.id, studentId: child.id })
    const former = await createMember(database.db, { deletedAt: new Date() })
    for (const guardianId of [student.id, child.id, former.id, 999_999]) {
      expect(await invite({ guardianId })).toMatchObject({
        status: 400,
        body: { error: { details: [{ field: 'guardianId' }] } },
      })
    }
  })
})

describe('再送・取り消し', () => {
  it('期限切れでも再送でき、リンクが新しくなって期限が 7 日に戻る', async () => {
    const email = newEmail()
    const { body } = await invite({ email })
    const old = mailbox.token(email)!
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 8 * DAY })

    const resent = await post(`/${body.id}/resend`)
    expect(resent).toMatchObject({ status: 200, body: { id: body.id, status: 'PENDING' } })
    expect(Date.parse(resent.body.expiresAt)).toBe(Date.now() + 7 * DAY)
    const fresh = mailbox.token(email)!
    expect(fresh).not.toBe(old)
    expect((await rowOf(body.id)).tokenHash).toBe(hashToken(fresh))
  })

  it('登録済み・取り消した招待は、再送も取り消しも 409 で、何も変わらない', async () => {
    const accepted = (await invite()).body.id
    await database.db
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(eq(invitations.id, accepted))
    const revoked = (await invite()).body.id
    expect((await post(`/${revoked}/revoke`)).status).toBe(204)

    for (const id of [accepted, revoked]) {
      const before = await rowOf(id)
      for (const action of ['resend', 'revoke']) {
        expect(await post(`/${id}/${action}`)).toMatchObject({
          status: 409,
          body: errorOf('INVITATION_CLOSED'),
        })
      }
      expect(await rowOf(id)).toEqual(before)
    }
  })

  it('部門が閉鎖されたら再送できず、前のリンクのまま。取り消しはできる', async () => {
    const department = await createDepartment(database.db)
    const { body } = await invite({ departmentId: department.id, role: 'GUARDIAN' })
    const before = await rowOf(body.id)
    await database.db.execute(
      `UPDATE departments SET closed_at = now() WHERE id = ${department.id}`,
    )
    expect(await post(`/${body.id}/resend`)).toMatchObject({
      status: 409,
      body: errorOf('DEPARTMENT_CLOSED'),
    })
    expect(await rowOf(body.id)).toEqual(before)
    expect((await post(`/${body.id}/revoke`)).status).toBe(204)
  })

  it.each(['999999', '0', 'abc', '1e3', '99999999999999999999'])(
    'ない ID（%s）は 404',
    async (id) => {
      for (const action of ['resend', 'revoke']) {
        expect((await post(`/${id}/${action}`)).status).toBe(404)
      }
    },
  )
})

describe('一覧', () => {
  it('状態で絞り込める。期限ちょうどは期限切れ', async () => {
    const now = new Date(Date.now() + DAY)
    const create = async (values: Partial<typeof invitations.$inferInsert>) =>
      (
        await database.db
          .insert(invitations)
          .values({
            email: newEmail(),
            role: 'CLUB_MEMBER',
            tokenHash: uniqueText().padEnd(64, '0'),
            expiresAt: new Date(now.getTime() + 1),
            ...values,
          })
          .returning()
      )[0]!.id
    const ids = {
      PENDING: await create({}),
      EXPIRED: await create({ expiresAt: now }),
      // 登録・取り消しのあとに期限が過ぎても、期限切れにはしない
      ACCEPTED: await create({ acceptedAt: now, expiresAt: now }),
      REVOKED: await create({ revokedAt: now, expiresAt: now }),
    }
    vi.useFakeTimers({ toFake: ['Date'], now })
    for (const [status, id] of Object.entries(ids)) {
      const { body } = await list(`?status=${status}&limit=50`)
      const found = body.items as { id: number; status: string }[]
      expect(found.map((item) => item.id)).toContain(id)
      expect(new Set(found.map((item) => item.status))).toEqual(new Set([status]))
    }
  })

  it('登録した人は、登録済みの招待にだけ出る。コマンドで招待したときは、招待した人が空', async () => {
    const member = await createMember(database.db, {
      familyName: '鈴木',
      givenName: '一郎',
      name: '鈴木 一郎',
    })
    const at = new Date('2027-01-10T00:00:00Z')
    const values = {
      email: member.email!,
      role: 'CLUB_MEMBER' as const,
      expiresAt: at,
    }
    const [accepted, revoked] = await database.db
      .insert(invitations)
      .values([
        { ...values, tokenHash: uniqueText().padEnd(64, '0'), acceptedAt: at },
        // 同じアドレスへの、前に取り消した招待
        { ...values, tokenHash: uniqueText().padEnd(64, '0'), revokedAt: at, invitedBy: office.id },
      ])
      .returning()
    const { items } = (await list('?limit=50')).body
    const find = (id: number) => items.find((item: { id: number }) => item.id === id)
    expect(find(accepted!.id)).toMatchObject({
      acceptedAt: at.toISOString(),
      registeredUserId: member.id,
      registeredUserName: '鈴木 一郎',
      invitedByName: null,
    })
    expect(find(revoked!.id)).toMatchObject({
      revokedAt: at.toISOString(),
      registeredUserId: null,
      registeredUserName: null,
      invitedByName: '山田 太郎',
    })
  })

  it('新しい順に、続きを重なりも抜けもなく読める', async () => {
    for (let i = 0; i < 3; i++) await invite()
    const all = (await list('?limit=50')).body
    expect(all.nextCursor).toBeNull()
    const ids = all.items.map((item: { id: number }) => item.id)
    expect(ids).toEqual(ids.toSorted((a: number, b: number) => b - a))

    const first = (await list('?limit=2')).body
    // 読んでいる間に新しい招待ができても、続きはずれない
    await invite()
    const second = (await list(`?limit=2&cursor=${first.nextCursor}`)).body
    expect([...first.items, ...second.items].map((item) => item.id)).toEqual(ids.slice(0, 4))
  })

  it.each(['?status=UNKNOWN', '?limit=51', '?limit=0', '?cursor=abc'])(
    '%s は 400',
    async (query) => {
      expect((await list(query)).status).toBe(400)
    },
  )
})
