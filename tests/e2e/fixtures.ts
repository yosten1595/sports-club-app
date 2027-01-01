import { test as base, expect, type Page } from '@playwright/test'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from '../../server/db/schema/index.ts'
import type { TestDatabase } from '../support/database.ts'
import { PASSWORD } from '../support/factories.ts'

interface Fixtures {
  /** 画面のエラーと 5xx の見張り。どのテストでも自動で動く */
  watchErrors: undefined
  /** ログイン画面を通らずに、ログインした状態にする */
  logInAs: (user: { email: string | null; loginId: string | null }) => Promise<void>
}

/** E2E テストは、@playwright/test ではなく、この test を使う */
export const test = base.extend<Fixtures, { db: TestDatabase }>({
  /** DB の持ち主でつないだ、使い捨ての DB。データの用意に使う */
  db: [
    // eslint-disable-next-line no-empty-pattern -- Playwright は、1 つ目の引数を { } の形で書かせる
    async ({}, use) => {
      const pool = new pg.Pool({ connectionString: process.env.E2E_DATABASE_URL })
      await use(drizzle(pool, { schema }))
      await pool.end()
    },
    { scope: 'worker' },
  ],

  watchErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('response', (response) => {
        if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`)
      })
      await use(undefined)
      expect(errors).toEqual([])
    },
    { auto: true },
  ],

  logInAs: async ({ page, baseURL }, use) => {
    await use(async ({ email, loginId }) => {
      const response = await page.request.post('/api/auth/login', {
        headers: { origin: baseURL! },
        data: { account: email ?? loginId, password: PASSWORD },
      })
      expect(response.status()).toBe(204)
    })
  },
})

/** 画面の JavaScript が動き出すまで待つ。それより前に押したボタンは、何も起きない */
export const waitForHydration = (page: Page) =>
  page.waitForFunction('window.useNuxtApp?.().isHydrating === false')

/** 画面を URL で開き、操作できるようになるまで待つ */
export async function open(page: Page, path: string) {
  const response = await page.goto(path)
  await waitForHydration(page)
  return response!
}

/** ログイン画面に入れて、ログインのボタンを押す */
export async function submitLogin(page: Page, account: string, password: string) {
  await page.getByLabel('メールアドレス または ログインID').fill(account)
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'ログイン' }).click()
}

export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true })

export { expect }
