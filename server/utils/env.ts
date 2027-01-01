/** 環境変数を読む。動かすときに読む（ビルドしたものに、秘密の値を埋め込まないため） */
export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} がありません（.env.example を参照）`)
  return value
}
