import { randomUUID } from 'node:crypto'
import { departments, users } from '../../server/db/schema/index.ts'
import type { TestDatabase } from './database.ts'

type NewUser = typeof users.$inferInsert
type NewDepartment = typeof departments.$inferInsert

/** 一意の値がほかのテストとぶつからないようにする、短い英数字 */
const uniqueText = () => randomUUID().replaceAll('-', '').slice(0, 12)

/** 決まりに合った利用者の値。確かめたい所だけを values で変える */
export function userValues(values: Partial<NewUser> = {}): NewUser {
  return {
    email: `${uniqueText()}@example.com`,
    familyName: '山田',
    givenName: '太郎',
    familyNameKana: 'やまだ',
    givenNameKana: 'たろう',
    name: '山田 太郎',
    nameKana: 'やまだ たろう',
    ...values,
  }
}

export async function createUser(db: TestDatabase, values: Partial<NewUser> = {}) {
  const [user] = await db.insert(users).values(userValues(values)).returning()
  return user!
}

export async function createDepartment(db: TestDatabase, values: Partial<NewDepartment> = {}) {
  const [department] = await db
    .insert(departments)
    .values({ name: `部門 ${uniqueText()}`, sortOrder: 1, ...values })
    .returning()
  return department!
}
