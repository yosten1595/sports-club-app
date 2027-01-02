/**
 * ログインの要る API を呼ぶ（ボタンを押したときなど）。$fetch と同じ使い方で、セッションが切れていたら
 * ログイン画面に移す。画面を開くときに読むものは useApi を使う。
 */
export const api = $fetch.create({ onResponseError: leaveIfSignedOut }) as typeof $fetch
