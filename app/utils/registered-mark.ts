const KEY = 'registered'

/** 登録したことを、画面を読み込み直したあとまで覚えておく。同じタブの中だけで、1 回だけ使う */
export const markRegistered = () => sessionStorage.setItem(KEY, '1')

export function takeRegisteredMark(): boolean {
  const isMarked = sessionStorage.getItem(KEY) !== null
  sessionStorage.removeItem(KEY)
  return isMarked
}
