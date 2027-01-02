import type { InternalApi } from 'nitropack/types'

/** 事務局に見せる部門の 1 件（GET /api/departments） */
export type Department = InternalApi['/api/departments']['get']['items'][number]

/** クラブの代表番号と会員の人数（GET /api/club-settings） */
export type ClubSettings = InternalApi['/api/club-settings']['get']
