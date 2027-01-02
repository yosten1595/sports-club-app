import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  accounts,
  departments,
  guardianStudents,
  invitations,
  memberships,
  rateLimits,
  roleChangeLogs,
  sessions,
  users,
} from '../../../server/db/schema/index.ts'
import { hashToken } from '../../../server/utils/invitation-link.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)

const MINUTE = 60 * 1000
const UNUSABLE = 'この招待は使えません。事務局にお問い合わせください'
const unusable = { status: 404, body: { error: { code: 'NOT_FOUND', message: UNUSABLE } } }

let office: { id: number }
let soccer: { id: number; name: string }

beforeAll(async () => {
  office = await createMember(database.db, {}, [['OFFICE']])
  soccer = await createDepartment(database.db)
})
beforeEach(() => database.db.delete(rateLimits))
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** 招待を作り、リンクの値とメールアドレスを返す */
async function invite(values: Partial<typeof invitations.$inferInsert> = {}) {
  const token = uniqueText()
  const [row] = await database.db
    .insert(invitations)
    .values({
      email: `${uniqueText()}@example.com`,
      role: 'CLUB_MEMBER',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 60 * MINUTE),
      invitedBy: office.id,
      ...values,
    })
    .returning()
  return { token, id: row!.id, email: row!.email }
}

const NAMES = {
  familyName: '髙橋',
  givenName: 'ﾊﾅｺ',
  familyNameKana: 'タカハシ',
  givenNameKana: 'はなこ',
}
const verify = (token: unknown, ip?: string) =>
  api.request('POST', '/api/auth/invitations/verify', { body: { token }, ip })
const accept = (token: string, values: object = {}) =>
  api.request('POST', '/api/auth/invitations/accept', {
    body: { token, ...NAMES, password: PASSWORD, ...values },
  })
const usersOf = (email: string) => database.db.select().from(users).where(eq(users.email, email))
const logsOf = (userId: number) =>
  database.db
    .select({
      actorId: roleChangeLogs.actorId,
      action: roleChangeLogs.action,
      departmentId: roleChangeLogs.departmentId,
      role: roleChangeLogs.role,
      relatedUserId: roleChangeLogs.relatedUserId,
    })
    .from(roleChangeLogs)
    .where(eq(roleChangeLogs.targetUserId, userId))
    .orderBy(roleChangeLogs.id)
const parentsOf = (studentId: number) =>
  database.db.select().from(guardianStudents).where(eq(guardianStudents.studentId, studentId))

/** 登録の処理が count 個、ほかの処理のロックを待っている状態になるまで待つ */
const waitForBlocked = (count: number) =>
  vi.waitFor(async () => {
    const { rows } = await database.db.execute(
      sql`SELECT FROM pg_stat_activity
          WHERE datname = current_database() AND usename = 'app_auth' AND wait_event_type = 'Lock'`,
    )
    expect(rows).toHaveLength(count)
  }, 4000)

describe('登録', () => {
  it.each<Role>(['CLUB_MEMBER', 'OFFICE', 'COACH', 'GUARDIAN', 'STUDENT'])(
    '%s：クラブ会員と招待時のロールが付き、記録が残り、ログインした状態になる',
    async (role) => {
      const departmentId = ['CLUB_MEMBER', 'OFFICE'].includes(role) ? null : soccer.id
      const { token, id, email } = await invite({ role, departmentId })
      // 招待の内容を返す。返すのは決めた項目だけ
      expect(await verify(token)).toMatchObject({
        status: 200,
        body: { email, role, departmentName: departmentId && soccer.name },
      })
      expect(Object.keys((await verify(token)).body)).toHaveLength(3)

      const response = await accept(token)
      expect(response).toMatchObject({ status: 200, body: { loggedIn: true } })

      const [user] = await usersOf(email)
      expect(user).toMatchObject({
        emailVerified: true,
        familyName: '髙橋',
        givenName: 'ハナコ',
        name: '髙橋 ハナコ',
        nameKana: 'たかはし はなこ',
      })
      const granted = [
        { role: 'CLUB_MEMBER', departmentId: null },
        ...(role === 'CLUB_MEMBER' ? [] : [{ role, departmentId }]),
      ]
      const me = await api.request('GET', '/api/me', { cookie: response.cookie })
      expect(me.body).toMatchObject({ id: user!.id, isChild: role === 'STUDENT' })
      expect(me.body.memberships).toHaveLength(granted.length)
      expect(me.body.memberships).toEqual(
        expect.arrayContaining(granted.map((item) => expect.objectContaining(item))),
      )
      expect(await logsOf(user!.id)).toEqual(
        granted.map((item) => ({
          actorId: office.id,
          action: 'GRANT',
          relatedUserId: null,
          ...item,
        })),
      )
      const [invitation] = await database.db
        .select()
        .from(invitations)
        .where(eq(invitations.id, id))
      expect(invitation!.acceptedAt).toBeInstanceOf(Date)
      // 決めたパスワードで、あとからログインできる
      expect((await api.login(email, PASSWORD)).status).toBe(204)
    },
  )

  it('別のメールアドレスやロールを送っても、招待の内容で登録される', async () => {
    const { token, email } = await invite()
    await accept(token, { email: 'other@example.com', role: 'OFFICE', departmentId: soccer.id })
    expect(await usersOf('other@example.com')).toEqual([])
    const [user] = await usersOf(email)
    const rows = await database.db
      .select({ role: memberships.role })
      .from(memberships)
      .where(eq(memberships.userId, user!.id))
    expect(rows).toEqual([{ role: 'CLUB_MEMBER' }])
  })

  it('最初の事務局（招待した人がいない）は、操作した人を空にして記録する', async () => {
    const { token, email } = await invite({ role: 'OFFICE', invitedBy: null })
    await accept(token)
    const [user] = await usersOf(email)
    expect((await logsOf(user!.id)).map(({ actorId }) => actorId)).toEqual([null, null])
  })

  it('入力の間違いは項目ごとの理由を付けて 400 にし、招待は使えるまま', async () => {
    const { token, email } = await invite()
    const response = await accept(token, { familyName: 'Smith', password: 'short' })
    expect(response.status).toBe(400)
    expect(response.body.error.details.map((d: { field: string }) => d.field)).toEqual([
      'familyName',
      'password',
    ])
    expect(await usersOf(email)).toEqual([])
    expect((await verify(token)).status).toBe(200)
  })

  it('同じリンクで同時に 2 回送っても、利用者は 1 人だけ', async () => {
    const { token, id, email } = await invite()
    let accepting: ReturnType<typeof accept>[] = []
    // 招待の行をロックしておき、2 つの処理が必ず重なるようにする
    await database.db.transaction(async (tx) => {
      await tx.select().from(invitations).where(eq(invitations.id, id)).for('update')
      accepting = [accept(token), accept(token)]
      await waitForBlocked(2)
    })
    const results = await Promise.all(accepting)
    // DB の一意制約（409）ではなく、行のロックで 2 つ目を断る
    expect(results.map(({ status }) => status).sort()).toEqual([200, 404])
    expect(await usersOf(email)).toHaveLength(1)
  })

  it('途中で失敗したら何も残らず、招待をもう一度使える', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { token, email } = await invite()
    await database.db.execute(sql`ALTER TABLE role_change_logs RENAME TO logs_broken`)
    try {
      expect((await accept(token)).status).toBe(500)
    } finally {
      await database.db.execute(sql`ALTER TABLE logs_broken RENAME TO role_change_logs`)
    }
    expect(await usersOf(email)).toEqual([])
    const orphans = await database.db
      .select()
      .from(accounts)
      .leftJoin(users, eq(users.id, accounts.userId))
      .where(sql`${users.id} IS NULL`)
    expect(orphans).toEqual([])
    expect((await accept(token)).status).toBe(200)
  })

  it('セッションを作れなくても登録は成功し、ログインしていないことを知らせる', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { token, email } = await invite()
    await database.db.execute(sql`ALTER TABLE sessions RENAME TO sessions_broken`)
    try {
      const response = await accept(token)
      expect(response).toMatchObject({ status: 200, body: { loggedIn: false }, cookie: '' })
    } finally {
      await database.db.execute(sql`ALTER TABLE sessions_broken RENAME TO sessions`)
    }
    expect(log).toHaveBeenCalled()
    expect((await api.login(email, PASSWORD)).status).toBe(204)
  })

  it('招待のあとに登録済みになったアドレスは 409 で、前の人のログインは変わらない', async () => {
    const { token, email } = await invite()
    await createMember(database.db, { email })
    expect(await accept(token, { password: 'attacker-password1' })).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'ALREADY_REGISTERED',
          message: 'このメールアドレスは登録済みです。ログインしてください',
        },
      },
    })
    expect((await api.login(email, PASSWORD)).status).toBe(204)
  })
})

describe('使えないリンク', () => {
  it('取り消し・登録済み・期限切れ・でたらめな値は、確かめるのも登録も、まったく同じ 404', async () => {
    const tokens = [
      (await invite({ revokedAt: new Date() })).token,
      (await invite({ acceptedAt: new Date() })).token,
      (await invite({ expiresAt: new Date(Date.now() - 1000) })).token,
      'unknown',
      '',
    ]
    for (const token of tokens) {
      for (const { status, body } of [await verify(token), await accept(token)]) {
        expect({ token, status, body }).toEqual({ token, ...unusable })
      }
    }
    expect((await verify(undefined)).status).toBe(400)
  })

  it('期限の 1 秒前は使え、ちょうどで使えなくなる', async () => {
    const expiresAt = new Date('2027-02-01T00:00:00Z')
    const { token, email } = await invite({ expiresAt })
    vi.useFakeTimers({ toFake: ['Date'], now: expiresAt })
    expect(await verify(token)).toMatchObject(unusable)
    expect(await accept(token)).toMatchObject(unusable)
    expect(await usersOf(email)).toEqual([])
    vi.setSystemTime(expiresAt.getTime() - 1000)
    expect((await verify(token)).status).toBe(200)
    expect((await accept(token)).status).toBe(200)
  })

  it('招待された部門が閉鎖されたら 409', async () => {
    const department = await createDepartment(database.db)
    const { token, email } = await invite({ role: 'COACH', departmentId: department.id })
    await database.db
      .update(departments)
      .set({ closedAt: new Date() })
      .where(eq(departments.id, department.id))
    const closed = {
      status: 409,
      body: { error: { code: 'DEPARTMENT_CLOSED', message: UNUSABLE } },
    }
    expect(await verify(token)).toMatchObject(closed)
    expect(await accept(token)).toMatchObject(closed)
    expect(await usersOf(email)).toEqual([])
  })
})

describe('保護者を選んだ招待', () => {
  const inviteChild = (guardianId: number) =>
    invite({ role: 'STUDENT', departmentId: soccer.id, guardianId })

  it('登録すると親子が結び付き、記録が残る', async () => {
    const guardian = await createMember(database.db)
    const { token, email } = await inviteChild(guardian.id)
    await accept(token)
    const [child] = await usersOf(email)
    expect(await parentsOf(child!.id)).toMatchObject([{ guardianId: guardian.id }])
    expect((await logsOf(child!.id)).at(-1)).toEqual({
      actorId: office.id,
      action: 'LINK',
      departmentId: null,
      role: null,
      relatedUserId: guardian.id,
    })
  })

  it('保護者がやめていた・子どものアカウントになっていたら、結び付けずに登録する', async () => {
    const former = await createMember(database.db, { deletedAt: new Date() })
    const student = await createMember(database.db, {}, [['STUDENT', soccer.id]])
    for (const guardian of [former, student]) {
      const { token, email } = await inviteChild(guardian.id)
      expect((await accept(token)).status).toBe(200)
      const [child] = await usersOf(email)
      expect(await parentsOf(child!.id)).toEqual([])
      expect((await logsOf(child!.id)).map(({ action }) => action)).toEqual(['GRANT', 'GRANT'])
    }
  })

  it('保護者がやめる処理の途中なら、終わるのを待ってから決める', async () => {
    const guardian = await createMember(database.db)
    const { token, email } = await inviteChild(guardian.id)
    let accepting: ReturnType<typeof accept>
    await database.db.transaction(async (tx) => {
      await tx.update(users).set({ deletedAt: new Date() }).where(eq(users.id, guardian.id))
      accepting = accept(token)
      await waitForBlocked(1)
    })
    expect((await accepting!).status).toBe(200)
    const [child] = await usersOf(email)
    expect(await parentsOf(child!.id)).toEqual([])
  })
})

describe('回数の制限（同じ IP で、使えないリンクを 1 分に 10 回）', () => {
  const START = new Date('2027-01-10T09:00:00Z')
  const later = { expiresAt: new Date('2027-01-12T00:00:00Z') }
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: START }))

  it('10 回開くと、11 回目は使えるリンクでも 429。登録も同じ数に入る。1 分たつと使える', async () => {
    const { token } = await invite(later)
    for (let i = 0; i < 9; i++) expect((await verify(`bad${i}`)).status).toBe(404)
    expect((await accept('bad9')).status).toBe(404)

    const blocked = await verify(token)
    expect(blocked).toMatchObject({
      status: 429,
      body: { error: { message: '回数が多すぎます。1 分ほど待ってからお試しください' } },
    })
    expect(blocked.headers.get('retry-after')).toBe('60')
    expect((await accept(token)).status).toBe(429)
    expect((await verify(token, '198.51.100.20')).status).toBe(200)

    vi.setSystemTime(START.getTime() + MINUTE)
    expect((await verify(token)).status).toBe(200)
  })

  it('使えるリンク・閉鎖した部門・入力の間違いは、何回でも数えない', async () => {
    const closed = await createDepartment(database.db, { closedAt: new Date() })
    const { token } = await invite(later)
    const ofClosed = await invite({ ...later, role: 'COACH', departmentId: closed.id })
    for (let i = 0; i < 11; i++) {
      expect((await verify(token)).status).toBe(200)
      expect((await verify(ofClosed.token)).status).toBe(409)
      expect((await accept(token, { password: '' })).status).toBe(400)
    }
  })

  it('同時に 20 回送っても、確かめるのは 10 回まで', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => verify(`bad${i}`)))
    expect(results.filter(({ status }) => status === 404)).toHaveLength(10)
    expect(results.filter(({ status }) => status === 429)).toHaveLength(10)
  })
})

it('前の人がログインしたままの端末で登録すると、新しい人のログインに替わる', async () => {
  const before = await createMember(database.db)
  const { cookie } = await api.login(before.email!, PASSWORD)
  const { token, email } = await invite()
  const response = await api.request('POST', '/api/auth/invitations/accept', {
    body: { token, ...NAMES, password: PASSWORD },
    cookie,
  })
  const me = await api.request('GET', '/api/me', { cookie: response.cookie })
  const [user] = await usersOf(email)
  expect(me.body.id).toBe(user!.id)
  const rows = await database.db.select().from(sessions).where(eq(sessions.userId, user!.id))
  expect(rows).toHaveLength(1)
})
