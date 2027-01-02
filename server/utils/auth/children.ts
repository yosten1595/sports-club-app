import { hashPassword } from 'better-auth/crypto'
import type { NewChild } from '../../../shared/validation/child.ts'
import { apiError, isRejectedBy } from '../api-error.ts'
import { withFullName } from '../full-name.ts'
import { createUser, lockGuardian } from './create-user.ts'
import { authDb } from './database.ts'
import { changePassword } from './password-reset.ts'

// ここには行ごとの制限（RLS）がかからない。呼ぶ前に、ふつうの処理用のユーザー（withUser）で、
// 子を作れる人か・自分の子かを必ず確かめる（account.md 9 章）

/** 子のアカウントを作り、保護者と結び付けて、子の ID を返す */
export async function createChild(
  guardianId: number,
  { loginId, password, departmentId, ...names }: NewChild,
): Promise<number> {
  // 時間のかかる計算は、行をロックする前に済ませる
  const passwordHash = await hashPassword(password)
  return authDb()
    .transaction(async (tx) => {
      // 確かめたあとで、クラブをやめた・子どものアカウントになった
      if (!(await lockGuardian(tx, guardianId))) throw apiError('FORBIDDEN')
      return createUser(tx, {
        user: { ...withFullName(names), loginId },
        passwordHash,
        role: departmentId === null ? 'CLUB_MEMBER' : 'STUDENT',
        departmentId,
        guardianId,
        actorId: guardianId,
      })
    })
    .catch((error: unknown) => {
      // 同時に 2 人が同じ ID を選んでも 1 人だけになるよう、DB の制約だけで見分ける
      if (isRejectedBy(error, 'users_login_id_unique')) throw apiError('LOGIN_ID_TAKEN')
      throw error
    })
}

/** 子のパスワードを変えて、その子のログインをすべての端末で切る */
export async function resetChildPassword(childId: number, password: string): Promise<void> {
  const passwordHash = await hashPassword(password)
  await authDb().transaction((tx) => changePassword(tx, childId, passwordHash))
}
