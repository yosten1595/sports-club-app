import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import InvitePage from './[token].vue'

const { move, reload, verify, accept, logout } = vi.hoisted(() => ({
  move: vi.fn(),
  reload: vi.fn(),
  verify: vi.fn(),
  accept: vi.fn(),
  logout: vi.fn(),
}))

mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? move(to) : original(to, options),
)
mockNuxtImport('reloadNuxtApp', () => reload)
registerEndpoint('/api/auth/club', () => ({ name: 'みどり台スポーツクラブ' }))
for (const [path, answer] of [
  ['/api/auth/invitations/verify', verify],
  ['/api/auth/invitations/accept', accept],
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
const KANA_ERROR = 'ふりがなは、ひらがなで入力をお願いします'
const UNUSABLE = 'この招待は使えません。事務局にお問い合わせください'

const open = () => renderSuspended(InvitePage, { route: '/invite/secret-token' })
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const noForm = () => expect(screen.queryByRole('button', { name: '登録する' })).toBeNull()

async function fill(values: Record<string, string> = {}) {
  await open()
  await screen.findByText(/として招待されています/)
  const all = {
    姓: '山田',
    名: '花子',
    せい: 'やまだ',
    めい: 'はなこ',
    パスワード: 'password1',
    'パスワード（確認）': 'password1',
    ...values,
  }
  for (const [label, value] of Object.entries(all)) {
    if (value) await userEvent.type(input(label), value)
  }
  await userEvent.click(button('登録する'))
}

beforeEach(() => {
  useViewer().value = null
  clearNuxtData()
  sessionStorage.clear()
  for (const mock of [move, reload, verify, accept, logout]) mock.mockReset()
  verify.mockReturnValue({
    email: 'yamada@example.com',
    role: 'GUARDIAN',
    departmentName: 'サッカー部門',
  })
  accept.mockReturnValue({ loggedIn: true })
  logout.mockReturnValue(null)
})

describe('使える招待', () => {
  it('招待の内容と、変えられないメールアドレスを出す', async () => {
    await open()
    expect(await screen.findByRole('heading', { name: 'ようこそ' })).toBeTruthy()
    expect(
      screen.getByText('みどり台スポーツクラブの「サッカー部門の保護者」として招待されています。'),
    ).toBeTruthy()
    expect(input('メールアドレス').value).toBe('yamada@example.com')
    expect(input('メールアドレス').readOnly).toBe(true)
    expect(verify.mock.calls.map(([body]) => body)).toEqual([{ token: 'secret-token' }])
  })

  it('登録すると、画面を読み込み直してホームを開く', async () => {
    await fill()
    await waitFor(() => expect(move).toHaveBeenCalledWith('/'))
    // 確認のパスワードは送らない
    expect(accept.mock.calls.map(([body]) => body)).toEqual([
      {
        token: 'secret-token',
        familyName: '山田',
        givenName: '花子',
        familyNameKana: 'やまだ',
        givenNameKana: 'はなこ',
        password: 'password1',
      },
    ])
    // 次の画面に移るまで押せない。「ようこそ」は、読み込み直したあとに出す
    expect(button('登録する').disabled).toBe(true)
    expect(takeRegisteredMark()).toBe(true)
  })

  it('登録はできたがログインできなかったら、ログイン画面を開く', async () => {
    accept.mockReturnValue({ loggedIn: false })
    await fill()
    await waitFor(() => expect(move).toHaveBeenCalledWith('/login'))
    expect(takeRegisteredMark()).toBe(false)
  })

  it('入力の間違いは、理由を出して送らず、いちばん上の間違いに移る', async () => {
    await fill({ 名: 'Hanako', せい: 'ヤマダ', 'パスワード（確認）': 'password2' })
    expect(await screen.findByText('パスワードが一致しません')).toBeTruthy()
    expect(screen.getByText('姓・名に使えない文字が入っています')).toBeTruthy()
    expect(screen.getByText(KANA_ERROR)).toBeTruthy()
    expect(document.activeElement).toBe(input('名'))
    expect(accept).not.toHaveBeenCalled()
  })

  it('名前が空なら、文は出さずに枠だけで知らせ、送らない', async () => {
    await fill({ 姓: '', 名: '', せい: '', めい: '' })
    await waitFor(() => expect(document.activeElement).toBe(input('姓')))
    for (const label of ['姓', '名', 'せい', 'めい']) {
      expect(input(label).getAttribute('aria-invalid')).toBe('true')
    }
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([''])
    expect(accept).not.toHaveBeenCalled()
  })

  it('ふりがながひらがなでなければ、欄を離れたときに知らせ、直すと消える', async () => {
    await open()
    await screen.findByText(/として招待されています/)
    await userEvent.type(input('せい'), 'ヤマダ')
    expect(screen.queryByText(KANA_ERROR)).toBeNull()
    await userEvent.tab()
    expect(await screen.findByText(KANA_ERROR)).toBeTruthy()
    // まだ入れていない欄は、間違いにしない
    expect(input('めい').getAttribute('aria-invalid')).toBe('false')

    await userEvent.clear(input('せい'))
    await userEvent.type(input('せい'), 'やまだ')
    await userEvent.tab()
    await waitFor(() => expect(screen.queryByText(KANA_ERROR)).toBeNull())
  })

  it.each([
    [404, UNUSABLE],
    [409, 'このメールアドレスは登録済みです。ログインしてください'],
  ])('登録するときに使えなくなっていたら（%i）、入力欄を消して理由を出す', async (status, text) => {
    accept.mockImplementation(refuse(status, text))
    await fill()
    expect(await screen.findByText(`${text}。`)).toBeTruthy()
    noForm()
    expect(screen.queryByRole('button', { name: 'もう一度' })).toBeNull()
    expect(screen.getByRole('link', { name: 'ログインへ' })).toBeTruthy()
  })

  it('ほかの失敗なら、入力を残して、もう一度押せる', async () => {
    accept.mockImplementation(refuse(500, 'サーバーの文'))
    await fill()
    expect(await screen.findByText('サーバーの文')).toBeTruthy()
    expect(input('姓').value).toBe('山田')
    expect(button('登録する').disabled).toBe(false)
    expect(move).not.toHaveBeenCalled()
  })
})

describe('使えない招待', () => {
  it('入力欄を出さず、サーバーの文とログイン画面へのリンクを出す', async () => {
    verify.mockImplementation(refuse(404, UNUSABLE))
    await open()
    expect(await screen.findByText(`${UNUSABLE}。`)).toBeTruthy()
    noForm()
    expect(screen.queryByRole('button', { name: 'もう一度' })).toBeNull()
    expect(screen.getByRole('link', { name: 'ログインへ' }).getAttribute('href')).toBe('/login')
  })

  it('回数が多すぎるときなどは、もう一度確かめられる', async () => {
    verify.mockImplementationOnce(refuse(429, '回数が多すぎます'))
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'もう一度' }))
    expect(await screen.findByRole('heading', { name: 'ようこそ' })).toBeTruthy()
  })
})

describe('別の人がログインしているとき', () => {
  beforeEach(() => {
    useViewer().value = {
      name: '佐藤 美穂',
      roles: ['CLUB_MEMBER'],
      isChild: false,
      hasChildren: false,
    }
  })

  it('招待を確かめずに案内し、ログアウトすると同じ画面を読み込み直す', async () => {
    await open()
    expect(screen.getByText(/いまは佐藤 美穂さんでログインしています/)).toBeTruthy()
    noForm()
    await userEvent.click(button('ログアウトして登録に進む'))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(logout).toHaveBeenCalledTimes(1)
    expect(verify).not.toHaveBeenCalled()
  })

  it('ログアウトできなければ、そのことを伝える', async () => {
    logout.mockImplementation(refuse(500, 'サーバーの文'))
    await open()
    await userEvent.click(button('ログアウトして登録に進む'))
    expect(await screen.findByText('サーバーの文')).toBeTruthy()
    expect(reload).not.toHaveBeenCalled()
  })
})
