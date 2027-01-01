import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from './login.vue'

const { reload, answer, club } = vi.hoisted(() => ({
  reload: vi.fn(),
  answer: vi.fn(),
  club: vi.fn(),
}))

// 画面の読み込み直しだけを偽物にする（ほかの移動は本物のまま）
mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? reload(to) : original(to, options),
)
registerEndpoint('/api/auth/login', {
  method: 'POST',
  handler: async (event: H3Event) => answer(await readBody(event), event),
})

registerEndpoint('/api/auth/club', (event: H3Event) => club(event))

const account = () => screen.getByLabelText<HTMLInputElement>('メールアドレス または ログインID')
const password = () => screen.getByLabelText<HTMLInputElement>('パスワード')
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'ログイン' })

async function submit(path = '/login') {
  await renderSuspended(LoginPage, { route: path })
  await userEvent.type(account(), ' parent@example.com ')
  await userEvent.type(password(), 'password123')
  await userEvent.click(button())
}

beforeEach(() => {
  useViewer().value = null
  reload.mockReset()
  answer.mockReset().mockReturnValue(null)
  club.mockReset().mockReturnValue({ name: 'みどり台スポーツクラブ' })
  clearNuxtData()
})

describe('ログイン画面', () => {
  it('題名の下に、クラブの名前を出す', async () => {
    await renderSuspended(LoginPage, { route: '/login' })
    expect(screen.getByText('みどり台スポーツクラブ')).toBeTruthy()
  })

  it('クラブの名前を読めなくても、ログインできる', async () => {
    club.mockImplementation((event: H3Event) => {
      setResponseStatus(event, 500)
      return { error: { code: 'INTERNAL_ERROR', message: 'サーバーの文' } }
    })
    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledWith('/'))
    expect(screen.queryByText('みどり台スポーツクラブ')).toBeNull()
  })

  it('ログインすると、画面を読み込み直してホームを開く', async () => {
    await submit()

    await waitFor(() => expect(reload).toHaveBeenCalledWith('/'))
    expect(answer.mock.calls[0]![0]).toEqual({
      account: 'parent@example.com',
      password: 'password123',
    })
  })

  it.each([
    ['/login?redirect=%2Fcalendar%3Fscope%3Dclub', '/calendar?scope=club'],
    ['/login?redirect=https://evil.example', '/'],
    ['/login?redirect=//evil.example', '/'],
  ])('%s でログインすると %s を開く', async (path, expected) => {
    await submit(path)
    await waitFor(() => expect(reload).toHaveBeenCalledWith(expected))
  })

  it('失敗したら、サーバーの文を出し、入力した ID を残して、もう一度押せる', async () => {
    const message = '回数が多すぎます。1 分ほど待ってからお試しください'
    answer.mockImplementation((_body, event: H3Event) => {
      setResponseStatus(event, 429)
      return { error: { code: 'TOO_MANY_REQUESTS', message } }
    })
    await submit()

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(message))
    expect(account().value.trim()).toBe('parent@example.com')
    expect(button().disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('送っている間は、ボタンを押せない', async () => {
    let finish = () => {}
    answer.mockReturnValue(new Promise<null>((resolve) => (finish = () => resolve(null))))
    await submit()

    await waitFor(() => expect(button().disabled).toBe(true))
    finish()
    await waitFor(() => expect(reload).toHaveBeenCalled())
    // 次の画面に移るまでも、押せないまま
    expect(button().disabled).toBe(true)
    expect(answer).toHaveBeenCalledTimes(1)
  })

  it('空のまま押すと、項目の下に理由を出し、送らない', async () => {
    await renderSuspended(LoginPage, { route: '/login' })
    await userEvent.click(button())

    expect(await screen.findByText('メールアドレスかログイン ID を入力してください')).toBeTruthy()
    expect(screen.getByText('パスワードを入力してください')).toBeTruthy()
    expect(answer).not.toHaveBeenCalled()
  })

  it('パスワードを表示・隠すことができる', async () => {
    await renderSuspended(LoginPage, { route: '/login' })
    expect(password().type).toBe('password')

    await userEvent.click(screen.getByRole('button', { name: 'パスワードを表示' }))
    expect(password().type).toBe('text')
    await userEvent.click(screen.getByRole('button', { name: 'パスワードを隠す' }))
    expect(password().type).toBe('password')
  })

  it('JavaScript が動き出す前に送られても、パスワードが URL に付かない', async () => {
    await renderSuspended(LoginPage, { route: '/login' })
    expect(button().closest('form')!.method).toBe('post')
  })
})
