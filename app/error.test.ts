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
  it('404 では、見つからないことと、ホームへ戻るリンクを出す', async () => {
    await open(404)

    expect(screen.getByRole('heading', { level: 1, name: 'ページが見つかりません' })).toBeTruthy()
    expect(screen.getByText('ページが見つかりません。')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'ホームへ戻る' }).getAttribute('href')).toBe('/')
  })

  it('ほかのエラーでは、もう一度試せるようにし、エラーの中身は出さない', async () => {
    await open(500)

    expect(screen.getByText('うまくいきませんでした。もう一度お試しください。')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'もう一度' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('内部の情報')
  })
})
