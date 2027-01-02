import { verifications } from '../../server/db/schema/index.ts'
import { createLink } from '../../server/utils/invitation-link.ts'
import type { TestDatabase } from '../support/database.ts'
import { createMember, PASSWORD } from '../support/factories.ts'
import { expect, heading, open, submitLogin, test } from './fixtures.ts'

const NEW_PASSWORD = 'new-password1'

/** 再設定のリンクを作り、メールのリンクの URL を返す（E2E テストには、メールのサーバーがない） */
async function createResetPath(db: TestDatabase, user: { id: number }) {
  const { token, stored } = createLink(60 * 60 * 1000)
  await db.insert(verifications).values({
    identifier: stored.tokenHash,
    value: String(user.id),
    expiresAt: stored.expiresAt,
  })
  return `/password/reset/${token}`
}

test('ログイン画面から、再設定のメールを頼める', async ({ page, db }) => {
  const { email } = await createMember(db)
  await open(page, '/login')
  await page.getByRole('link', { name: 'パスワードを忘れた方' }).click()
  await expect(heading(page, 'パスワードの再設定')).toBeVisible()

  await page.getByLabel('メールアドレス').fill(email!)
  await page.getByRole('button', { name: '再設定のメールを送る' }).click()
  await expect(page.getByText('登録されているアドレスなら')).toBeVisible()
  await page.getByRole('link', { name: 'ログインへ戻る' }).click()
  await expect(page).toHaveURL('/login')
})

test('別の人がログインしている端末でも、パスワードを変えて、本人としてログインできる', async ({
  page,
  db,
  logInAs,
}) => {
  const user = await createMember(db)
  const path = await createResetPath(db, user)
  await logInAs(await createMember(db))
  const response = await open(page, path)
  // リンクの値を、ほかのサイトにも、描いた HTML の応答を残すところにも渡さない
  expect(response.headers()).toMatchObject({
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
  })
  await expect(page.getByText(user.email!)).toBeVisible()
  await page.getByLabel('新しいパスワード', { exact: true }).fill(NEW_PASSWORD)
  await page.getByLabel('新しいパスワード（確認）').fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'パスワードを変える' }).click()

  await expect(page).toHaveURL('/login')
  await expect(page.getByText('パスワードを変えました', { exact: false }).first()).toBeVisible()
  await submitLogin(page, user.email!, PASSWORD)
  await expect(page.getByText('パスワードが違います')).toBeVisible()
  await submitLogin(page, user.email!, NEW_PASSWORD)
  await expect(page).toHaveURL('/')

  // 使い終わったリンクからは、メールを送り直す画面へ進める
  await open(page, path)
  await expect(page.getByText('このリンクは使えません')).toBeVisible()
  await page.getByRole('link', { name: '再設定のメールを送る' }).click()
  await expect(page).toHaveURL('/password/forgot')
})
