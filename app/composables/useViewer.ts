import type { Viewer } from '#shared/navigation'

/** ログイン中の人。ログインしていなければ null。値は plugins/viewer.server.ts が入れる */
export const useViewer = () => useState<Viewer | null>('viewer', () => null)
