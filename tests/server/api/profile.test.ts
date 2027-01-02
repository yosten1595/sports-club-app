import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { guardianStudents, users } from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, PASSWORD, userValues } from '../../support/factories.ts'

// 自分の情報（account.md 2 章・5.1・7 章）。だれができるかの組み合わせは permissions.test.ts
const database = useTestDatabase()
const api = useTestApi(database)

let open: number
let closed: number
beforeAll(async () => {
  open = (await createDepartment(database.db)).id
  closed = (await createDepartment(database.db, { closedAt: new Date() })).id
})

async function logIn(values = {}, roles: [Role, number?][] = []) {
  const user = await createMember(database.db, values, roles)
  const { cookie } = await api.login((user.email ?? user.loginId)!, PASSWORD)
  return {
    user,
    get: () => api.request('GET', '/api/me/profile', { cookie }),
    patch: (body: unknown) => api.request('PATCH', '/api/me/profile', { cookie, body }),
    saved: async () => (await database.db.select().from(users).where(eq(users.id, user.id)))[0]!,
  }
}
const NAME = {
  familyName: '髙橋',
  givenName: 'ｹﾝ',
  familyNameKana: 'タカハシ',
  givenNameKana: 'けん',
}

describe('名前', () => {
  it('変えると、表示用の名前もそろい、ほかの項目は変わらない', async () => {
    const me = await logIn({ phone: '09012345678', phonePublic: true }, [['COACH', open]])
    const { status, body } = await me.patch({ ...NAME, email: 'x@example.com', deletedAt: 'x' })
    expect(status).toBe(200)
    const changed = {
      familyName: '髙橋',
      givenName: 'ケン',
      familyNameKana: 'たかはし',
      givenNameKana: 'けん',
      name: '髙橋 ケン',
      nameKana: 'たかはし けん',
    }
    expect(body).toEqual({
      ...changed,
      email: me.user.email,
      loginId: null,
      phone: '090-1234-5678',
      phonePublic: true,
    })
    const { updatedAt: _, ...saved } = await me.saved()
    const { updatedAt: __, ...before } = me.user
    expect(saved).toEqual({ ...before, ...changed })
    expect((await me.get()).body).toEqual(body)
  })

  it('ほかの人の名前は変わらない', async () => {
    const other = await createMember(database.db)
    await (await logIn()).patch(NAME)
    const [saved] = await database.db.select().from(users).where(eq(users.id, other.id))
    expect(saved).toEqual(other)
  })

  it('4 つがそろっていなければ 400 で、何も変えない', async () => {
    const me = await logIn()
    const { status, body } = await me.patch({ familyName: '髙橋', givenName: 'Ken' })
    expect(status).toBe(400)
    expect(body.error.details.map((detail: { field: string }) => detail.field)).toEqual([
      'givenName',
      'familyNameKana',
      'givenNameKana',
    ])
    expect(await me.saved()).toEqual(me.user)
  })

  it.each([
    ['ログイン ID だけの子', { ...userValues({ email: null, loginId: 'child0001' }) }, false],
    ['メールアドレスのある子', {}, false],
    ['閉鎖した部門だけの生徒', {}, true],
  ])('%sは、自分の名前を変えられない', async (_, values, isStudent) => {
    const me = await logIn(values, isStudent ? [['STUDENT', closed]] : [])
    if (!isStudent) {
      const parent = await createMember(database.db)
      await database.db
        .insert(guardianStudents)
        .values({ guardianId: parent.id, studentId: me.user.id })
    }
    // 入力が間違っていても、403 を先に返す
    expect((await me.patch(NAME)).status).toBe(403)
    expect((await me.patch({})).status).toBe(403)
    expect(await me.saved()).toEqual(me.user)
  })
})

describe('携帯番号', () => {
  it('ハイフンを取り除いて保存し、区切って返す。空にすると消える', async () => {
    const me = await logIn({}, [['OFFICE']])
    const { body } = await me.patch({ phone: ' 0466-12-3456 ', phonePublic: true })
    expect(body).toMatchObject({ phone: '0466-12-3456', phonePublic: true })
    expect(await me.saved()).toMatchObject({
      phone: '0466123456',
      phonePublic: true,
      name: '山田 太郎',
    })
    await me.patch({ phone: null, phonePublic: false })
    expect(await me.saved()).toMatchObject({ phone: null, phonePublic: false })
  })

  it.each([
    [{ phone: '', phonePublic: true }, 'phonePublic'],
    [{ phone: null, phonePublic: true }, 'phonePublic'],
    [{ phone: '09012345678' }, 'phonePublic'],
    [{ phonePublic: true }, 'phone'],
    [{ phone: '090123456789', phonePublic: false }, 'phone'],
  ])('%j は 400', async (input, field) => {
    const me = await logIn({ phone: '0312345678' }, [['COACH', open]])
    const { status, body } = await me.patch(input)
    expect(status).toBe(400)
    expect(body.error.details.map((detail: { field: string }) => detail.field)).toContain(field)
    expect(await me.saved()).toEqual(me.user)
  })

  it('閉鎖した部門だけの指導者は 403。一緒に送った名前も変えない', async () => {
    const me = await logIn({}, [['COACH', closed]])
    const { status } = await me.patch({ ...NAME, phone: '09012345678', phonePublic: true })
    expect(status).toBe(403)
    expect(await me.saved()).toEqual(me.user)
  })
})

it.each([{}, [], 'text', { name: '山田 花子' }])('変える項目のない %j は 400', async (input) => {
  expect((await (await logIn()).patch(input)).status).toBe(400)
})
