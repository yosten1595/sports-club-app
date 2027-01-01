// E2E テストのサーバー：使い捨ての PostgreSQL と、ビルドしたアプリ（.output/）を動かす。playwright.config.ts が起動する
import { existsSync } from 'node:fs'
import { appUser, authUser } from '../../server/db/schema/access.ts'
import { APP_PASSWORDS, startPostgres } from '../support/postgres.ts'

const app = new URL('../../.output/server/index.mjs', import.meta.url)
if (!existsSync(app)) {
  console.error(
    'ビルドしたアプリがありません。pnpm test:e2e か pnpm build を先に動かしてください。',
  )
  process.exit(1)
}

const container = await startPostgres()
const ownerUrl = container.getConnectionUri()
const urlFor = (user: string, password: string) => {
  const url = new URL(ownerUrl)
  url.username = user
  url.password = encodeURIComponent(password)
  return url.toString()
}

const { hostname, port } = new URL(process.env.APP_URL!)
Object.assign(process.env, {
  HOST: hostname,
  PORT: port,
  DATABASE_URL: urlFor(appUser.name, APP_PASSWORDS.appUser),
  AUTH_DATABASE_URL: urlFor(authUser.name, APP_PASSWORDS.authUser),
  AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e',
})
await import(app.href)

// PostgreSQL は、このプロセスが終わると Testcontainers の見張り役のコンテナが片付ける
console.log(`E2E_DATABASE_URL=${ownerUrl}`)
