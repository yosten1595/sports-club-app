import { eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { canEditPhone } from '../../../shared/navigation.ts'
import { nameFields, nameSchema } from '../../../shared/validation/name.ts'
import { phoneSchema } from '../../../shared/validation/phone.ts'
import { users } from '../../db/schema/index.ts'
import { apiError } from '../../utils/api-error.ts'
import { withUser } from '../../utils/db.ts'
import { readProfile } from '../../utils/profile.ts'
import { requireUserId } from '../../utils/require-user.ts'
import { readValidBody, validate } from '../../utils/validate.ts'
import { readViewer } from '../../utils/viewer.ts'

/**
 * 自分の名前・携帯番号を変える（ACC-05）。送られた組だけを変える。
 * 名前の組は姓・名・ふりがなの 4 つ、携帯番号の組は番号と「載せる」の 2 つで、組の中はすべて要る。
 */
export default defineEventHandler(async (event) => {
  const userId = requireUserId(event)
  const viewer = await withUser(userId, (tx) => readViewer(tx, userId))
  // 子どもの名前は、保護者が直す
  if (viewer.isChild) throw apiError('FORBIDDEN')

  const body = await readValidBody(event, z.looseObject({}, '変える項目がありません'))
  const hasName = Object.keys(nameFields).some((field) => field in body)
  const hasPhone = 'phone' in body || 'phonePublic' in body
  if (hasPhone && !canEditPhone(viewer)) throw apiError('FORBIDDEN')
  if (!hasName && !hasPhone) throw apiError('VALIDATION_ERROR')

  const name = hasName ? validate(body, nameSchema) : undefined
  const phone = hasPhone ? validate(body, phoneSchema) : undefined
  return withUser(userId, async (tx) => {
    await tx
      .update(users)
      .set({
        ...(name && {
          ...name,
          name: `${name.familyName} ${name.givenName}`,
          nameKana: `${name.familyNameKana} ${name.givenNameKana}`,
        }),
        ...phone,
      })
      .where(eq(users.id, userId))
    return readProfile(tx, userId)
  })
})
