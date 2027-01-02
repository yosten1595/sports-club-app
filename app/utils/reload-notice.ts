const KEY = 'reload-notice'

/** 画面を読み込み直したあとに出す知らせ。文は plugins/reload-notice.client.ts */
export type ReloadNotice = 'REGISTERED' | 'PASSWORD_RESET'

/** 知らせを、画面を読み込み直したあとまで覚えておく。同じタブの中だけで、1 回だけ使う */
export const markNotice = (notice: ReloadNotice) => sessionStorage.setItem(KEY, notice)

export function takeNotice() {
  const notice = sessionStorage.getItem(KEY) as ReloadNotice | null
  sessionStorage.removeItem(KEY)
  return notice
}
