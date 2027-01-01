import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import { appUser } from './schema/access.ts'

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url))

/**
 * アプリ用の DB のユーザーを用意し、まだ適用していないマイグレーションを順に適用する。
 * connectionString は DB の持ち主のもの。DB の形を変えるのはこの処理だけ
 */
export async function migrateDatabase(connectionString: string, appUserPassword: string) {
  const client = new pg.Client({ connectionString })
  await client.connect()
  try {
    await prepareAppUser(client, appUserPassword)
    await migrate(drizzle(client), { migrationsFolder })
  } finally {
    await client.end()
  }
}

/** ポリシーと権限の SQL が app_user を名指しするので、マイグレーションの前に作る */
async function prepareAppUser(client: pg.Client, password: string) {
  const found = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [appUser.name])
  if (found.rowCount === 0) await client.query(`CREATE ROLE ${appUser.name}`)
  // ALTER ROLE には $1 の形で値を渡せないので、文字列として安全な形に直して埋め込む
  await client.query(`ALTER ROLE ${appUser.name} LOGIN PASSWORD ${client.escapeLiteral(password)}`)
}
