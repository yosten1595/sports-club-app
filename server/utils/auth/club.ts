import { clubSettings } from '../../db/schema/index.ts'
import { authDb } from './database.ts'

/** ログインの前に見せるクラブの名前。まだ決めていなければ null。app_auth は、名前のほかの列を読めない */
export async function findClubName(): Promise<string | null> {
  const [club] = await authDb().select({ name: clubSettings.name }).from(clubSettings)
  return club?.name ?? null
}
