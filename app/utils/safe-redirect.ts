/**
 * ログインのあとの戻り先。このアプリの中の URL だけを返し、ほかは undefined にする。
 * `?redirect=` はだれでも書けるので、そのまま使うと、偽のサイトへ移すのに使われる（account.md 6 章）。
 */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined
  // ブラウザと同じ読み方をさせて、「/\」や途中のタブなどで外のサイトになるものを見つける
  const base = 'http://app.invalid'
  const url = URL.parse(value, base)
  // 「/.//evil.example」は、読んだあとに「//evil.example」（外のサイト）になる
  if (!url || url.origin !== base || url.pathname.startsWith('//')) return undefined
  return url.pathname + url.search + url.hash
}
