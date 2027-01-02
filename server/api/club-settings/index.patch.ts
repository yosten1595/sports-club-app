import { eq } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { clubSettingsSchema } from '../../../shared/validation/department.ts'
import { clubSettings } from '../../db/schema/index.ts'
import { apiError } from '../../utils/api-error.ts'
import { readClubSettings } from '../../utils/club-settings.ts'
import { withUser } from '../../utils/db.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidBody, versionFields } from '../../utils/validate.ts'

const bodySchema = clubSettingsSchema.extend(versionFields)

/** クラブの代表番号を変える（ADM-09） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const { updatedAt, ...input } = await readValidBody(event, bodySchema)
  return withUser(userId, async (tx) => {
    const changed = await tx
      .update(clubSettings)
      .set(input)
      .where(eq(clubSettings.updatedAt, updatedAt))
      .returning({ id: clubSettings.id })
    if (!changed.length) throw apiError('CONFLICT')
    return readClubSettings(tx)
  })
})
