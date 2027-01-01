// 手元の開発用の DB に入れる、デモの人。プロトタイプ（mock/js/data.js）のデモ用の人と同じ
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from '../server/db/schema/index.ts'
import type { Role } from '../shared/roles.ts'

export const DEMO_PASSWORD = 'password123'

const DEPARTMENTS = ['サッカー部門', 'バスケットボール部門', '陸上部門'] as const

interface DemoUser {
  /** 姓・名・姓のふりがな・名のふりがな */
  name: [string, string, string, string]
  /** @ があればメールアドレス、なければログイン ID */
  login: string
  roles?: [Role, (typeof DEPARTMENTS)[number]?][]
  /** 保護者のログイン */
  guardian?: string
}

const USERS: DemoUser[] = [
  {
    name: ['中村', '恵子', 'なかむら', 'けいこ'],
    login: 'jimu@example.com',
    roles: [['OFFICE']],
  },
  {
    name: ['山田', '健一', 'やまだ', 'けんいち'],
    login: 'coach@example.com',
    roles: [
      ['COACH', 'サッカー部門'],
      ['GUARDIAN', '陸上部門'],
    ],
  },
  {
    name: ['山田', '翔太', 'やまだ', 'しょうた'],
    login: 'shota01',
    roles: [['STUDENT', '陸上部門']],
    guardian: 'coach@example.com',
  },
  {
    name: ['佐藤', '美穂', 'さとう', 'みほ'],
    login: 'parent@example.com',
    roles: [
      ['GUARDIAN', 'サッカー部門'],
      ['GUARDIAN', 'バスケットボール部門'],
    ],
  },
  {
    name: ['佐藤', 'さくら', 'さとう', 'さくら'],
    login: 'sakura01',
    roles: [['STUDENT', 'サッカー部門']],
    guardian: 'parent@example.com',
  },
  {
    name: ['佐藤', '大和', 'さとう', 'やまと'],
    login: 'yamato01',
    roles: [['STUDENT', 'バスケットボール部門']],
    guardian: 'parent@example.com',
  },
  { name: ['高橋', '由美', 'たかはし', 'ゆみ'], login: 'member@example.com' },
  { name: ['高橋', '凛', 'たかはし', 'りん'], login: 'rin01', guardian: 'member@example.com' },
]

/** docker-compose.yml の開発用の DB か。だれでも知っているパスワードの人を、ほかの DB に作らないため */
export function isDevelopmentDatabase(connectionString: string): boolean {
  const { hostname, port, pathname } = new URL(connectionString)
  return (
    ['localhost', '127.0.0.1'].includes(hostname) && port === '5435' && pathname === '/sports_club'
  )
}

/** デモの人を入れる。利用者が 1 人でもいれば、何もせずに false を返す */
export async function seedDemo(db: NodePgDatabase<typeof schema>): Promise<boolean> {
  const password = await hashPassword(DEMO_PASSWORD)
  return db.transaction(async (tx) => {
    if ((await tx.select({ id: schema.users.id }).from(schema.users).limit(1)).length) return false

    await tx
      .insert(schema.clubSettings)
      .values({ name: 'みどり台スポーツクラブ' })
      .onConflictDoNothing()
    for (const [index, name] of DEPARTMENTS.entries()) {
      await tx
        .insert(schema.departments)
        .values({ name, sortOrder: index + 1 })
        .onConflictDoNothing()
    }
    const ids = new Map<string, number>()
    for (const { name, login, roles = [], guardian } of USERS) {
      const [familyName, givenName, familyNameKana, givenNameKana] = name
      const [user] = await tx
        .insert(schema.users)
        .values({
          ...(login.includes('@') ? { email: login, emailVerified: true } : { loginId: login }),
          familyName,
          givenName,
          familyNameKana,
          givenNameKana,
          name: `${familyName} ${givenName}`,
          nameKana: `${familyNameKana} ${givenNameKana}`,
        })
        .returning()
      const userId = user!.id
      ids.set(login, userId)
      await tx.insert(schema.accounts).values({
        userId,
        providerId: 'credential',
        accountId: String(userId),
        password,
      })
      await tx.insert(schema.memberships).values({ userId, role: 'CLUB_MEMBER' })
      for (const [role, department] of roles) {
        const [found] = department
          ? await tx
              .select()
              .from(schema.departments)
              .where(eq(schema.departments.name, department))
          : []
        await tx
          .insert(schema.memberships)
          .values({ userId, role, departmentId: found?.id ?? null })
      }
      if (guardian) {
        await tx
          .insert(schema.guardianStudents)
          .values({ guardianId: ids.get(guardian)!, studentId: userId })
      }
    }
    return true
  })
}
