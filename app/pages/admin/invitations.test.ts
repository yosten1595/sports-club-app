import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { cleanup, screen, waitFor, within } from '@testing-library/vue'
import { getQuery, readBody, setResponseStatus, type H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '~/app.vue'

const { move, list, invite, change, search } = vi.hoisted(() => ({
  move: vi.fn(),
  list: vi.fn(),
  invite: vi.fn(),
  change: vi.fn(),
  search: vi.fn(),
}))

mockNuxtImport(
  'navigateTo',
  (original) => (to: string, options?: { external?: boolean }) =>
    options?.external ? move(to) : original(to, options),
)
registerEndpoint('/api/invitations', (event: H3Event) => list(getQuery(event), event))
registerEndpoint('/api/invitations', {
  method: 'POST',
  handler: async (event: H3Event) => invite(await readBody(event), event),
})
for (const action of ['resend', 'revoke']) {
  registerEndpoint(`/api/invitations/1/${action}`, {
    method: 'POST',
    handler: (event: H3Event) => change(action, event),
  })
}
registerEndpoint('/api/departments', () => ({ items: [{ id: 7, name: 'サッカー部門' }] }))
registerEndpoint('/api/users/guardian-candidates', (event: H3Event) => search(getQuery(event).q))

const invitation = (values: Partial<Invitation> = {}): Invitation => ({
  id: 1,
  email: 'kimura@example.com',
  role: 'GUARDIAN',
  departmentId: 7,
  departmentName: 'サッカー部門',
  guardianId: null,
  guardianName: null,
  invitedByName: '中村 恵子',
  registeredUserId: null,
  registeredUserName: null,
  sentAt: '2026-12-31T03:00:00.000Z',
  expiresAt: '2027-01-07T02:37:00.000Z',
  acceptedAt: null,
  revokedAt: null,
  createdAt: '2026-12-31T03:00:00.000Z',
  status: 'PENDING',
  mailFailed: false,
  ...values,
})
const refuse = (event: H3Event, status: number, code: string, message: string) => {
  setResponseStatus(event, status)
  return { error: { code, message } }
}

async function open(items: Invitation[] = [invitation()], path = '/admin/invitations') {
  list.mockReturnValue({ items, nextCursor: null })
  await renderSuspended(App, { route: path })
  await screen.findByText(/招待のリンクは 7 日間使えます/)
}
/** 一覧の行。ダイアログの後ろにあるときも見られるように、役割では探さない */
const rows = () =>
  [...document.querySelectorAll<HTMLElement>('main li')].filter((li) => li.querySelector('h2'))
const emails = () => rows().map((li) => li.querySelector('h2')!.textContent)
const row = (email: string) => rows().find((li) => li.textContent?.includes(email))!
const press = async (name: string, inside = screen.getByRole('dialog')) =>
  userEvent.click(within(inside).getByRole('button', { name }))
/** 絞り込みのリンク先を開く。クリックで移ることは、E2E テストで確かめる */
const follow = (name: string) =>
  useRouter().push(screen.getByRole('link', { name }).getAttribute('href')!)
const dialog = (name: string) => screen.findByRole('dialog', { name })

beforeEach(() => {
  clearNuxtData()
  for (const mock of [move, list, invite, change, search]) mock.mockReset()
  useViewer().value = { roles: ['OFFICE'], isChild: false, hasChildren: false }
})

afterEach(cleanup)

describe('一覧', () => {
  it('状態ごとに、期限・日付・登録した人と、できる操作を出す', async () => {
    const dates = { acceptedAt: '2027-01-01T03:00:00.000Z', revokedAt: '2027-01-02T03:00:00.000Z' }
    await open([
      invitation({ email: 'a@example.com', id: 5, guardianName: '松本 達也' }),
      invitation({ email: 'b@example.com', id: 4, sentAt: null, mailFailed: true }),
      invitation({ email: 'c@example.com', id: 3, status: 'EXPIRED', invitedByName: null }),
      invitation({
        email: 'd@example.com',
        id: 2,
        status: 'ACCEPTED',
        acceptedAt: dates.acceptedAt,
        registeredUserName: '鈴木 一郎',
      }),
      invitation({
        email: 'e@example.com',
        status: 'REVOKED',
        revokedAt: dates.revokedAt,
        role: 'CLUB_MEMBER',
        departmentName: null,
      }),
    ])
    const text = (email: string) => row(email).textContent?.replace(/\s+/g, ' ')
    expect(text('a@example.com')).toContain('サッカー部門の保護者・保護者：松本 達也')
    expect(text('a@example.com')).toMatch(/未登録 1\/7\(木\) 11:37 まで/)
    expect(text('a@example.com')).toContain('招待した人：中村 恵子・2026/12/31')
    expect(text('b@example.com')).toContain('メールを送れませんでした')
    expect(text('c@example.com')).toMatch(/期限切れ 1\/7\(木\) に切れました/)
    expect(text('c@example.com')).toContain('招待した人：管理用のコマンド')
    expect(text('d@example.com')).toMatch(/登録済み 2027\/01\/01・鈴木 一郎/)
    expect(text('e@example.com')).toMatch(/クラブ会員（部門なし）\s*取り消し 2027\/01\/02/)
    const buttons = ['a', 'b', 'c', 'd', 'e'].map(
      (name) => within(row(`${name}@example.com`)).queryAllByRole('button').length,
    )
    expect(buttons).toEqual([2, 2, 2, 0, 0])
  })

  it('絞り込みを押すと、その状態だけを読む', async () => {
    await open()
    list.mockReturnValue({ items: [], nextCursor: null })
    await follow('取り消し')
    expect(await screen.findByText('当てはまる招待はありません')).toBeTruthy()
    expect(list).toHaveBeenLastCalledWith({ status: 'REVOKED' }, expect.anything())
    expect(screen.getByRole('link', { name: '取り消し' }).getAttribute('aria-current')).toBe('true')
  })

  it('続きを読むと下に足し、なくなるとボタンを消す', async () => {
    await open()
    list.mockReturnValue({ items: [invitation({ id: 2 })], nextCursor: '2' })
    await follow('未登録')
    const more = await screen.findByRole('button', { name: '続きを読む' })
    list.mockReturnValue({
      items: [invitation({ id: 1, email: 'old@example.com' })],
      nextCursor: null,
    })
    await userEvent.click(more)
    await waitFor(() => expect(emails()).toEqual(['kimura@example.com', 'old@example.com']))
    expect(list).toHaveBeenLastCalledWith({ status: 'PENDING', cursor: '2' }, expect.anything())
    expect(screen.queryByRole('button', { name: '続きを読む' })).toBeNull()
  })

  it('読めなければ、もう一度読み込める', async () => {
    list.mockImplementation((_query, event) => refuse(event, 500, 'INTERNAL_ERROR', '失敗'))
    await renderSuspended(App, { route: '/admin/invitations' })
    const again = await screen.findByRole('button', { name: 'もう一度読み込む' })
    list.mockReset().mockReturnValue({ items: [invitation()], nextCursor: null })
    await userEvent.click(again)
    await waitFor(() => expect(emails()).toEqual(['kimura@example.com']))
  })
})

describe('再送・取り消し', () => {
  it('確かめてから再送し、新しい期限と結果を出す', async () => {
    change.mockReturnValue(invitation({ expiresAt: '2027-01-09T02:37:00.000Z' }))
    await open()
    await press('再送', row('kimura@example.com'))
    expect((await dialog('招待を再送しますか？')).textContent).toContain(
      '前に送ったリンクは使えなくなります',
    )
    expect(change).not.toHaveBeenCalled()
    await press('再送する')
    await dialog('招待を再送しました')
    expect(change.mock.calls.map(([action]) => action)).toEqual(['resend'])
    expect(row('kimura@example.com').textContent).toContain('1/9(土)')
  })

  it('再送してもメールを送れなければ、送れたとは言わない', async () => {
    change.mockReturnValue(invitation({ sentAt: null, mailFailed: true }))
    await open()
    await press('再送', row('kimura@example.com'))
    await dialog('招待を再送しますか？')
    await press('再送する')
    await dialog('メールを送れませんでした')
  })

  it('取り消すと、絞り込みに合わなくなった行が消える', async () => {
    change.mockReturnValue(null)
    await open(
      [invitation(), invitation({ id: 9, email: 'other@example.com' })],
      '/admin/invitations?status=PENDING',
    )
    await press('取り消す', row('kimura@example.com'))
    await dialog('招待を取り消しますか？')
    await press('取り消す')
    await waitFor(() => expect(emails()).toEqual(['other@example.com']))
    expect(change.mock.calls.map(([action]) => action)).toEqual(['revoke'])
  })

  it('ほかの人が先に登録していたら、理由を出して一覧を読み直す', async () => {
    change.mockImplementation((_action, event) =>
      refuse(event, 409, 'INVITATION_CLOSED', 'サーバーの文'),
    )
    await open()
    await press('取り消す', row('kimura@example.com'))
    await dialog('招待を取り消しますか？')
    list.mockReturnValue({
      items: [invitation({ status: 'ACCEPTED', acceptedAt: '2027-01-01T03:00:00.000Z' })],
      nextCursor: null,
    })
    await press('取り消す')
    expect(await screen.findByText('サーバーの文')).toBeTruthy()
    await press('キャンセル')
    expect(row('kimura@example.com').textContent).toContain('登録済み')
  })

  it('セッションが切れていたら、今の画面に戻れる形でログイン画面に移す', async () => {
    change.mockImplementation((_action, event) =>
      refuse(event, 401, 'UNAUTHORIZED', 'ログインしてください'),
    )
    await open([invitation()], '/admin/invitations?status=PENDING')
    await press('再送', row('kimura@example.com'))
    await dialog('招待を再送しますか？')
    await press('再送する')
    await waitFor(() =>
      expect(move).toHaveBeenCalledWith(
        `/login?redirect=${encodeURIComponent('/admin/invitations?status=PENDING')}`,
      ),
    )
  })
})

describe('招待する', () => {
  const email = () => screen.getByLabelText<HTMLInputElement>('メールアドレス')
  const roles = () =>
    screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent?.trim())
  const picker = () => screen.queryByPlaceholderText('名前・ふりがなで探す')
  async function openModal() {
    await open()
    await userEvent.click(screen.getByRole('button', { name: '＋ 招待する' }))
    await dialog('招待する')
    await screen.findByRole('option', { name: 'サッカー部門' })
  }
  async function pickGuardian() {
    search.mockReturnValue({
      items: [
        {
          id: 3,
          name: '佐藤 美穂',
          nameKana: 'さとう みほ',
          memberships: [
            { role: 'CLUB_MEMBER', departmentName: null },
            { role: 'COACH', departmentName: '陸上部門' },
          ],
        },
      ],
      hasMore: true,
    })
    await userEvent.type(picker()!, 'さとう')
    const person = await screen.findByRole('button', { name: /佐藤 美穂\s*陸上部門の指導者$/ })
    expect(screen.getByText('さらに文字を入れて絞り込んでください')).toBeTruthy()
    await userEvent.click(person)
  }

  it('範囲でロールが変わり、生徒・クラブ会員のときだけ保護者を選べる', async () => {
    await openModal()
    expect(roles()).toEqual(['クラブ会員', '事務局'])
    expect(picker()).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: '事務局' }))
    expect(picker()).toBeNull()

    await userEvent.selectOptions(screen.getByLabelText('範囲'), 'サッカー部門')
    expect(roles()).toEqual(['指導者', '保護者', '生徒'])
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '指導者' }).checked).toBe(true)
    expect(picker()).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: '生徒' }))
    expect(picker()).toBeTruthy()
  })

  it('保護者を選んで招待すると、一覧の先頭に足して結果を出す', async () => {
    invite.mockReturnValue(invitation({ id: 8, email: 'new@example.com', role: 'STUDENT' }))
    await openModal()
    await userEvent.type(email(), 'New@example.com')
    await userEvent.selectOptions(screen.getByLabelText('範囲'), 'サッカー部門')
    await userEvent.click(screen.getByRole('radio', { name: '生徒' }))
    await pickGuardian()
    // 入力の途中では探さず、止まってから 1 回だけ探す
    expect(search.mock.calls).toEqual([['さとう']])
    await press('招待のメールを送る')
    expect((await dialog('招待のメールを送りました')).textContent).toContain(
      'new@example.com に、サッカー部門の生徒としての招待を送りました',
    )
    expect(invite.mock.calls.map(([body]) => body)).toEqual([
      { email: 'new@example.com', departmentId: 7, role: 'STUDENT', guardianId: 3 },
    ])
    expect(emails()).toEqual(['new@example.com', 'kimura@example.com'])
  })

  it('保護者を選んだあとで、選べないロールに変えたら、保護者は送らない', async () => {
    invite.mockReturnValue(invitation({ id: 8 }))
    await openModal()
    await userEvent.type(email(), 'new@example.com')
    await pickGuardian()
    await userEvent.click(screen.getByRole('radio', { name: '事務局' }))
    await press('招待のメールを送る')
    await dialog('招待のメールを送りました')
    expect(invite.mock.calls[0]![0]).toMatchObject({ role: 'OFFICE', guardianId: null })
  })

  it('保護者の文字を入れたまま選んでいなければ、送らない', async () => {
    const wrong = '候補から選んでください'
    search.mockReturnValue({ items: [], hasMore: false })
    await openModal()
    await userEvent.type(picker()!, 'さとう')
    await press('招待のメールを送る')
    expect(await screen.findByText(wrong)).toBeTruthy()
    // 間違いが 2 つあれば、上の欄に移る
    expect(document.activeElement).toBe(email())
    await userEvent.type(email(), 'new@example.com')
    await press('招待のメールを送る')
    await waitFor(() => expect(document.activeElement).toBe(picker()))
    expect(screen.getByText(wrong)).toBeTruthy()
    expect(invite).not.toHaveBeenCalled()

    // 文字を消すか、候補を選ぶと、文が消える
    await userEvent.clear(picker()!)
    await waitFor(() => expect(screen.queryByText(wrong)).toBeNull())
    await userEvent.type(picker()!, 'み')
    await press('招待のメールを送る')
    expect(await screen.findByText(wrong)).toBeTruthy()
    await pickGuardian()
    await waitFor(() => expect(screen.queryByText(wrong)).toBeNull())
  })

  it.each([
    ['空白だけにする', () => userEvent.type(picker()!, '{Backspace} '), 'CLUB_MEMBER'],
    [
      '保護者を選べないロールに変える',
      () => userEvent.click(screen.getByRole('radio', { name: '事務局' })),
      'OFFICE',
    ],
  ])('保護者の文字が残っていても、%sと、保護者なしで送れる', async (_name, change, role) => {
    invite.mockReturnValue(invitation({ id: 8 }))
    search.mockReturnValue({ items: [], hasMore: false })
    await openModal()
    await userEvent.type(email(), 'new@example.com')
    await userEvent.type(picker()!, 'さ')
    await change()
    await press('招待のメールを送る')
    await dialog('招待のメールを送りました')
    expect(invite.mock.calls[0]![0]).toMatchObject({ role, guardianId: null })
  })

  it('アドレスが空なら枠だけ、形が違えば理由を出し、送らない', async () => {
    await openModal()
    await press('招待のメールを送る')
    await waitFor(() => expect(email().getAttribute('aria-invalid')).toBe('true'))
    const wrong = 'メールアドレスの形が正しくありません'
    expect(screen.queryByText(wrong)).toBeNull()
    await userEvent.type(email(), 'abc')
    expect(email().getAttribute('aria-invalid')).toBe('false')
    await press('招待のメールを送る')
    expect(await screen.findByText(wrong)).toBeTruthy()
    expect(invite).not.toHaveBeenCalled()
  })

  it('断られたら、理由を出して入力を残す', async () => {
    invite.mockImplementation((_body, event) =>
      refuse(event, 409, 'INVITATION_EXISTS', '招待中です'),
    )
    await openModal()
    await userEvent.type(email(), 'new@example.com')
    await press('招待のメールを送る')
    expect(await screen.findByText('招待中です')).toBeTruthy()
    expect(email().value).toBe('new@example.com')
  })

  it('何も変えていなければそのまま閉じ、変えていれば確かめてから閉じる', async () => {
    await openModal()
    await press('キャンセル')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await userEvent.click(screen.getByRole('button', { name: '＋ 招待する' }))
    await dialog('招待する')
    await userEvent.type(email(), 'a')
    await press('キャンセル')
    await press('入力に戻る', await dialog('入力した内容を捨てますか？'))
    await waitFor(() => expect(email().value).toBe('a'))
    await press('キャンセル', await dialog('招待する'))
    await press('閉じる', await dialog('入力した内容を捨てますか？'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
