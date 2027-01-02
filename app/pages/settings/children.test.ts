import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { cleanup, screen, waitFor, within } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Membership, Role } from '#shared/roles'
import App from '~/app.vue'

const { profile, list, create, rename, reset } = vi.hoisted(() => ({
  profile: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  rename: vi.fn(),
  reset: vi.fn(),
}))

const withBody = (mock: typeof create) => async (event: H3Event) =>
  mock(await readBody(event), event)
registerEndpoint('/api/me/children', { method: 'GET', handler: () => ({ items: list() }) })
registerEndpoint('/api/me/children', { method: 'POST', handler: withBody(create) })
registerEndpoint('/api/me/children/2', { method: 'PATCH', handler: withBody(rename) })
registerEndpoint('/api/me/children/2/password', { method: 'POST', handler: withBody(reset) })
registerEndpoint('/api/me/profile', (event: H3Event) => profile(undefined, event))

const SAKURA = {
  id: 2,
  familyName: '佐藤',
  givenName: 'さくら',
  familyNameKana: 'さとう',
  givenNameKana: 'さくら',
  name: '佐藤 さくら',
  nameKana: 'さとう さくら',
  email: null,
  loginId: 'sakura01',
  memberships: [{ role: 'STUDENT', departmentId: 1, departmentName: 'サッカー部門' }],
}
const HANA = { ...SAKURA, id: 3, givenName: '花', name: '佐藤 花', loginId: 'hana01' }

const fail =
  (status: number, code: string, message: string) => (_body: unknown, event: H3Event) => {
    setResponseStatus(event, status)
    return { error: { code, message } }
  }

const SOCCER_PARENT: Membership = {
  role: 'GUARDIAN',
  departmentId: 1,
  departmentName: 'サッカー部門',
}

async function open(memberships: Membership[] = [SOCCER_PARENT], hasChildren = false) {
  const roles: Role[] = ['CLUB_MEMBER', ...memberships.map(({ role }) => role)]
  useViewer().value = { name: '佐藤 美穂', roles, isChild: false, hasChildren, memberships }
  await renderSuspended(App, { route: '/settings/children' })
}
const button = (name: string) => screen.findByRole('button', { name })
async function click(name: string) {
  const target = await button(name)
  await waitFor(() => expect(target).toHaveProperty('disabled', false))
  await userEvent.click(target)
}
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
async function type(label: string, text: string) {
  await userEvent.clear(input(label))
  await userEvent.type(input(label), text)
}
const expectClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

beforeEach(() => {
  clearNuxtData()
  for (const mock of [profile, list, create, rename, reset]) mock.mockReset().mockReturnValue(null)
  profile.mockReturnValue({ familyName: '佐藤', familyNameKana: 'さとう' })
  list.mockReturnValue([SAKURA])
})

afterEach(cleanup)

describe('ロールごとの見え方', () => {
  const coach: Membership = { role: 'COACH', departmentId: 1, departmentName: 'サッカー部門' }
  const office: Membership = { role: 'OFFICE', departmentId: null, departmentName: null }

  it.each<[string, Membership[], boolean]>([
    ['保護者', [SOCCER_PARENT], true],
    ['部門なしの会員', [], true],
    ['子のいる指導者', [coach], false],
    ['子のいる事務局', [office], false],
  ])('%s', async (_name, memberships, canCreate) => {
    await open(memberships, true)
    expect(await screen.findByText('sakura01')).toBeTruthy()
    expect(screen.getByText('サッカー部門の生徒')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '＋ 子どものアカウントを作る' }) !== null).toBe(
      canCreate,
    )
  })

  it('メールアドレスのある子には、「パスワードを設定し直す」を出さない', async () => {
    list.mockReturnValue([{ ...SAKURA, email: 'sakura@example.com', loginId: null }])
    await open()
    expect(await screen.findByText('sakura@example.com')).toBeTruthy()
    expect(screen.getByText(/自分で再設定できます/)).toBeTruthy()
    expect(await button('名前を直す')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'パスワードを設定し直す' })).toBeNull()
  })

  it('子がいなければ、作り方を案内する', async () => {
    list.mockReturnValue([])
    await open()
    expect(await screen.findByText(/まだ子どものアカウントはありません/)).toBeTruthy()
  })
})

describe('作る', () => {
  async function fill() {
    await click('＋ 子どものアカウントを作る')
    await type('名', '花')
    await type('めい', 'はな')
    await type('ログイン ID', 'Hana01')
    await type('パスワード', 'password123')
    await type('パスワード（確認）', 'password123')
  }

  it('保護者の姓から始めて作ると、一覧に足して、ログイン ID だけを知らせる', async () => {
    create.mockReturnValue(HANA)
    await open()
    await screen.findByText('sakura01')
    await fill()
    await click('作る')
    const dialog = within(await screen.findByRole('dialog', { name: 'アカウントを作りました' }))
    expect(dialog.getByText('hana01')).toBeTruthy()
    expect(document.body.textContent).not.toContain('password123')
    // 確認のパスワードは送らない
    expect(create.mock.calls.map(([body]) => body)).toEqual([
      {
        familyName: '佐藤',
        givenName: '花',
        familyNameKana: 'さとう',
        givenNameKana: 'はな',
        loginId: 'hana01',
        password: 'password123',
        departmentId: 1,
      },
    ])
    await click('OK')
    await expectClosed()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      expect.stringContaining('佐藤 さくら'),
      expect.stringContaining('佐藤 花'),
    ])
  })

  it('保護者の姓は、読み終わるまで待ち、読めなければ空から始める', async () => {
    let finish = () => {}
    profile.mockImplementation(async (body: unknown, event: H3Event) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return fail(403, 'FORBIDDEN', 'この操作はできません')(body, event)
    })
    await open()
    expect(await button('＋ 子どものアカウントを作る')).toHaveProperty('disabled', true)
    await waitFor(() => expect(profile).toHaveBeenCalled())
    finish()
    await click('＋ 子どものアカウントを作る')
    expect(input('姓').value).toBe('')
  })

  it('所属に選べるのは、保護者として所属している部門と、部門なしだけ', async () => {
    create.mockReturnValue(HANA)
    await open([
      SOCCER_PARENT,
      { role: 'COACH', departmentId: 2, departmentName: '陸上部門' },
      { role: 'GUARDIAN', departmentId: 3, departmentName: 'バスケットボール部門' },
    ])
    await fill()
    expect(
      screen.getAllByRole('radio').map((radio) => radio.parentElement!.textContent.trim()),
    ).toEqual(['サッカー部門の生徒', 'バスケットボール部門の生徒', '部門なし（クラブ会員）'])
    await userEvent.click(input('部門なし（クラブ会員）'))
    await click('作る')
    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0]![0]).toMatchObject({ departmentId: null })
  })

  it('入力の間違いは、送らずに知らせる。空のログイン ID は、文を出さずに枠だけにする', async () => {
    await open()
    await click('＋ 子どものアカウントを作る')
    await type('パスワード', 'password123')
    await type('パスワード（確認）', 'password124')
    await click('作る')
    expect(await screen.findByText('パスワードが一致しません')).toBeTruthy()
    expect(input('ログイン ID').getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByText(/半角英数字で入力してください/)).toBeNull()

    await type('ログイン ID', 'abc')
    await click('作る')
    expect(
      await screen.findByText('ログイン ID は 4〜20 文字の半角英数字で入力してください'),
    ).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  it('使われているログイン ID なら、入力を残して、その欄に戻る', async () => {
    create.mockImplementation(fail(409, 'LOGIN_ID_TAKEN', 'このログイン ID は使われています'))
    await open()
    await fill()
    await click('作る')
    expect(await screen.findByText('このログイン ID は使われています')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(input('ログイン ID')))
    expect(input('パスワード').value).toBe('password123')

    create.mockReset().mockReturnValue(HANA)
    await type('ログイン ID', 'hana02')
    await click('作る')
    expect(await screen.findByRole('dialog', { name: 'アカウントを作りました' })).toBeTruthy()
  })

  it('ほかの理由で作れなければ、入力を残して理由を出す', async () => {
    create.mockImplementation(fail(409, 'DEPARTMENT_CLOSED', 'この部門は閉鎖されています'))
    await open()
    await fill()
    await click('作る')
    expect(await screen.findByText('この部門は閉鎖されています')).toBeTruthy()
    expect(input('名').value).toBe('花')
  })
})

describe('直す', () => {
  it('子の名前を直すと、一覧の名前が変わる', async () => {
    rename.mockReturnValue({ ...SAKURA, givenName: '桜', name: '佐藤 桜' })
    await open()
    await click('名前を直す')
    expect(screen.getByRole('dialog', { name: '佐藤 さくらさんの名前を直す' })).toBeTruthy()
    await type('名', '桜')
    await click('保存')
    await expectClosed()
    expect(rename.mock.calls.map(([body]) => body)).toEqual([
      {
        familyName: '佐藤',
        givenName: '桜',
        familyNameKana: 'さとう',
        givenNameKana: 'さくら',
      },
    ])
    expect(screen.getByText('佐藤 桜')).toBeTruthy()
  })

  it('パスワードを設定し直す', async () => {
    await open()
    await click('パスワードを設定し直す')
    expect(document.activeElement).toBe(input('新しいパスワード'))
    await type('新しいパスワード', 'password456')
    await type('新しいパスワード（確認）', 'password456')
    await click('設定し直す')
    await expectClosed()
    expect(reset.mock.calls.map(([body]) => body)).toEqual([{ password: 'password456' }])
    expect((await screen.findAllByText('パスワードを設定し直しました')).length).toBeGreaterThan(0)
  })

  it('もう自分の子でなければ、理由を出して、一覧を読み直す', async () => {
    rename.mockImplementation(fail(404, 'NOT_FOUND', '見つかりませんでした'))
    await open()
    await click('名前を直す')
    list.mockReturnValue([])
    await click('保存')
    expect(await screen.findByText('見つかりませんでした')).toBeTruthy()
    await click('キャンセル')
    expect(await screen.findByText(/まだ子どものアカウントはありません/)).toBeTruthy()
  })
})
