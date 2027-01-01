import { defineEventHandler } from 'h3'
import { findClubName } from '../../utils/auth/club.ts'

/** ログイン画面に出すクラブの名前（ACC-03）。だれでも見られるので、名前のほかは返さない */
export default defineEventHandler(async () => ({ name: await findClubName() }))
