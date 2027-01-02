import { defineEventHandler } from 'h3'
import { withUser } from '../../utils/db.ts'
import { readProfile } from '../../utils/profile.ts'
import { requireUserId } from '../../utils/require-user.ts'

/** 設定の画面に出す、自分の情報（ACC-05） */
export default defineEventHandler((event) => {
  const userId = requireUserId(event)
  return withUser(userId, (tx) => readProfile(tx, userId))
})
