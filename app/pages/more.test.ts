import { renderSuspended } from '@nuxt/test-utils/runtime'
import { screen, within } from '@testing-library/vue'
import { expect, it } from 'vitest'
import App from '~/app.vue'

/** 画面の真ん中（タブ・左のメニューを除く）にあるリンク */
const links = () =>
  within(screen.getByRole('main'))
    .getAllByRole('link')
    .map((link) => `${link.textContent} ${link.getAttribute('href')}`)

it('保護者には「その他」として、タブにない画面を並べる', async () => {
  useViewer().value = { roles: ['CLUB_MEMBER', 'GUARDIAN'], isChild: false, hasChildren: true }
  await renderSuspended(App, { route: '/more' })

  expect(screen.getByRole('heading', { level: 1, name: 'その他' })).toBeTruthy()
  expect(links()).toEqual([
    '質問・Q&A /qa',
    '連絡先 /contacts',
    '子どものアカウント /settings/children',
    '設定 /settings',
  ])
})

it('事務局には「管理」として、見出しで分けて並べる', async () => {
  useViewer().value = { roles: ['CLUB_MEMBER', 'OFFICE'], isChild: false, hasChildren: false }
  await renderSuspended(App, { route: '/more' })

  expect(screen.getByRole('heading', { level: 1, name: '管理' })).toBeTruthy()
  const main = within(screen.getByRole('main'))
  expect(main.getAllByRole('heading').map((h) => h.textContent?.trim())).toEqual([
    '管理',
    'そのほか',
  ])
  expect(links()).toContain('ユーザー /admin/users')
})
