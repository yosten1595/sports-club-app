import type { InternalApi } from 'nitropack/types'

/** 自分の子の 1 人（GET /api/me/children） */
export type Child = InternalApi['/api/me/children']['get']['items'][number]
