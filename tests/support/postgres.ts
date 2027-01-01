import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { TestProject } from 'vitest/node'
import { migrateDatabase } from '../../server/db/migrate.ts'

declare module 'vitest' {
  export interface ProvidedContext {
    /** 使い捨ての PostgreSQL の、管理用の接続先 */
    postgresUrl: string
  }
}

/** マイグレーション済みの、写し元の DB。テストのファイルごとに、ここから写して使う */
export const TEMPLATE_DATABASE = 'app_template'

/** 使い捨ての PostgreSQL の中だけで使う、アプリ用のユーザーのパスワード。記号が入っていても作れることも兼ねて確かめる */
export const APP_PASSWORDS = { appUser: `te'st\\pass`, authUser: `au'th\\pass` }

/** マイグレーション済みの、使い捨ての PostgreSQL を起動する。版は docker-compose.yml と同じにする */
export async function startPostgres() {
  const container = await new PostgreSqlContainer('postgres:19.0')
    .withDatabase(TEMPLATE_DATABASE)
    // 使い捨てなので、電源が切れたときのための書き込みの待ちを省いて速くする
    .withCommand(['postgres', '-c', 'fsync=off'])
    .start()
  await migrateDatabase(container.getConnectionUri(), APP_PASSWORDS)
  return container
}

/** Vitest の全テストの前に 1 回だけ動かす */
export default async function setup(project: TestProject) {
  const container = await startPostgres()

  const url = new URL(container.getConnectionUri())
  url.pathname = '/postgres'
  project.provide('postgresUrl', url.toString())

  return async () => {
    await container.stop()
  }
}
