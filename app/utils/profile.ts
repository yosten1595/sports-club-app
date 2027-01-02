import type { InternalApi } from 'nitropack/types'

/** 設定の画面に出す、自分の情報（GET /api/me/profile） */
export type Profile = InternalApi['/api/me/profile']['get']

export const saveProfile = (body: object): Promise<Profile> =>
  api('/api/me/profile', { method: 'PATCH', body })
