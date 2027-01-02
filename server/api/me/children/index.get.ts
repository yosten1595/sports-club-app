import { defineEventHandler } from 'h3'
import { readChildren } from '../../../utils/children.ts'
import { withUser } from '../../../utils/db.ts'
import { requireAdult } from '../../../utils/require-adult.ts'

/** 自分の子の一覧（ACC-02）。結び付いた子がいなければ空 */
export default defineEventHandler(async (event) => {
  const { userId } = await requireAdult(event)
  return { items: await withUser(userId, (tx) => readChildren(tx, userId)) }
})
