import { renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { cleanup, screen, waitFor, within } from '@testing-library/vue'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Viewer } from '#shared/navigation'
import DefaultLayout from './default.vue'

const GUARDIAN: Viewer = {
  roles: ['CLUB_MEMBER', 'GUARDIAN'],
  isChild: false,
  hasChildren: true,
}
const CHILD: Viewer = { roles: ['CLUB_MEMBER', 'STUDENT'], isChild: true, hasChildren: false }

async function open(path: string, viewer: Me | null, title?: string) {
  useViewer().value = viewer
  await renderSuspended(DefaultLayout, { route: path, props: { title } })
}

/** その案内（タブ・メニュー）の中で、選んでいる印が付いているものの名前 */
const selectedIn = (name: 'タブ' | 'メニュー') =>
  within(screen.getByRole('navigation', { name }))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)

// まだ画面のない URL も開けるように、どの URL も受ける仮の画面を足す
beforeAll(() => {
  useRouter().addRoute({ path: '/:path(.*)*', component: { render: () => null } })
})

afterEach(() => {
  useViewer().value = null
})

describe('画面の枠', () => {
  it('ログインしていない人には、画面名だけを出し、メニューもベルも出さない', async () => {
    await open('/login', null, 'エラー')

    expect(screen.getByRole('heading', { level: 1, name: 'エラー' })).toBeTruthy()
    expect(screen.queryAllByRole('navigation')).toEqual([])
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it('タブにある画面では、タブと左のメニューの同じものを選んでいる印にする', async () => {
    await open('/calendar', GUARDIAN)

    expect(selectedIn('タブ')).toEqual(['カレンダー'])
    expect(selectedIn('メニュー')).toEqual(['カレンダー'])
  })

  it('タブにない画面では、タブは「その他」、左のメニューはその画面を選んでいる印にする', async () => {
    await open('/settings/children', GUARDIAN)

    expect(selectedIn('タブ')).toEqual(['その他'])
    expect(selectedIn('メニュー')).toEqual(['子どものアカウント'])
  })

  it('左のメニューには、「その他」の代わりにその中身を出す', async () => {
    await open('/', GUARDIAN)

    const side = within(screen.getByRole('navigation', { name: 'メニュー' }))
    expect(side.queryByRole('link', { name: 'その他' })).toBeNull()
    expect(side.getByRole('link', { name: '連絡先' }).getAttribute('href')).toBe('/contacts')
  })

  it('通知の一覧では、どれも選んでいる印にしない', async () => {
    await open('/notifications', GUARDIAN)
    expect(selectedIn('タブ')).toEqual([])
  })

  it('404 の画面では、渡した画面名を出し、どれも選んでいる印にしない', async () => {
    await open('/calendar', GUARDIAN, 'ページが見つかりません')

    expect(screen.getByRole('heading', { level: 1, name: 'ページが見つかりません' })).toBeTruthy()
    expect(selectedIn('タブ')).toEqual([])
  })

  it('設定の歯車は、子どもにだけ出す', async () => {
    await open('/', CHILD)
    expect(screen.getByRole('link', { name: '設定' }).getAttribute('href')).toBe('/settings')
  })

  it('大人のヘッダーには、ベルだけを出す', async () => {
    await open('/', GUARDIAN)
    const header = within(screen.getByRole('banner'))
    expect(header.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      '通知',
    ])
  })

  it('クラブの名前を、左のメニューに出す', async () => {
    await open('/', { ...GUARDIAN, clubName: 'みどり台スポーツクラブ' })
    const side = within(screen.getByRole('navigation', { name: 'メニュー' }))
    expect(side.getByText('みどり台スポーツクラブ')).toBeTruthy()
  })

  it('「←」は、タブから開く画面には出さず、設定と 404 の画面に出す', async () => {
    const back = () => screen.queryByRole('button', { name: '戻る' })
    await open('/more', GUARDIAN)
    expect(back()).toBeNull()
    cleanup()
    await open('/settings', GUARDIAN)
    expect(back()).toBeTruthy()
    cleanup()
    await open('/more', GUARDIAN, 'ページが見つかりません')
    expect(back()).toBeTruthy()
  })

  it('「←」で前の画面に戻る。前の画面がなければホームを開く', async () => {
    const click = () => userEvent.click(screen.getByRole('button', { name: '戻る' }))
    await open('/more', GUARDIAN)
    await useRouter().push('/settings')
    await click()
    await waitFor(() => expect(useRoute().path).toBe('/more'))

    await useRouter().push('/settings')
    window.history.replaceState({ ...window.history.state, back: null }, '')
    await click()
    await waitFor(() => expect(useRoute().path).toBe('/'))
  })
})
