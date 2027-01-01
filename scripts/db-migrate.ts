// pnpm db:migrate：DATABASE_URL の DB に、マイグレーションを適用する
import { migrateDatabase } from '../server/db/migrate.ts'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL がありません。.env.example を .env にコピーしてください。')
  process.exit(1)
}

await migrateDatabase(url)
console.log('マイグレーションを適用しました。')
