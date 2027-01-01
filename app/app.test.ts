import { renderSuspended } from '@nuxt/test-utils/runtime'
import { screen } from '@testing-library/vue'
import { expect, it } from 'vitest'
import App from './app.vue'

it('ログインしていない人には、メニューを出さず、ログイン画面を出す', async () => {
  useViewer().value = null
  await renderSuspended(App, { route: '/' })

  expect(screen.getByRole('heading', { level: 1, name: 'スポーツクラブ連絡アプリ' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'ログイン' })).toBeTruthy()
  expect(screen.queryAllByRole('navigation')).toEqual([])
})
