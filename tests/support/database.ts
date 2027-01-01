import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { afterAll, beforeAll, inject } from 'vitest'
import * as schema from '../../server/db/schema/index.ts'
import { APP_USER_PASSWORD, TEMPLATE_DATABASE } from './postgres.ts'

function open(connectionString: string) {
  const pool = new pg.Pool({ connectionString })
  return { pool, db: drizzle(pool, { schema }) }
}

export type TestDatabase = ReturnType<typeof open>['db']

/**
 * テストのファイルごとに、新しい DB を 1 つ作る。ファイルどうしを並べて動かしても、データが混ざらない。
 * - db：DB の持ち主でつなぐ。RLS がかからないので、データの用意と制約の確かめに使う
 * - appUserUrl：アプリと同じ app_user の接続先。RLS の確かめに使う
 */
export function useTestDatabase() {
  const name = `test_${randomUUID().replaceAll('-', '')}`
  let opened: ReturnType<typeof open> | undefined

  const runAsAdmin = async (statement: string) => {
    const client = new pg.Client({ connectionString: inject('postgresUrl') })
    await client.connect()
    try {
      await client.query(statement)
    } finally {
      await client.end()
    }
  }

  beforeAll(async () => {
    await runAsAdmin(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DATABASE}`)
    const url = new URL(inject('postgresUrl'))
    url.pathname = `/${name}`
    opened = open(url.toString())
  })

  afterAll(async () => {
    await opened?.pool.end()
    await runAsAdmin(`DROP DATABASE IF EXISTS ${name}`)
  })

  return {
    get db(): TestDatabase {
      if (!opened) throw new Error('テストの DB は、テストの中で使ってください')
      return opened.db
    },
    get appUserUrl(): string {
      const url = new URL(inject('postgresUrl'))
      url.pathname = `/${name}`
      url.username = schema.appUser.name
      url.password = encodeURIComponent(APP_USER_PASSWORD)
      return url.toString()
    },
  }
}
