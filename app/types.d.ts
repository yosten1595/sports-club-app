import type { Viewer } from '#shared/navigation'

declare module '#app' {
  interface PageMeta {
    /** ヘッダーに出す画面名。見る人で変わるときは関数にする */
    title?: string | ((viewer: Viewer | null) => string)
    /** ヘッダーの左に「←」（戻る）を出すか。タブから開く画面のほかは出す */
    back?: boolean
    /** ログインしなくても開けるか。書かなければ、ログインが必要（account.md 6 章） */
    public?: boolean
    /** 開いてよい人か。だめなら 404 にする。見た目のためで、本当の制限は API で行う（技術構成書 5.1） */
    allow?: (viewer: Viewer) => boolean
  }
}
