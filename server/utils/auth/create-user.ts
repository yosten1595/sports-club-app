import { eq } from 'drizzle-orm'
import type { Role } from '../../../shared/roles.ts'
import type { UserTransaction } from '../../db/client.ts'
import {
  accounts,
  guardianStudents,
  memberships,
  roleChangeLogs,
  users,
} from '../../db/schema/index.ts'
import { canBeGuardian } from '../guardian.ts'

interface NewUser {
  user: typeof users.$inferInsert
  passwordHash: string
  /** クラブ会員のほかに付けるロール。なければ CLUB_MEMBER */
  role: Role
  departmentId: number | null
  /** 親子として結び付ける保護者。先に lockGuardian で確かめておく */
  guardianId: number | null
  /** 操作した人。最初の事務局の登録では空 */
  actorId: number | null
}

/**
 * 保護者になれる人かを確かめる。
 * 同時にクラブをやめる処理とすれ違わないよう、行をロックしてから調べる（organization.md 5.3）。
 */
export async function lockGuardian(tx: UserTransaction, guardianId: number): Promise<boolean> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, guardianId)).for('share')
  return canBeGuardian(tx, guardianId)
}

/** 利用者を、パスワード・所属・親子・権限変更の記録と一緒に作り、ID を返す。招待からの登録と、子の作成で使う */
export async function createUser(tx: UserTransaction, input: NewUser): Promise<number> {
  const { passwordHash, role, departmentId, guardianId, actorId } = input
  const [user] = await tx.insert(users).values(input.user).returning({ id: users.id })
  const userId = user!.id
  await tx.insert(accounts).values({
    userId,
    providerId: 'credential',
    accountId: String(userId),
    password: passwordHash,
  })

  const granted: { role: Role; departmentId: number | null }[] = [
    { role: 'CLUB_MEMBER', departmentId: null },
  ]
  if (role !== 'CLUB_MEMBER') granted.push({ role, departmentId })
  await tx.insert(memberships).values(granted.map((membership) => ({ userId, ...membership })))
  await tx.insert(roleChangeLogs).values(
    granted.map((membership) => ({
      actorId,
      targetUserId: userId,
      action: 'GRANT' as const,
      ...membership,
    })),
  )

  if (guardianId !== null) {
    await tx.insert(guardianStudents).values({ guardianId, studentId: userId })
    await tx
      .insert(roleChangeLogs)
      .values({ actorId, targetUserId: userId, action: 'LINK', relatedUserId: guardianId })
  }
  return userId
}
