// pnpm db:seed：手元の開発用の DB に、デモの人を入れる（パスワードはすべて password123）
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from '../server/db/schema/index.ts'
import { isDevelopmentDatabase, seedDemo } from './demo-data.ts'

const connectionString = process.env.MIGRATION_DATABASE_URL
if (!connectionString || !isDevelopmentDatabase(connectionString)) {
  console.error('手元の開発用の DB（localhost:5435/sports_club）でだけ動かせます。')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString })
try {
  const added = await seedDemo(drizzle(pool, { schema }))
  console.log(added ? 'デモの人を入れました。' : '利用者がもういるので、何もしませんでした。')
} finally {
  await pool.end()
}
