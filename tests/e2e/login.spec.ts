import { createMember, PASSWORD } from '../support/factories.ts'
import { expect, heading, open, submitLogin, test, waitForHydration } from './fixtures.ts'

test('ログインすると、はじめに開こうとした画面に戻る', async ({ page, db }) => {
  const user = await createMember(db)
  await open(page, '/settings')
  await expect(page).toHaveURL('/login?redirect=/settings')

  await submitLogin(page, user.email!, PASSWORD)
  await expect(page).toHaveURL('/settings')
  await expect(heading(page, '設定')).toBeVisible()
})

test('パスワードを間違えても、そのままやり直せる', async ({ page, db }) => {
  const user = await createMember(db)
  await open(page, '/login')
  await submitLogin(page, user.email!, 'wrong-password1')
  await expect(page.getByRole('alert')).toContainText('違います')
  await expect(page).toHaveURL('/login')

  await submitLogin(page, user.email!, PASSWORD)
  await expect(page).toHaveURL('/')
})

test('JavaScript が動き出す前に入れた文字が残り、そのままログインできる', async ({ page, db }) => {
  const user = await createMember(db)
  // 通信が遅いときのように、JavaScript が届くのを、文字を入れ終わるまで止める
  const typed = Promise.withResolvers<undefined>()
  await page.route('**/_nuxt/**/*.js', async (route) => {
    await typed.promise
    await route.continue()
  })
  await page.goto('/login', { waitUntil: 'commit' })
  const account = page.getByLabel('メールアドレス または ログインID')
  const password = page.getByLabel('パスワード', { exact: true })
  await account.fill(user.email!)
  await password.fill(PASSWORD)
  typed.resolve(undefined)

  await waitForHydration(page)
  await expect(account).toHaveValue(user.email!)
  await expect(password).toHaveValue(PASSWORD)
  await page.getByRole('button', { name: 'ログイン' }).click()
  await expect(page).toHaveURL('/')
})
