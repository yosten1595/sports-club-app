import { renderSuspended } from '@nuxt/test-utils/runtime'
import { screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import App from './app.vue'

describe('app.vue', () => {
  it('アプリの名前を見出しに出す', async () => {
    await renderSuspended(App)

    expect(screen.getByRole('heading', { level: 1, name: 'スポーツクラブ連絡アプリ' })).toBeTruthy()
  })
})
