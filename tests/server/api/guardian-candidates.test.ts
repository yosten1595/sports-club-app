import { beforeAll, describe, expect, it } from 'vitest'
import { guardianStudents, memberships } from '../../../server/db/schema/index.ts'
import type { Role } from '../../../shared/roles.ts'
import { useTestApi } from '../../support/api.ts'
import { useTestDatabase } from '../../support/database.ts'
import { createDepartment, createMember, createUser, PASSWORD } from '../../support/factories.ts'

const database = useTestDatabase()
const api = useTestApi(database)
let cookie: string

/** 「姓 名」と「せい めい」の人を作る */
function person(
  name: string,
  kana: string,
  roles: [Role, number?][] = [],
  values: { deletedAt?: Date } = {},
) {
  const [familyName, givenName] = name.split(' ') as [string, string]
  const [familyNameKana, givenNameKana] = kana.split(' ') as [string, string]
  return createMember(
    database.db,
    { familyName, givenName, familyNameKana, givenNameKana, name, nameKana: kana, ...values },
    roles,
  )
}

const search = (q: string) =>
  api.request('GET', `/api/users/guardian-candidates?q=${encodeURIComponent(q)}`, { cookie })
const namesOf = async (q: string) =>
  (await search(q)).body.items.map((item: { name: string }) => item.name)

beforeAll(async () => {
  const office = await person('中村 恵子', 'なかむら けいこ', [['OFFICE']])
  cookie = (await api.login(office.email!, PASSWORD)).cookie
})

describe('探し方', () => {
  beforeAll(async () => {
    await person('髙橋 ユミ', 'たかはし ゆみ')
    await person('キム・ミンジ リー', 'きむ・みんじ りー')
  })

  it.each([
    ['漢字の一部', '橋', '髙橋 ユミ'],
    ['ふりがな', 'たかは', '髙橋 ユミ'],
    ['ふりがなをカタカナで', 'タカハ', '髙橋 ユミ'],
    ['ふりがなを半角のカタカナで', 'ﾀｶﾊ', '髙橋 ユミ'],
    ['カタカナの名前を、漢字と混ぜて', '橋ゆみ', '髙橋 ユミ'],
    ['姓と名の間の空白なし', 'たかはしゆみ', '髙橋 ユミ'],
    ['全角の空白あり', 'たかはし　ゆみ', '髙橋 ユミ'],
    ['カタカナの名前', 'キム', 'キム・ミンジ リー'],
  ])('%s（%s）', async (_, q, name) => {
    expect(await namesOf(q)).toEqual([name])
  })

  it.each(['%', '_', '\\', "'"])('記号（%s）は、ただの文字として探す', async (q) => {
    expect(await search(q)).toMatchObject({ status: 200, body: { items: [], hasMore: false } })
  })

  it.each(['', ' ', '　', 'あ'.repeat(51)])('空・長すぎる文字（%j）は 400', async (q) => {
    expect((await search(q)).status).toBe(400)
  })
})

it('在籍中の大人だけを、ふりがな順に出す', async () => {
  const { db } = database
  const department = await createDepartment(db)
  const coach = await person('森 二郎', 'もり じろう', [['COACH', department.id]])
  await person('森 一郎', 'もり いちろう')
  await person('森 生徒', 'もり せいと', [['STUDENT', department.id]])
  const child = await person('森 子', 'もり こ')
  await db.insert(guardianStudents).values({ guardianId: coach.id, studentId: child.id })
  await person('森 退会', 'もり たいかい', [], { deletedAt: new Date() })
  // クラブ会員の所属がない人（ふつうは起きない）
  await createUser(db, {
    familyName: '森',
    givenName: '無所属',
    familyNameKana: 'もり',
    givenNameKana: 'むしょぞく',
    name: '森 無所属',
    nameKana: 'もり むしょぞく',
  })
  expect(await namesOf('森')).toEqual(['森 一郎', '森 二郎'])
})

it('所属を付けて返す。閉鎖した部門・電話番号・アドレスは返さない', async () => {
  const { db } = database
  const second = await createDepartment(db, { sortOrder: 2 })
  const first = await createDepartment(db, { sortOrder: 1 })
  const closed = await createDepartment(db, { closedAt: new Date() })
  const user = await person('林 花', 'はやし はな')
  await db.insert(memberships).values([
    { userId: user.id, role: 'GUARDIAN', departmentId: second.id },
    { userId: user.id, role: 'COACH', departmentId: first.id },
    { userId: user.id, role: 'COACH', departmentId: closed.id },
  ])
  const { items } = (await search('林花')).body
  expect(items).toEqual([
    {
      id: user.id,
      name: '林 花',
      nameKana: 'はやし はな',
      memberships: [
        { role: 'COACH', departmentName: first.name },
        { role: 'GUARDIAN', departmentName: second.name },
        { role: 'CLUB_MEMBER', departmentName: null },
      ],
    },
  ])
})

it('10 人まで返し、もっといるかを知らせる', async () => {
  for (let i = 0; i < 10; i++) await person('堀 花', 'ほり はな')
  const ten = (await search('堀')).body
  expect([ten.items.length, ten.hasMore]).toEqual([10, false])
  await person('堀 花', 'ほり はな')
  const eleven = (await search('堀')).body
  expect([eleven.items.length, eleven.hasMore]).toEqual([10, true])
})
