import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { cleanup, screen, waitFor, within } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '#shared/roles'
import App from '~/app.vue'

const { reload, logout, read, save } = vi.hoisted(() => ({
  reload: vi.fn(),
  logout: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
}))

mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? reload(to) : original(to, options),
)
registerEndpoint('/api/auth/logout', { method: 'POST', handler: (event: H3Event) => logout(event) })
registerEndpoint('/api/me/profile', {
  method: 'GET',
  handler: (event: H3Event) => read(undefined, event),
})
registerEndpoint('/api/me/profile', {
  method: 'PATCH',
  handler: async (event: H3Event) => save(await readBody(event), event),
})

const PROFILE = {
  familyName: '山田',
  givenName: '健一',
  familyNameKana: 'やまだ',
  givenNameKana: 'けんいち',
  name: '山田 健一',
  nameKana: 'やまだ けんいち',
  email: 'coach@example.com',
  loginId: null,
  phone: '090-2222-0001',
  phonePublic: true,
}
const fail = (_body: unknown, event: H3Event) => {
  setResponseStatus(event, 500)
  return { error: { code: 'INTERNAL_ERROR', message: 'サーバーの文' } }
}

async function open(role: Role = 'COACH') {
  const departmentName = ['OFFICE', 'CLUB_MEMBER'].includes(role) ? null : 'サッカー部門'
  useViewer().value = {
    name: '山田 健一',
    roles: ['CLUB_MEMBER', role],
    isChild: role === 'STUDENT',
    hasChildren: false,
    memberships: [{ role, departmentId: departmentName && 1, departmentName }],
  }
  await renderSuspended(App, { route: '/settings' })
  await screen.findByRole('heading', { name: 'アカウント' })
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
async function type(label: string, text: string) {
  await userEvent.clear(input(label))
  if (text) await userEvent.type(input(label), text)
}
const expectClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

beforeEach(() => {
  clearNuxtData()
  for (const mock of [reload, logout, read, save]) mock.mockReset().mockReturnValue(null)
  read.mockReturnValue(PROFILE)
})

afterEach(cleanup)

describe('ロールごとの見え方', () => {
  it.each<[Role, string, boolean, boolean]>([
    ['OFFICE', '事務局', true, false],
    ['COACH', 'サッカー部門の指導者', true, false],
    ['GUARDIAN', 'サッカー部門の保護者', false, true],
    ['CLUB_MEMBER', '部門なしの会員', false, true],
  ])('%s', async (role, label, hasPhone, hasChildrenLink) => {
    await open(role)
    expect(screen.getByText(label)).toBeTruthy()
    expect(button('名前を直す')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '携帯番号' }) !== null).toBe(hasPhone)
    const main = within(screen.getByRole('main'))
    expect(main.queryByRole('link', { name: '子どものアカウント' }) !== null).toBe(hasChildrenLink)
  })

  it('子どもは見るだけで、ログイン ID を出す', async () => {
    read.mockReturnValue({ ...PROFILE, email: null, loginId: 'sakura01', phone: null })
    await open('STUDENT')
    expect(screen.getByText('sakura01')).toBeTruthy()
    expect(screen.queryByText('メールアドレス')).toBeNull()
    expect(screen.getByText('名前を直すときは、保護者にお願いしてください。')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '名前を直す' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '携帯番号' })).toBeNull()
  })

  it('載せないときに名前が出るのは、指導者だけ', async () => {
    await open('OFFICE')
    await userEvent.click(button('携帯番号を直す'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText('事務局の番号は、会員全員の連絡先に出ます。')).toBeTruthy()
    expect(dialog.queryByText(/名前だけが出ます/)).toBeNull()
  })
})

describe('名前を直す', () => {
  it('今の名前から始めて、保存すると画面の名前が変わる', async () => {
    save.mockReturnValue({ ...PROFILE, givenName: '健二', name: '山田 健二' })
    await open()
    await userEvent.click(button('名前を直す'))
    expect(input('せい').value).toBe('やまだ')
    await type('名', '健二')
    await userEvent.click(button('保存'))
    await expectClosed()
    expect(save.mock.calls.map(([body]) => body)).toEqual([
      {
        familyName: '山田',
        givenName: '健二',
        familyNameKana: 'やまだ',
        givenNameKana: 'けんいち',
      },
    ])
    expect(screen.getByText('山田 健二')).toBeTruthy()
    expect(useViewer().value).toMatchObject({ name: '山田 健二', roles: ['CLUB_MEMBER', 'COACH'] })
    expect((await screen.findAllByText('保存しました')).length).toBeGreaterThan(0)
  })

  it('入力の間違いは、送らずに知らせる', async () => {
    await open()
    await userEvent.click(button('名前を直す'))
    await type('めい', 'ケンイチ')
    await userEvent.click(button('保存'))
    expect(await screen.findByText('ふりがなは、ひらがなで入力をお願いします')).toBeTruthy()
    expect(save).not.toHaveBeenCalled()
  })

  it('保存できなければ、入力を残して理由を出し、もう一度押せる', async () => {
    save.mockImplementation(fail)
    await open()
    await userEvent.click(button('名前を直す'))
    await type('名', '健二')
    await userEvent.click(button('保存'))
    expect(await screen.findByText('サーバーの文')).toBeTruthy()
    expect(input('名').value).toBe('健二')
    expect(button('保存').disabled).toBe(false)

    // 次に入力を間違えたら、前の文は消す
    await type('名', '')
    await userEvent.click(button('保存'))
    await waitFor(() => expect(screen.queryByText('サーバーの文')).toBeNull())
  })
})

describe('携帯番号を直す', () => {
  it('保存できなかったときの文は、次に入力を間違えたら消す', async () => {
    save.mockImplementation(fail)
    await open()
    await userEvent.click(button('携帯番号を直す'))
    await userEvent.click(button('保存'))
    await screen.findByText('サーバーの文')
    await type('携帯番号（任意）', '12345')
    await userEvent.click(button('保存'))
    await waitFor(() => expect(screen.queryByText('サーバーの文')).toBeNull())
  })

  it('今の番号から始めて、保存すると画面の番号が変わる', async () => {
    save.mockReturnValue({ ...PROFILE, phone: null, phonePublic: false })
    await open()
    await userEvent.click(button('携帯番号を直す'))
    expect(input('携帯番号（任意）').value).toBe('090-2222-0001')
    await type('携帯番号（任意）', '')
    await userEvent.click(input('連絡先に載せる'))
    await userEvent.click(button('保存'))
    await expectClosed()
    expect(save.mock.calls.map(([body]) => body)).toEqual([{ phone: null, phonePublic: false }])
    expect(screen.getByText('登録していません')).toBeTruthy()
    expect(screen.getByText('載せない')).toBeTruthy()
  })

  it.each([
    ['', '載せるには携帯番号を入力してください'],
    ['12345', '電話番号の形が正しくありません'],
  ])('「載せる」のまま %j は、送らずに理由を出し、番号の欄に移る', async (phone, reason) => {
    await open()
    await userEvent.click(button('携帯番号を直す'))
    await type('携帯番号（任意）', phone)
    await userEvent.click(button('保存'))
    expect(await screen.findByText(reason)).toBeTruthy()
    expect(document.activeElement).toBe(input('携帯番号（任意）'))
    expect(save).not.toHaveBeenCalled()
  })
})

it('読み込めなければ、もう一度読み込める。ログアウトもできる', async () => {
  read.mockImplementation(fail)
  useViewer().value = { roles: ['CLUB_MEMBER'], isChild: false, hasChildren: false }
  await renderSuspended(App, { route: '/settings' })
  expect(button('ログアウト')).toBeTruthy()
  const retry = await screen.findByRole('button', { name: 'もう一度読み込む' })
  read.mockReturnValue(PROFILE)
  await userEvent.click(retry)
  expect(await screen.findByText('山田 健一')).toBeTruthy()
})

describe('ログアウト', () => {
  it('画面を読み込み直してログイン画面を開く（子どもも）', async () => {
    await open('STUDENT')
    await userEvent.click(button('ログアウト'))
    await waitFor(() => expect(reload).toHaveBeenCalledWith('/login'))
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('失敗したら、ログアウトできていないことを伝え、もう一度押せる', async () => {
    logout.mockImplementation((event: H3Event) => fail(undefined, event))
    await open()
    await userEvent.click(button('ログアウト'))
    expect((await screen.findAllByText('サーバーの文')).length).toBeGreaterThan(0)
    expect(button('ログアウト').disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
