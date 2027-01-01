import type { Role } from '../../shared/roles.ts'
import { createDepartment, createMember, PASSWORD } from '../support/factories.ts'
import { expect, heading, open, submitLogin, test } from './fixtures.ts'

// メニューの中身の組み合わせは shared/navigation.test.ts で確かめる。ここでは、ログインからつながっていることを見る
const PEOPLE: { name: string; role: Role; isChild?: boolean; path: string; title: string }[] = [
  { name: '事務局', role: 'OFFICE', path: '/admin', title: '全体の状況' },
  { name: '保護者', role: 'GUARDIAN', path: '/', title: 'ホーム' },
  { name: '子ども', role: 'STUDENT', isChild: true, path: '/', title: 'ホーム' },
]

for (const { name, role, isChild, path, title } of PEOPLE) {
  test(`${name}がログインすると、その人のホームとメニューが出る`, async ({
    page,
    db,
    isMobile,
  }) => {
    const department = role === 'OFFICE' ? undefined : await createDepartment(db)
    const loginId = `e2e${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`
    const user = await createMember(db, isChild ? { email: null, loginId } : {}, [
      [role, department?.id],
    ])
    await open(page, '/login')
    await submitLogin(page, user.email ?? user.loginId!, PASSWORD)
    await expect(page).toHaveURL(path)
    await expect(heading(page, title)).toBeVisible()

    // スマートフォンは下のタブ、パソコンは左のメニュー。見えるのは片方だけ
    const menu = page.getByRole('navigation')
    await expect(menu).toHaveCount(1)
    await expect(menu).toHaveAccessibleName(isMobile ? 'タブ' : 'メニュー')
    await expect(menu.getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page')
    await expect(menu.getByRole('link', { name: 'トーク' })).toHaveCount(isChild ? 0 : 1)
  })
}

test('メニューから設定を開き、「戻る」で前の画面に戻る', async ({
  page,
  db,
  logInAs,
  isMobile,
}) => {
  await logInAs(await createMember(db))
  await open(page, '/')
  const before = isMobile ? 'その他' : 'ホーム'
  if (isMobile) await page.getByRole('link', { name: 'その他' }).click()
  await expect(heading(page, before)).toBeVisible()

  await page.getByRole('link', { name: '設定', exact: true }).click()
  await expect(heading(page, '設定')).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(heading(page, before)).toBeVisible()
})

test('使えない画面は 404 になり、ホームへ戻れる', async ({ page, db, logInAs }) => {
  await logInAs(await createMember(db))
  const response = await open(page, '/admin')
  expect(response.status()).toBe(404)
  await expect(heading(page, 'ページが見つかりません')).toBeVisible()

  await page.getByRole('link', { name: 'ホームへ戻る' }).click()
  await expect(page).toHaveURL('/')
  await expect(heading(page, 'ホーム')).toBeVisible()
})
