import { eq } from 'drizzle-orm'
import type { UserTransaction } from '../db/client.ts'
import { users } from '../db/schema/index.ts'
import { apiError } from './api-error.ts'
import { formatPhone } from './phone.ts'

/** 設定の画面に出す、自分の情報 */
export async function readProfile(tx: UserTransaction, userId: number) {
  const [profile] = await tx
    .select({
      familyName: users.familyName,
      givenName: users.givenName,
      familyNameKana: users.familyNameKana,
      givenNameKana: users.givenNameKana,
      name: users.name,
      nameKana: users.nameKana,
      email: users.email,
      loginId: users.loginId,
      phone: users.phone,
      phonePublic: users.phonePublic,
    })
    .from(users)
    .where(eq(users.id, userId))
  // ログインの確かめのあとで、クラブをやめた
  if (!profile) throw apiError('UNAUTHORIZED')
  return { ...profile, phone: profile.phone && formatPhone(profile.phone) }
}
