// pnpm db:migrate：MIGRATION_DATABASE_URL の DB に、アプリ用のユーザーを用意してマイグレーションを適用する
import { migrateDatabase } from '../server/db/migrate.ts'
import { appUser, authUser } from '../server/db/schema/access.ts'

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

const ownerUrl = process.env.MIGRATION_DATABASE_URL
if (!ownerUrl) {
  fail('MIGRATION_DATABASE_URL がありません。.env を .env.example に合わせてください。')
}

/** 接続先からパスワードを取り出す。DB の持ち主のままだと RLS がかからないので、ここで気づけるようにする */
function passwordOf(variable: string, expectedUser: string) {
  const value = process.env[variable]
  const url = value ? new URL(value) : undefined
  if (url?.username !== expectedUser || !url.password) {
    fail(`${variable} は、${expectedUser} とそのパスワードにしてください（.env.example を参照）。`)
  }
  return decodeURIComponent(url.password)
}

await migrateDatabase(ownerUrl, {
  appUser: passwordOf('DATABASE_URL', appUser.name),
  authUser: passwordOf('AUTH_DATABASE_URL', authUser.name),
})
console.log('マイグレーションを適用しました。')
