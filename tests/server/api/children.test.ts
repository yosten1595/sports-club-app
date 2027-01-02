import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  accounts,
  guardianStudents,
  memberships,
  roleChangeLogs,
  users,
} from '../../../server/db/schema/index.ts'
import { createChild } from '../../../server/utils/auth/children.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase, waitForBlocked } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../../support/factories.ts'

// 子どものアカウント（account.md 2 章・5.7・12 章）。だれができるかの組み合わせは permissions.test.ts
const database = useTestDatabase()
const api = useTestApi(database)

let soccer: { id: number; name: string }
let tennis: { id: number }
let closed: { id: number }
beforeAll(async () => {
  soccer = await createDepartment(database.db)
  tennis = await createDepartment(database.db)
  closed = await createDepartment(database.db, { closedAt: new Date() })
})
afterEach(() => void vi.restoreAllMocks())

const NAME = {
  familyName: '髙橋',
  givenName: 'ﾘﾝ',
  familyNameKana: 'タカハシ',
  givenNameKana: 'りん',
}
const SAVED_NAME = {
  familyName: '髙橋',
  givenName: 'リン',
  familyNameKana: 'たかはし',
  givenNameKana: 'りん',
  name: '髙橋 リン',
  nameKana: 'たかはし りん',
}
const NEW_PASSWORD = 'new-password2'

async function logIn(roles: [Role, number?][] = []) {
  const user = await createMember(database.db, {}, roles)
  const { cookie } = await api.login(user.email!, PASSWORD)
  const call = (method: string, path = '', body?: unknown) =>
    api.request(method, `/api/me/children${path}`, { cookie, body })
  return {
    id: user.id,
    cookie,
    list: async () => (await call('GET')).body.items,
    create: (values: object = {}) =>
      call('POST', '', {
        ...NAME,
        loginId: uniqueText(),
        password: PASSWORD,
        departmentId: null,
        ...values,
      }),
    rename: (id: number, body: unknown) => call('PATCH', `/${id}`, body),
    reset: (id: number, body: unknown) => call('POST', `/${id}/password`, body),
  }
}
const childOf = async (guardianId: number, values = {}, roles: [Role, number?][] = []) => {
  const child = await createMember(
    database.db,
    { email: null, loginId: uniqueText(), ...values },
    roles,
  )
  await database.db.insert(guardianStudents).values({ guardianId, studentId: child.id })
  return child
}
const userWith = async (loginId: string) =>
  (await database.db.select().from(users).where(eq(users.loginId, loginId)))[0]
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
const me = async (cookie: string) => (await api.request('GET', '/api/me', { cookie })).body
const fieldsOf = (body: { error: { details: { field: string }[] } }) =>
  body.error.details.map(({ field }) => field)

describe('作る', () => {
  it('部門の生徒として作ると、所属・親子・記録が付き、決めた ID とパスワードでログインできる', async () => {
    const parent = await logIn([['GUARDIAN', soccer.id]])
    const loginId = uniqueText()
    const response = await parent.create({
      loginId: ` ${loginId.toUpperCase()} `,
      departmentId: soccer.id,
      // 決まりにない項目は捨てる
      role: 'OFFICE',
      email: 'child@example.com',
    })
    expect(response.status).toBe(200)
    const { id } = response.body
    expect(response.body).toEqual({
      id: expect.any(Number),
      ...SAVED_NAME,
      email: null,
      loginId,
      memberships: expect.arrayContaining([
        { role: 'CLUB_MEMBER', departmentId: null, departmentName: null },
        { role: 'STUDENT', departmentId: soccer.id, departmentName: soccer.name },
      ]),
    })
    expect(response.body.memberships).toHaveLength(2)
    expect(await parent.list()).toEqual([response.body])

    const log = { actorId: parent.id, departmentId: null, role: null, relatedUserId: null }
    expect(await logsOf(id)).toEqual([
      { ...log, action: 'GRANT', role: 'CLUB_MEMBER' },
      { ...log, action: 'GRANT', role: 'STUDENT', departmentId: soccer.id },
      { ...log, action: 'LINK', relatedUserId: parent.id },
    ])

    // 保護者のログインは、子に切り替わらない
    expect(response.cookie).toBe('')
    expect((await me(parent.cookie)).id).toBe(parent.id)
    const { cookie } = await api.login(loginId, PASSWORD)
    expect(await me(cookie)).toMatchObject({ id, isChild: true })
  })

  it('部門なしの会員が、最初の 1 人を作れる。子どもの制限がかかる', async () => {
    const member = await logIn()
    expect(await member.list()).toEqual([])
    const loginId = uniqueText()
    const { status, body } = await member.create({ loginId })
    expect(status).toBe(200)
    expect(body.memberships.map(({ role }: { role: Role }) => role)).toEqual(['CLUB_MEMBER'])
    const { cookie } = await api.login(loginId, PASSWORD)
    expect((await me(cookie)).isChild).toBe(true)
  })

  it('自分が保護者ではない部門は 400。指導者をしているだけの部門・ない部門も', async () => {
    const parent = await logIn([
      ['GUARDIAN', soccer.id],
      ['COACH', tennis.id],
    ])
    const other = await createDepartment(database.db)
    for (const departmentId of [tennis.id, other.id, 999_999_999, undefined]) {
      const loginId = uniqueText()
      const { status, body } = await parent.create({ departmentId, loginId })
      expect(status).toBe(400)
      expect(fieldsOf(body)).toEqual(['departmentId'])
      expect(await userWith(loginId)).toBeUndefined()
    }
  })

  it.each<[string, [Role][]]>([
    ['保護者', []],
    // 事務局には、閉鎖した部門の名前も見える
    ['事務局を兼ねる保護者', [['OFFICE']]],
  ])('閉鎖した部門は 409（%s）', async (_, roles) => {
    const parent = await logIn([['GUARDIAN', soccer.id], ['GUARDIAN', closed.id], ...roles])
    const loginId = uniqueText()
    const response = await parent.create({ departmentId: closed.id, loginId })
    expect(response).toMatchObject({ status: 409, body: { error: { code: 'DEPARTMENT_CLOSED' } } })
    expect(await userWith(loginId)).toBeUndefined()
  })

  it('使われているログイン ID は、大文字と小文字だけの違いでも、やめた人のものでも 409', async () => {
    const parent = await logIn()
    const gone = await createMember(database.db, {
      loginId: uniqueText(),
      deletedAt: new Date(),
    })
    const response = await parent.create({ loginId: gone.loginId!.toUpperCase() })
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'LOGIN_ID_TAKEN', message: 'このログイン ID は使われています' } },
    })
    expect(await parent.list()).toEqual([])
  })

  it('同じログイン ID で同時に作っても、1 人だけできて、もう 1 つは 409', async () => {
    const parent = await logIn()
    const loginId = uniqueText()
    let creating: ReturnType<typeof parent.create>[] = []
    // 保護者の行をロックしておき、2 つの処理が必ず重なるようにする
    await database.db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, parent.id)).for('update')
      creating = [parent.create({ loginId }), parent.create({ loginId })]
      await waitForBlocked(database.db, 2)
    })
    const results = await Promise.all(creating)
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409])
    expect(await parent.list()).toHaveLength(1)
  })

  it('確かめたあとで保護者がクラブをやめたら、作らない', async () => {
    const parent = await logIn()
    const loginId = uniqueText()
    let creating: ReturnType<typeof parent.create> | undefined
    await database.db.transaction(async (tx) => {
      await tx.update(users).set({ deletedAt: new Date() }).where(eq(users.id, parent.id))
      creating = parent.create({ loginId })
      await waitForBlocked(database.db, 1)
    })
    expect((await creating)!.status).toBe(403)
    expect(await userWith(loginId)).toBeUndefined()
  })

  it('途中で失敗したら、何も残らない', async () => {
    const parent = await createMember(database.db)
    const loginId = uniqueText()
    await database.db.execute(sql`ALTER TABLE role_change_logs RENAME TO logs_broken`)
    try {
      const creating = createChild(parent.id, {
        ...NAME,
        loginId,
        password: PASSWORD,
        departmentId: null,
      })
      await expect(creating).rejects.toThrow()
    } finally {
      await database.db.execute(sql`ALTER TABLE logs_broken RENAME TO role_change_logs`)
    }
    expect(await userWith(loginId)).toBeUndefined()
  })

  it('入力の間違いは、項目ごとの理由を付けて 400', async () => {
    const parent = await logIn()
    const { status, body } = await parent.create({
      givenName: 'Rin',
      loginId: 'rin_01',
      password: 'short',
    })
    expect(status).toBe(400)
    expect(fieldsOf(body)).toEqual(['givenName', 'loginId', 'password'])
  })
})

describe('一覧', () => {
  it('自分の子だけを、作った順に返す。事務局でも、ほかの人の子は出ない', async () => {
    const office = await logIn([['OFFICE']])
    const other = await createMember(database.db)
    await childOf(other.id)
    const first = await childOf(office.id, {}, [
      ['STUDENT', soccer.id],
      ['STUDENT', closed.id],
    ])
    const second = await childOf(office.id, { email: `${uniqueText()}@example.com`, loginId: null })
    const items = await office.list()
    expect(items.map(({ id }: { id: number }) => id)).toEqual([first.id, second.id])
    // 所属は、その子のものだけ。閉鎖した部門は出さない
    expect(
      items.map((child: { memberships: { departmentName: string | null }[] }) =>
        child.memberships.map(({ departmentName }) => departmentName),
      ),
    ).toEqual([expect.arrayContaining([null, soccer.name]), [null]])
    expect(items[0].memberships).toHaveLength(2)
  })
})

describe('名前を変える', () => {
  it('その子の名前だけが変わる', async () => {
    const parent = await logIn()
    const child = await childOf(parent.id)
    const sibling = await childOf(parent.id)
    const { status, body } = await parent.rename(child.id, { ...NAME, loginId: 'changed01' })
    expect(status).toBe(200)
    expect(body).toMatchObject({ id: child.id, ...SAVED_NAME, loginId: child.loginId })
    const { updatedAt: _, ...saved } = (await userWith(child.loginId!))!
    const { updatedAt: __, ...before } = child
    expect(saved).toEqual({ ...before, ...SAVED_NAME })
    expect(await userWith(sibling.loginId!)).toEqual(sibling)
    expect(await logsOf(child.id)).toEqual([])
  })

  it('入力の間違いは 400。ほかの人の子なら、入力が間違っていても 404', async () => {
    const parent = await logIn()
    const child = await childOf(parent.id)
    const others = await childOf((await createMember(database.db)).id)
    expect((await parent.rename(child.id, { familyName: '髙橋' })).status).toBe(400)
    expect((await parent.rename(others.id, {})).status).toBe(404)
    expect(await userWith(child.loginId!)).toEqual(child)
  })
})

describe('パスワードを設定し直す', () => {
  it('その子のログインだけがすべて切れ、新しいパスワードで入れる。記録には残さない', async () => {
    const parent = await logIn()
    const child = await childOf(parent.id)
    const sibling = await childOf(parent.id)
    const devices = [
      (await api.login(child.loginId!, PASSWORD)).cookie,
      (await api.login(child.loginId!, PASSWORD)).cookie,
    ]
    const siblingCookie = (await api.login(sibling.loginId!, PASSWORD)).cookie

    expect((await parent.reset(child.id, { password: NEW_PASSWORD })).status).toBe(204)
    for (const cookie of devices) {
      expect((await api.request('GET', '/api/me', { cookie })).status).toBe(401)
    }
    expect((await me(parent.cookie)).id).toBe(parent.id)
    expect((await me(siblingCookie)).id).toBe(sibling.id)
    expect((await api.login(child.loginId!, PASSWORD)).status).toBe(401)
    expect((await api.login(child.loginId!, NEW_PASSWORD)).status).toBe(204)
    expect((await api.login(sibling.loginId!, PASSWORD)).status).toBe(204)
    expect(await logsOf(child.id)).toEqual([])
  })

  it('入力の間違いは 400 で、パスワードもログインも変わらない', async () => {
    const parent = await logIn()
    const child = await childOf(parent.id)
    const { cookie } = await api.login(child.loginId!, PASSWORD)
    expect((await parent.reset(child.id, { password: 'password' })).status).toBe(400)
    expect((await me(cookie)).id).toBe(child.id)
  })

  it('断ったときは、パスワードが変わらない', async () => {
    const parent = await logIn()
    const withEmail = await childOf(parent.id, { email: `${uniqueText()}@example.com` })
    const others = await childOf((await createMember(database.db)).id)
    const passwordOf = (userId: number) =>
      database.db
        .select({ password: accounts.password })
        .from(accounts)
        .where(eq(accounts.userId, userId))
    const before = [await passwordOf(withEmail.id), await passwordOf(others.id)]
    expect((await parent.reset(withEmail.id, { password: NEW_PASSWORD })).status).toBe(403)
    expect((await parent.reset(others.id, { password: NEW_PASSWORD })).status).toBe(404)
    expect([await passwordOf(withEmail.id), await passwordOf(others.id)]).toEqual(before)
  })
})

it('結び付きが外れた子・やめた子は、見えず、変えられない', async () => {
  const parent = await logIn()
  const unlinked = await childOf(parent.id)
  await database.db.delete(guardianStudents).where(eq(guardianStudents.studentId, unlinked.id))
  const gone = await childOf(parent.id, { deletedAt: new Date() })
  await database.db.delete(memberships).where(eq(memberships.userId, gone.id))
  expect(await parent.list()).toEqual([])
  for (const { id } of [unlinked, gone]) {
    expect((await parent.rename(id, NAME)).status).toBe(404)
    expect((await parent.reset(id, { password: NEW_PASSWORD })).status).toBe(404)
  }
})
