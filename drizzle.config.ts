import { defineConfig } from 'drizzle-kit'

// pnpm db:generate：テーブルの定義と drizzle/ の差から、マイグレーションの SQL を作る（DB にはつながない）
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema/index.ts',
  out: './drizzle',
})
