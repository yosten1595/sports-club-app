import type { Page } from '@playwright/test'
import { invitations } from '../../server/db/schema/index.ts'
import { createLink } from '../../server/utils/invitation-link.ts'
import type { TestDatabase } from '../support/database.ts'
import { createDepartment, createMember, PASSWORD, uniqueText } from '../support/factories.ts'
import { expect, heading, open, submitLogin, test } from './fixtures.ts'

/** 部門の保護者として招待し、メールのリンクの URL を返す */
async function invite(db: TestDatabase) {
  const department = await createDepartment(db)
  const { token, stored } = createLink()
  const email = `${uniqueText()}@example.com`
  await db
    .insert(invitations)
    .values({ email, role: 'GUARDIAN', departmentId: department.id, ...stored })
  return { email, departmentName: department.name, path: `/invite/${token}` }
}

async function register(page: Page) {
  const values = { 姓: '鈴木', 名: '一郎', せい: 'すずき', めい: 'いちろう' }
  for (const [label, value] of Object.entries(values)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
  await page.getByLabel('パスワード', { exact: true }).fill(PASSWORD)
  await page.getByLabel('パスワード（確認）').fill(PASSWORD)
  await page.getByRole('button', { name: '登録する' }).click()
}

test('招待のリンクから登録すると、ログインしてホームが開き、次からもログインできる', async ({
  page,
  context,
  db,
}) => {
  const { email, departmentName, path } = await invite(db)
  const response = await open(page, path)
  // リンクの値を、ほかのサイトにも、描いた HTML の応答を残すところにも渡さない
  expect(response.headers()).toMatchObject({
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
  })
  await expect(page.getByText(`「${departmentName}の保護者」として`)).toBeVisible()

  await register(page)
  await expect(page).toHaveURL('/')
  await expect(
    page.getByText('登録しました。鈴木 一郎さん、ようこそ', { exact: true }).first(),
  ).toBeVisible()
  // 保護者には、子どものアカウントの案内を出す
  await expect(page.getByText('お子さんのアカウントを作りますか？')).toBeVisible()
  await page.getByRole('button', { name: '作る', exact: true }).click()
  await expect(heading(page, '子どものアカウント')).toBeVisible()
  await expect(page.getByText('まだ子どものアカウントはありません')).toBeVisible()

  // 使い終わったリンクでは、もう登録できない
  await context.clearCookies()
  await open(page, path)
  await expect(page.getByText('この招待は使えません')).toBeVisible()
  await page.getByRole('link', { name: 'ログインへ' }).click()
  await submitLogin(page, email, PASSWORD)
  await expect(heading(page, 'ホーム')).toBeVisible()
})

test('別の人がログインしていたら、ログアウトしてから同じ画面で登録に進む', async ({
  page,
  db,
  logInAs,
}) => {
  const { path } = await invite(db)
  await logInAs(await createMember(db))
  await open(page, path)
  await expect(page.getByText('いまは山田 太郎さんでログインしています')).toBeVisible()

  await page.getByRole('button', { name: 'ログアウトして登録に進む' }).click()
  await expect(heading(page, 'ようこそ')).toBeVisible()
  await expect(page).toHaveURL(path)
})
