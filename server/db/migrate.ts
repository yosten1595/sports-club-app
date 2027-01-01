import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import { appUser, authUser } from './schema/access.ts'

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** アプリが使う DB のユーザーの、パスワード */
export interface AppPasswords {
  /** ふつうの処理用（app_user） */
  appUser: string
  /** ログイン用（app_auth） */
  authUser: string
}

/**
 * アプリ用の DB のユーザーを用意し、まだ適用していないマイグレーションを順に適用する。
 * connectionString は DB の持ち主のもの。DB の形を変えるのはこの処理だけ
 */
export async function migrateDatabase(connectionString: string, passwords: AppPasswords) {
  const client = new pg.Client({ connectionString })
  await client.connect()
  try {
    await prepareUser(client, appUser.name, passwords.appUser)
    await prepareUser(client, authUser.name, passwords.authUser)
    await migrate(drizzle(client), { migrationsFolder })
  } finally {
    await client.end()
  }
}

/** ポリシーと権限の SQL が app_user・app_auth を名指しするので、マイグレーションの前に作る */
async function prepareUser(client: pg.Client, name: string, password: string) {
  const found = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [name])
  if (found.rowCount === 0) await client.query(`CREATE ROLE ${name}`)
  // ALTER ROLE には $1 の形で値を渡せないので、文字列として安全な形に直して埋め込む
  await client.query(`ALTER ROLE ${name} LOGIN PASSWORD ${client.escapeLiteral(password)}`)
}
