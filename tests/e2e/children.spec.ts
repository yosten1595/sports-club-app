import { createDepartment, createMember, PASSWORD, uniqueText } from '../support/factories.ts'
import { expect, heading, open, submitLogin, test } from './fixtures.ts'

test('保護者が子どものアカウントを作ると、その子がログインでき、パスワードを設定し直せる', async ({
  page,
  context,
  db,
  logInAs,
}) => {
  const department = await createDepartment(db)
  const parent = await createMember(db, {}, [['GUARDIAN', department.id]])
  const loginId = uniqueText()
  await logInAs(parent)
  await open(page, '/settings')
  await page.getByRole('main').getByRole('link', { name: '子どものアカウント' }).click()

  await page.getByRole('button', { name: '＋ 子どものアカウントを作る' }).click()
  await expect(page.getByLabel('姓', { exact: true })).toHaveValue('山田')
  await page.getByLabel('名', { exact: true }).fill('花子')
  await page.getByLabel('めい', { exact: true }).fill('はなこ')
  await page.getByLabel('ログイン ID').fill(loginId)
  await page.getByLabel('パスワード', { exact: true }).fill(PASSWORD)
  await page.getByLabel('パスワード（確認）').fill(PASSWORD)
  await page.getByRole('button', { name: '作る', exact: true }).click()
  await expect(page.getByText(`山田 花子さんのログイン ID は ${loginId} です。`)).toBeVisible()
  await page.getByRole('button', { name: 'OK' }).click()
  await expect(page.getByText(`${department.name}の生徒`)).toBeVisible()

  const newPassword = `${PASSWORD}2`
  await page.getByRole('button', { name: 'パスワードを設定し直す' }).click()
  await page.getByLabel('新しいパスワード', { exact: true }).fill(newPassword)
  await page.getByLabel('新しいパスワード（確認）').fill(newPassword)
  await page.getByRole('button', { name: '設定し直す', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  // 子がログインすると、子どもの画面になる
  await context.clearCookies()
  await open(page, '/login')
  await submitLogin(page, loginId, newPassword)
  await expect(heading(page, 'ホーム')).toBeVisible()
  const response = await open(page, '/settings/children')
  expect(response.status()).toBe(404)
})
