import { createDepartment, createMember } from '../support/factories.ts'
import { expect, open, test } from './fixtures.ts'

test('指導者が、設定で名前と携帯番号を直すと、開き直しても残っている', async ({
  page,
  db,
  logInAs,
}) => {
  const department = await createDepartment(db)
  await logInAs(await createMember(db, {}, [['COACH', department.id]]))
  await open(page, '/settings')
  await expect(page.getByText(`${department.name}の指導者`)).toBeVisible()

  await page.getByRole('button', { name: '名前を直す' }).click()
  await page.getByLabel('名', { exact: true }).fill('花子')
  await page.getByLabel('めい', { exact: true }).fill('はなこ')
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('button', { name: '携帯番号を直す' }).click()
  await page.getByLabel('携帯番号（任意）').fill('0466123456')
  await page.getByLabel('連絡先に載せる').check()
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await open(page, '/settings')
  await expect(page.getByText('山田 花子', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('やまだ はなこ')).toBeVisible()
  await expect(page.getByText('0466-12-3456')).toBeVisible()
  await expect(page.getByText('載せる', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '携帯番号を直す' }).click()
  await page.getByLabel('携帯番号（任意）').fill('')
  await page.getByLabel('連絡先に載せる').uncheck()
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText('登録していません')).toBeVisible()
})
