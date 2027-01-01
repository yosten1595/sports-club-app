// pnpm db:migrate：MIGRATION_DATABASE_URL の DB に、アプリ用のユーザーを用意してマイグレーションを適用する
import { migrateDatabase } from '../server/db/migrate.ts'
import { appUser } from '../server/db/schema/access.ts'

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

const ownerUrl = process.env.MIGRATION_DATABASE_URL
const appUrl = process.env.DATABASE_URL
if (!ownerUrl || !appUrl) {
  fail(
    'MIGRATION_DATABASE_URL か DATABASE_URL がありません。.env を .env.example に合わせてください。',
  )
}

const { username, password } = new URL(appUrl)
// DB の持ち主のままだと、見られる範囲の決まり（RLS）がかからないので、ここで気づけるようにする
if (username !== appUser.name || !password) {
  fail(`DATABASE_URL は、${appUser.name} とそのパスワードにしてください（.env.example を参照）。`)
}

await migrateDatabase(ownerUrl, decodeURIComponent(password))
console.log('マイグレーションを適用しました。')
