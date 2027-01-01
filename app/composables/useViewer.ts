import type { Viewer } from '#shared/navigation'

/** ログイン中の人。ログインしていなければ null。値は、ログインの機能（account）で入れる */
export const useViewer = () => useState<Viewer | null>('viewer', () => null)
