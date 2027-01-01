import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { afterAll, beforeAll, inject } from 'vitest'
import * as schema from '../../server/db/schema/index.ts'
import { APP_PASSWORDS, TEMPLATE_DATABASE } from './postgres.ts'

function open(connectionString: string) {
  const pool = new pg.Pool({ connectionString })
  return { pool, db: drizzle(pool, { schema }) }
}

export type TestDatabase = ReturnType<typeof open>['db']

/**
 * テストのファイルごとに、新しい DB を 1 つ作る。ファイルどうしを並べて動かしても、データが混ざらない。
 * - db：DB の持ち主でつなぐ。RLS がかからないので、データの用意と制約の確かめに使う
 * - appUserUrl：アプリと同じ app_user の接続先。RLS の確かめに使う
 * - authUserUrl：ログイン用の app_auth の接続先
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
    // アプリの処理（withUser など）がつないだままの接続も切る
    await runAsAdmin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
  })

  const urlFor = (user: string, password: string) => {
    const url = new URL(inject('postgresUrl'))
    url.pathname = `/${name}`
    url.username = user
    url.password = encodeURIComponent(password)
    return url.toString()
  }

  return {
    get db(): TestDatabase {
      if (!opened) throw new Error('テストの DB は、テストの中で使ってください')
      return opened.db
    },
    get appUserUrl(): string {
      return urlFor(schema.appUser.name, APP_PASSWORDS.appUser)
    },
    get authUserUrl(): string {
      return urlFor(schema.authUser.name, APP_PASSWORDS.authUser)
    },
  }
}
