import { eq } from 'drizzle-orm'
import { sessions } from '../../server/db/schema/index.ts'
import { createMember } from '../support/factories.ts'
import { expect, heading, open, test } from './fixtures.ts'

const DAY = 24 * 60 * 60 * 1000

test('ログアウトしたあとは、ブラウザの「戻る」でも画面が見えない', async ({
  page,
  db,
  logInAs,
}) => {
  await logInAs(await createMember(db))
  await open(page, '/')
  await open(page, '/settings')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await expect(page).toHaveURL('/login')

  await page.goBack()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('button', { name: 'ログイン' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
})

test('セッションの期限が切れていたら、ログイン画面に移る', async ({ page, db, logInAs }) => {
  const user = await createMember(db)
  await logInAs(user)
  await db
    .update(sessions)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(sessions.userId, user.id))

  await open(page, '/more')
  await expect(page).toHaveURL('/login?redirect=/more')
})

test('使っていれば、延ばした期限がブラウザの Cookie にも届く', async ({
  page,
  context,
  db,
  logInAs,
}) => {
  const user = await createMember(db)
  await logInAs(user)
  // 2 日前にログインした状態にする。DB と Cookie の期限を、同じだけ前にずらす
  await db
    .update(sessions)
    .set({
      expiresAt: new Date(Date.now() + 28 * DAY),
      updatedAt: new Date(Date.now() - 2 * DAY),
    })
    .where(eq(sessions.userId, user.id))
  const [cookie] = await context.cookies()
  await context.addCookies([{ ...cookie!, expires: (Date.now() + 28 * DAY) / 1000 }])

  await open(page, '/')
  await expect(heading(page, 'ホーム')).toBeVisible()
  const [extended] = await context.cookies()
  expect(extended!.expires * 1000).toBeGreaterThan(Date.now() + 29 * DAY)
})
