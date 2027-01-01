import { renderSuspended } from '@nuxt/test-utils/runtime'
import { screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { createError } from '#app'
import ErrorPage from './error.vue'

const open = (statusCode: number) =>
  renderSuspended(ErrorPage, {
    props: { error: createError({ statusCode, message: '内部の情報 users.email' }) },
  })

describe('エラーの画面', () => {
  it('404 では「見つかりませんでした」と、ホームへ戻るボタンを出す', async () => {
    await open(404)

    expect(screen.getByRole('heading', { level: 1, name: 'ページが見つかりません' })).toBeTruthy()
    expect(screen.getByText('見つかりませんでした。')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ホームへ戻る' })).toBeTruthy()
  })

  it('ほかのエラーでは、もう一度試せるようにし、エラーの中身は出さない', async () => {
    await open(500)

    expect(screen.getByText('うまくいきませんでした。もう一度お試しください。')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'もう一度' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('内部の情報')
  })
})
