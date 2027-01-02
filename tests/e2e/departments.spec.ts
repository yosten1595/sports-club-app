import { clubSettings } from '../../server/db/schema/index.ts'
import { createMember, uniqueText } from '../support/factories.ts'
import { expect, open, test } from './fixtures.ts'

test('事務局が部門を作り、名前を直し、作り間違いとして消せる', async ({ page, db, logInAs }) => {
  await db.insert(clubSettings).values({ name: 'みどり台スポーツクラブ' }).onConflictDoNothing()
  await logInAs(await createMember(db, {}, [['OFFICE']]))
  const name = `部門 ${uniqueText()}`
  await open(page, '/admin/departments')

  await page.getByRole('button', { name: '＋ 部門を追加' }).click()
  await page.getByLabel('部門の名前').fill(name)
  await page.getByLabel('代表番号（任意）').fill('0312345678')
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText(`${name}を追加しました`, { exact: true })).toBeVisible()
  // お知らせ（トースト）も listitem なので、本文の中だけを探す
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: name }),
  ).toContainText('03-1234-5678')

  await page.getByRole('button', { name: `${name}を編集` }).click()
  await page.getByLabel('部門の名前').fill(`${name} 2`)
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('link', { name: '閉鎖した部門' }).click()
  await expect(page).toHaveURL(/tab=closed/)
  await expect(page.getByRole('heading', { name: `${name} 2` })).toBeHidden()
  await page.getByRole('link', { name: '活動中' }).click()

  await page.getByRole('button', { name: `${name} 2を編集` }).click()
  await page.getByRole('button', { name: 'この部門を削除' }).click()
  await page.getByRole('button', { name: '削除する' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('heading', { name: `${name} 2` })).toBeHidden()
})
