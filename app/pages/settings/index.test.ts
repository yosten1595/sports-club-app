import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/vue'
import { setResponseStatus, type H3Event } from 'h3'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '~/app.vue'

const { reload, answer } = vi.hoisted(() => ({ reload: vi.fn(), answer: vi.fn() }))

mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? reload(to) : original(to, options),
)
registerEndpoint('/api/auth/logout', { method: 'POST', handler: (event: H3Event) => answer(event) })

beforeEach(async () => {
  reload.mockReset()
  answer.mockReset().mockReturnValue(null)
  // 子どもも、ここからログアウトする
  useViewer().value = { roles: ['CLUB_MEMBER', 'STUDENT'], isChild: true, hasChildren: false }
  await renderSuspended(App, { route: '/settings' })
})

it('ログアウトすると、画面を読み込み直してログイン画面を開く', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'ログアウト' }))

  await waitFor(() => expect(reload).toHaveBeenCalledWith('/login'))
  expect(answer).toHaveBeenCalledTimes(1)
})

it('失敗したら、ログアウトできていないことを伝え、もう一度押せる', async () => {
  answer.mockImplementation((event: H3Event) => {
    setResponseStatus(event, 500)
    return { error: { code: 'INTERNAL_ERROR', message: 'サーバーの文' } }
  })
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'ログアウト' })
  await userEvent.click(button)

  expect((await screen.findAllByText('サーバーの文')).length).toBeGreaterThan(0)
  expect(button.disabled).toBe(false)
  expect(reload).not.toHaveBeenCalled()
})
