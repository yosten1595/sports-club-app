import { eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { nameSchema } from '../../../../../shared/validation/name.ts'
import { users } from '../../../../db/schema/index.ts'
import { readChild } from '../../../../utils/children.ts'
import { withUser } from '../../../../utils/db.ts'
import { withFullName } from '../../../../utils/full-name.ts'
import { requireAdult } from '../../../../utils/require-adult.ts'
import { readId, readValidBody } from '../../../../utils/validate.ts'

/** 自分の子の名前・ふりがなを変える（ACC-05） */
export default defineEventHandler(async (event) => {
  const { userId } = await requireAdult(event)
  const childId = readId(event)
  await withUser(userId, (tx) => readChild(tx, userId, childId))
  const names = await readValidBody(event, nameSchema)
  return withUser(userId, async (tx) => {
    await tx.update(users).set(withFullName(names)).where(eq(users.id, childId))
    return readChild(tx, userId, childId)
  })
})
