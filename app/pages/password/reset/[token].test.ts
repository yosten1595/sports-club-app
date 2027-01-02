import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResetPage from './[token].vue'

const { move, verify, reset, logout } = vi.hoisted(() => ({
  move: vi.fn(),
  verify: vi.fn(),
  reset: vi.fn(),
  logout: vi.fn(),
}))

mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? move(to) : original(to, options),
)
for (const [path, answer] of [
  ['/api/auth/password-reset/verify', verify],
  ['/api/auth/password-reset', reset],
  ['/api/auth/logout', logout],
] as const) {
  registerEndpoint(path, {
    method: 'POST',
    handler: async (event: H3Event) => answer(await readBody(event), event),
  })
}

const refuse = (status: number, message: string) => (_body: unknown, event: H3Event) => {
  setResponseStatus(event, status)
  return { error: { code: 'CODE', message } }
}
const UNUSABLE = 'このリンクは使えません。もう一度メールを送ってください'

const open = () => renderSuspended(ResetPage, { route: '/password/reset/secret-token' })
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'パスワードを変える' })
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

async function submit(password = 'new-password1', confirm = password) {
  await open()
  await screen.findByText('yamada@example.com')
  await userEvent.type(input('新しいパスワード'), password)
  await userEvent.type(input('新しいパスワード（確認）'), confirm)
  await userEvent.click(button())
}

async function expectUnusable() {
  expect(await screen.findByText(`${UNUSABLE}。`)).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
  const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
  expect(links).toEqual(['/password/forgot', '/login'])
}

beforeEach(() => {
  useViewer().value = null
  clearNuxtData()
  sessionStorage.clear()
  for (const mock of [move, verify, reset, logout]) mock.mockReset().mockReturnValue(null)
  verify.mockReturnValue({ email: 'yamada@example.com' })
})

describe('使えるリンク', () => {
  it('変えると、画面を読み込み直してログイン画面を開く', async () => {
    await submit()
    await waitFor(() => expect(move).toHaveBeenCalledWith('/login'))
    expect(verify.mock.calls.map(([body]) => body)).toEqual([{ token: 'secret-token' }])
    // 確認のパスワードは送らない
    expect(reset.mock.calls.map(([body]) => body)).toEqual([
      { token: 'secret-token', password: 'new-password1' },
    ])
    expect(takeNotice()).toBe('PASSWORD_RESET')
    expect(logout).not.toHaveBeenCalled()
    // 次の画面に移るまで押せない
    expect(button().disabled).toBe(true)
  })

  it.each([
    [
      'short1',
      'short1',
      '新しいパスワード',
      'パスワードは 8 文字以上で、英字と数字を入れてください',
    ],
    ['new-password1', 'new-password2', '新しいパスワード（確認）', 'パスワードが一致しません'],
  ])('%s と %s は送らずに、理由を出す', async (password, confirm, label, reason) => {
    await submit(password, confirm)
    expect(await screen.findByText(reason)).toBeTruthy()
    expect(document.activeElement).toBe(input(label))
    expect(reset).not.toHaveBeenCalled()
  })

  it('送るときに使えなくなっていたら、入力欄を消して理由を出す', async () => {
    reset.mockImplementation(refuse(404, UNUSABLE))
    await submit()
    await expectUnusable()
    expect(move).not.toHaveBeenCalled()
  })

  it('ほかの失敗なら、入力を残して、もう一度押せる', async () => {
    reset.mockImplementation(refuse(500, 'サーバーの文'))
    await submit()
    expect(await screen.findByText('サーバーの文')).toBeTruthy()
    expect(input('新しいパスワード').value).toBe('new-password1')
    expect(button().disabled).toBe(false)
    expect(takeNotice()).toBeNull()
    expect(move).not.toHaveBeenCalled()
  })
})

describe('使えないリンク', () => {
  it('入力欄を出さず、メールを送り直す画面とログイン画面へのリンクを出す', async () => {
    verify.mockImplementation(refuse(404, UNUSABLE))
    await open()
    await expectUnusable()
  })

  it('回数が多すぎるときなどは、もう一度確かめられる', async () => {
    verify.mockImplementationOnce(refuse(429, '回数が多すぎます'))
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'もう一度' }))
    expect(await screen.findByText('yamada@example.com')).toBeTruthy()
  })
})

describe('ログインしたまま開いたとき', () => {
  beforeEach(() => {
    useViewer().value = {
      name: '佐藤 美穂',
      roles: ['CLUB_MEMBER'],
      isChild: false,
      hasChildren: false,
    }
  })

  it.each([
    ['できても', () => null],
    ['できなくても', refuse(500, 'サーバーの文')],
  ])('変えたあとにログアウトし、%sログイン画面を開く', async (_, answer) => {
    logout.mockImplementation(answer)
    await submit()
    await waitFor(() => expect(move).toHaveBeenCalledWith('/login'))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(takeNotice()).toBe('PASSWORD_RESET')
  })

  it('変えられなかったら、ログアウトしない', async () => {
    reset.mockImplementation(refuse(500, 'サーバーの文'))
    await submit()
    await screen.findByText('サーバーの文')
    expect(logout).not.toHaveBeenCalled()
  })
})
