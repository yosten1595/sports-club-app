import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { cleanup, screen, waitFor, within } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '~/app.vue'

const { club, list, change } = vi.hoisted(() => ({
  club: vi.fn(),
  list: vi.fn(),
  change: vi.fn(),
}))

registerEndpoint('/api/club-settings', (event: H3Event) => club(event))
registerEndpoint('/api/departments', () => ({ items: list() }))
for (const [method, url] of [
  ['PATCH', '/api/club-settings'],
  ['POST', '/api/departments'],
  ['PATCH', '/api/departments/1'],
  ['DELETE', '/api/departments/1'],
] as const) {
  registerEndpoint(url, {
    method,
    handler: async (event: H3Event) => {
      const body = method === 'DELETE' ? undefined : await readBody(event)
      return change(`${method} ${url}`, body, event)
    },
  })
}

const UPDATED_AT = '2027-01-02T03:00:00.000Z'
const NO_USAGE = { memberships: 0, invitations: 0, roleChangeLogs: 0 }
const department = (values: Partial<Department> = {}): Department => ({
  id: 1,
  name: 'サッカー部門',
  representativePhone: '03-1234-5678',
  closedAt: null,
  updatedAt: UPDATED_AT,
  memberCount: 34,
  usage: NO_USAGE,
  ...values,
})
const settings = (values: Partial<ClubSettings> = {}): ClubSettings => ({
  name: 'みどり台スポーツクラブ',
  representativePhone: null,
  updatedAt: UPDATED_AT,
  memberCount: 100,
  noDepartmentCount: 13,
  ...values,
})
/** 次の 1 回だけ、API を断る */
const refuseOnce = (status: number, code: string, message: string) =>
  change.mockImplementationOnce((_request, _body, event: H3Event) => {
    setResponseStatus(event, status)
    return { error: { code, message } }
  })

async function open(path = '/admin/departments') {
  await renderSuspended(App, { route: path })
  await screen.findByRole('heading', { name: '部門' })
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const dialog = (name: string) => screen.findByRole('dialog', { name })
const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const pageText = () => document.querySelector('main')!.textContent!.replace(/\s+/g, ' ')

beforeEach(() => {
  clearNuxtData()
  for (const mock of [club, list, change]) mock.mockReset()
  club.mockReturnValue(settings())
  list.mockReturnValue([department()])
  change.mockReturnValue({})
  useViewer().value = { roles: ['OFFICE'], isChild: false, hasChildren: false }
})
afterEach(cleanup)

describe('見る', () => {
  beforeEach(() => {
    list.mockReturnValue([
      department(),
      department({ id: 2, name: '陸上部門', representativePhone: null, memberCount: 0 }),
      department({ id: 3, name: '卓球部門', memberCount: 12, closedAt: '2026-03-30T15:00:00Z' }),
    ])
  })

  it('クラブの代表番号・人数と、活動中の部門を出す', async () => {
    await open()
    expect(pageText()).toContain('みどり台スポーツクラブ')
    expect(pageText()).toMatch(/代表番号\s*未登録/)
    expect(pageText()).toContain('100 人（うち部門なし 13 人）')
    expect(pageText()).toContain('代表 03-1234-5678・34 人')
    expect(pageText()).toContain('代表 未登録・0 人')
    expect(pageText()).not.toContain('卓球部門')
  })

  it('「閉鎖した部門」のタブには、閉鎖した部門だけを、日本時間の日付で出す', async () => {
    await open('/admin/departments?tab=closed')
    expect(pageText()).toContain('2026/03/31 閉鎖・所属していた人 12 人')
    expect(pageText()).not.toContain('サッカー部門')
    const tab = screen.getByRole('link', { name: '閉鎖した部門' })
    expect(tab.getAttribute('aria-current')).toBe('true')
  })

  it('読み込めなければ、もう一度読み込める', async () => {
    club.mockImplementation((event: H3Event) => {
      setResponseStatus(event, 500)
      return {}
    })
    await renderSuspended(App, { route: '/admin/departments' })
    await screen.findByText('読み込めませんでした')
    club.mockReset().mockReturnValue(settings())
    await press('もう一度読み込む')
    expect(await screen.findByText('サッカー部門')).toBeTruthy()
  })
})

describe('部門を追加する・直す', () => {
  it('追加すると、知らせを出して一覧を読み直す', async () => {
    await open()
    await press('＋ 部門を追加')
    const modal = within(await dialog('部門を追加'))
    expect(modal.queryByRole('button', { name: 'この部門を削除' })).toBeNull()
    await userEvent.type(modal.getByLabelText('部門の名前'), ' 卓球部門')
    await userEvent.type(modal.getByLabelText('代表番号（任意）'), '03-9999-0000')
    change.mockReturnValue(department({ id: 2, name: '卓球部門' }))
    list.mockReturnValue([department(), department({ id: 2, name: '卓球部門' })])
    await press('保存')
    expect(await screen.findByText('卓球部門を追加しました')).toBeTruthy()
    await noDialog()
    expect(await screen.findByRole('heading', { name: '卓球部門' })).toBeTruthy()
    expect(change).toHaveBeenCalledWith(
      'POST /api/departments',
      { name: '卓球部門', representativePhone: '0399990000' },
      expect.anything(),
    )
  })

  it('今の値から直し、開いたときの updatedAt を送る', async () => {
    await open()
    await press('サッカー部門を編集')
    const modal = within(await dialog('部門を直す'))
    const phone = modal.getByLabelText<HTMLInputElement>('代表番号（任意）')
    expect(phone.value).toBe('03-1234-5678')
    await userEvent.clear(phone)
    await press('保存')
    await noDialog()
    expect(change).toHaveBeenCalledWith(
      'PATCH /api/departments/1',
      { name: 'サッカー部門', representativePhone: null, updatedAt: UPDATED_AT },
      expect.anything(),
    )
  })

  it('名前が空なら、文は出さずに枠で知らせ、送らない。電話番号の間違いは文を出す', async () => {
    await open()
    await press('＋ 部門を追加')
    const modal = within(await dialog('部門を追加'))
    await userEvent.type(modal.getByLabelText('代表番号（任意）'), '12')
    await press('保存')
    expect(await modal.findByText('電話番号の形が正しくありません')).toBeTruthy()
    const name = modal.getByLabelText('部門の名前')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(modal.queryByText('部門の名前を 30 文字以内で入力してください')).toBeNull()
    expect(document.activeElement).toBe(name)
    expect(change).not.toHaveBeenCalled()
  })

  it('同じ名前なら、名前の欄の間違いとして出し、直すと消える', async () => {
    await open()
    await press('サッカー部門を編集')
    const modal = within(await dialog('部門を直す'))
    refuseOnce(409, 'DEPARTMENT_NAME_TAKEN', '同じ名前の部門があります')
    await press('保存')
    expect(await modal.findByText('同じ名前の部門があります')).toBeTruthy()
    const name = modal.getByLabelText('部門の名前')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    await userEvent.type(name, '2')
    await waitFor(() => expect(modal.queryByText('同じ名前の部門があります')).toBeNull())
  })

  it('ほかの人が先に変えていたら、文を出して閉じない。閉じると読み直し、次は新しい値から直せる', async () => {
    await open()
    await press('サッカー部門を編集')
    const modal = within(await dialog('部門を直す'))
    refuseOnce(409, 'CONFLICT', 'ほかの人が先に変更しました。読み込み直してください')
    await press('保存')
    expect(await modal.findByText(/ほかの人が先に変更しました/)).toBeTruthy()
    list.mockReturnValue([department({ name: 'フットサル部門', updatedAt: 'new' })])
    await press('キャンセル')
    await userEvent.click(await screen.findByRole('button', { name: 'フットサル部門を編集' }))
    await dialog('部門を直す')
    await press('保存')
    await noDialog()
    expect(change.mock.lastCall![1]).toMatchObject({ name: 'フットサル部門', updatedAt: 'new' })
  })
})

describe('部門を削除する', () => {
  it('使われていない部門は、確かめてから削除する', async () => {
    await open()
    await press('サッカー部門を編集')
    await dialog('部門を直す')
    await press('この部門を削除')
    await dialog('サッカー部門を削除しますか？')
    expect(change).not.toHaveBeenCalled()
    list.mockReturnValue([])
    await press('削除する')
    expect(await screen.findByText('部門はありません')).toBeTruthy()
    await noDialog()
    expect(change).toHaveBeenCalledWith('DELETE /api/departments/1', undefined, expect.anything())
  })

  it.each(['memberships', 'invitations', 'roleChangeLogs'])(
    '%s が 1 件でもあれば押せず、件数を出す',
    async (key) => {
      list.mockReturnValue([department({ usage: { ...NO_USAGE, [key]: 1 } })])
      await open()
      await press('サッカー部門を編集')
      const modal = within(await dialog('部門を直す'))
      const button = modal.getByRole<HTMLButtonElement>('button', { name: 'この部門を削除' })
      expect(button.disabled).toBe(true)
      expect(modal.getByText(/記録が残っているため削除できません/)).toBeTruthy()
    },
  )
})

it('クラブの代表番号を変える。間違いは送らない', async () => {
  await open()
  await press('クラブの代表番号を編集')
  const input = within(await dialog('クラブの代表番号')).getByLabelText('代表番号')
  await userEvent.type(input, '12')
  await press('保存')
  expect(await screen.findByText('電話番号の形が正しくありません')).toBeTruthy()
  expect(change).not.toHaveBeenCalled()

  await userEvent.clear(input)
  await userEvent.type(input, '0312345678')
  club.mockReturnValue(settings({ representativePhone: '03-1234-5678' }))
  await press('保存')
  await noDialog()
  await waitFor(() => expect(pageText()).toMatch(/代表番号\s*03-1234-5678/))
  expect(change).toHaveBeenCalledWith(
    'PATCH /api/club-settings',
    { representativePhone: '0312345678', updatedAt: UPDATED_AT },
    expect.anything(),
  )
})
