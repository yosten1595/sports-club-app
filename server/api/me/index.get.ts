import { eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { clubSettings, users } from '../../db/schema/index.ts'
import { apiError } from '../../utils/api-error.ts'
import { withUser } from '../../utils/db.ts'
import { requireUserId } from '../../utils/require-user.ts'
import { readViewer } from '../../utils/viewer.ts'

/** 自分の名前・所属・子どもかどうか（ACC-05・ACC-06） */
export default defineEventHandler((event) => {
  const userId = requireUserId(event)
  return withUser(userId, async (tx) => {
    const [user] = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.id, userId))
    // ログインの確かめのあとで、クラブをやめた
    if (!user) throw apiError('UNAUTHORIZED')

    const [club] = await tx.select({ name: clubSettings.name }).from(clubSettings)
    return { ...user, ...(await readViewer(tx, userId)), clubName: club?.name ?? null }
  })
})
