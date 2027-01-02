import type { InternalApi } from 'nitropack/types'

/** 招待の一覧の 1 件（GET /api/invitations） */
export type Invitation = InternalApi['/api/invitations']['get']['items'][number]
