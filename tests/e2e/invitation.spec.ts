import type { Page } from '@playwright/test'
import { createDepartment, createMember, uniqueText } from '../support/factories.ts'
import { expect, heading, open, test } from './fixtures.ts'

const row = (page: Page, email: string) => page.getByRole('listitem').filter({ hasText: email })

// E2E にはメールのサーバーがないので、「メールを送れなかった」招待になる。届いたリンクからの登録は registration.spec.ts
test('事務局が招待し、再送して、取り消せる', async ({ page, db, logInAs }) => {
  const department = await createDepartment(db)
  const givenName = uniqueText()
  const guardian = await createMember(db, { givenName, name: `山田 ${givenName}` }, [
    ['GUARDIAN', department.id],
  ])
  await logInAs(await createMember(db, {}, [['OFFICE']]))
  await open(page, '/admin/invitations')
  await expect(heading(page, '招待')).toBeVisible()

  const email = `${uniqueText()}@example.com`
  await page.getByRole('button', { name: '招待する' }).click()
  const modal = page.getByRole('dialog', { name: '招待する' })
  await expect(modal.getByLabel('メールアドレス')).toBeFocused()
  await modal.getByLabel('メールアドレス').fill(email)
  await modal.getByLabel('範囲').selectOption(department.name)
  await modal.getByRole('radio', { name: '生徒' }).check()
  await modal.getByPlaceholder('名前・ふりがなで探す').fill(guardian.name)
  await modal.getByRole('button', { name: guardian.name }).click()
  await modal.getByRole('button', { name: '招待のメールを送る' }).click()

  const result = page.getByRole('dialog', { name: 'メールを送れませんでした' })
  await result.getByRole('button', { name: '閉じる' }).click()
  await expect(row(page, email)).toContainText(`${department.name}の生徒・保護者：${guardian.name}`)

  await row(page, email).getByRole('button', { name: '再送' }).click()
  await page.getByRole('button', { name: '再送する' }).click()
  await result.getByRole('button', { name: '閉じる' }).click()

  // 絞り込みの中で取り消すと、行が消え、「取り消し」に移る
  await page.getByRole('link', { name: '未登録' }).click()
  await expect(page).toHaveURL('/admin/invitations?status=PENDING')
  await row(page, email).getByRole('button', { name: '取り消す' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '取り消す' }).click()
  await expect(row(page, email)).toHaveCount(0)
  await page.getByRole('link', { name: '取り消し' }).click()
  await expect(row(page, email)).toBeVisible()
})

test('事務局でなければ、招待の一覧は 404 になる', async ({ page, db, logInAs }) => {
  const department = await createDepartment(db)
  await logInAs(await createMember(db, {}, [['COACH', department.id]]))
  expect((await open(page, '/admin/invitations')).status()).toBe(404)
})
