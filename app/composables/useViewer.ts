import type { Viewer } from '#shared/navigation'
import type { Membership } from '#shared/roles'

/** GET /api/me の返すもののうち、画面の枠で使うもの */
export interface Me extends Viewer {
  name?: string
  clubName?: string | null
  memberships?: Membership[]
}

/** ログイン中の人。ログインしていなければ null。値は plugins/viewer.server.ts が入れる */
export const useViewer = () => useState<Me | null>('viewer', () => null)
