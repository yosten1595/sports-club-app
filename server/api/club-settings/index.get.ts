import { defineEventHandler } from 'h3'
import { readClubSettings } from '../../utils/club-settings.ts'
import { withUser } from '../../utils/db.ts'
import { requireOffice } from '../../utils/require-office.ts'

/** クラブの代表番号と、会員の人数（ADM-09） */
export default defineEventHandler(async (event) =>
  withUser(await requireOffice(event), readClubSettings),
)
