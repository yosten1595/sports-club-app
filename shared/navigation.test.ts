import { icons } from '@iconify-json/lucide'
import { describe, expect, it } from 'vitest'
import { activeMenuPath, menuFor, type Viewer } from './navigation.ts'

const viewer = (values: Partial<Viewer> = {}): Viewer => ({
  roles: ['CLUB_MEMBER'],
  isChild: false,
  hasChildren: false,
  ...values,
})

const VIEWERS = {
  事務局: viewer({ roles: ['CLUB_MEMBER', 'OFFICE'] }),
  指導者: viewer({ roles: ['CLUB_MEMBER', 'COACH'] }),
  保護者: viewer({ roles: ['CLUB_MEMBER', 'GUARDIAN'], hasChildren: true }),
  会員: viewer(),
  生徒: viewer({ roles: ['CLUB_MEMBER', 'STUDENT'], isChild: true }),
  子どもの会員: viewer({ isChild: true }),
  指導者で保護者: viewer({ roles: ['CLUB_MEMBER', 'COACH', 'GUARDIAN'], hasChildren: true }),
  事務局で指導者: viewer({ roles: ['CLUB_MEMBER', 'OFFICE', 'COACH'] }),
  子のいる事務局: viewer({ roles: ['CLUB_MEMBER', 'OFFICE'], hasChildren: true }),
  子のいる指導者: viewer({ roles: ['CLUB_MEMBER', 'COACH'], hasChildren: true }),
}
type Person = keyof typeof VIEWERS

const ADMIN =
  '管理：クラブと部門 / 施設 / ユーザー / 招待 / 権限変更の記録 / グループ / 通報 / 送れなかった通知'
const CHILD_TABS = 'ホーム / カレンダー / 連絡 / 連絡先'
const ADULT_TABS = 'ホーム / カレンダー / 連絡 / トーク / その他'
const OFFICE_TABS = '全体の状況 / カレンダー / 連絡 / トーク / 管理'

describe('menuFor', () => {
  // 画面設計書 1.5 の表
  const cases: [Person, tabs: string, more: string[]][] = [
    ['事務局', OFFICE_TABS, [ADMIN, 'そのほか：質問・問い合わせ・Q&A / 連絡先 / 設定']],
    ['指導者', ADULT_TABS, ['質問・Q&A / 連絡先 / 名簿 / 施設 / 設定']],
    ['保護者', ADULT_TABS, ['質問・Q&A / 連絡先 / 子どものアカウント / 設定']],
    [
      '会員',
      'ホーム / カレンダー / 連絡 / その他',
      ['問い合わせ・Q&A / 連絡先 / 子どものアカウント / 設定'],
    ],
    ['生徒', CHILD_TABS, []],
    ['子どもの会員', CHILD_TABS, []],
    [
      '指導者で保護者',
      ADULT_TABS,
      ['質問・Q&A / 連絡先 / 名簿 / 施設 / 子どものアカウント / 設定'],
    ],
    [
      '事務局で指導者',
      OFFICE_TABS,
      [ADMIN, 'そのほか：質問・問い合わせ・Q&A / 連絡先 / 名簿 / 設定'],
    ],
    [
      '子のいる事務局',
      OFFICE_TABS,
      [ADMIN, 'そのほか：質問・問い合わせ・Q&A / 連絡先 / 子どものアカウント / 設定'],
    ],
    [
      '子のいる指導者',
      ADULT_TABS,
      ['質問・Q&A / 連絡先 / 名簿 / 施設 / 子どものアカウント / 設定'],
    ],
  ]

  it.each(cases)('%s', (person, tabs, more) => {
    const menu = menuFor(VIEWERS[person])
    const labels = (items: { label: string }[]) => items.map((item) => item.label).join(' / ')

    expect(labels(menu.tabs)).toBe(tabs)
    expect(
      menu.more.map(({ title, items }) => (title ? `${title}：` : '') + labels(items)),
    ).toEqual(more)
  })

  it('印の名前が、すべて実際にある（間違えると、画面では空白になるだけで気づきにくい）', () => {
    const names = Object.values(VIEWERS).flatMap((v) => {
      const { tabs, more } = menuFor(v)
      return [...tabs, ...more.flatMap((group) => group.items)].map((item) => item.icon)
    })
    const missing = names.filter((name) => {
      const id = name.replace('i-lucide-', '')
      return !(id in icons.icons) && !(id in (icons.aliases ?? {}))
    })
    expect(missing).toEqual([])
  })
})

describe('activeMenuPath', () => {
  const cases: [Person, path: string, expected: string | undefined][] = [
    ['保護者', '/', '/'],
    ['保護者', '/calendar', '/calendar'],
    ['保護者', '/events/3', '/calendar'],
    ['保護者', '/announcements/3', '/announcements'],
    ['保護者', '/questions/3', '/qa'],
    ['保護者', '/settings', '/settings'],
    ['保護者', '/settings/children', '/settings/children'],
    ['保護者', '/more', '/more'],
    ['保護者', '/notifications', undefined],
    // 似た名前の、別の画面
    ['保護者', '/calendar-export', undefined],
    ['事務局', '/admin', '/admin'],
    ['事務局', '/home', '/admin'],
    ['事務局', '/admin/users/3', '/admin/users'],
    // 子どもの設定はヘッダーの歯車から開くので、どのタブも選ばない
    ['生徒', '/settings', undefined],
  ]

  it.each(cases)('%sが %s を開くと %s', (person, path, expected) => {
    expect(activeMenuPath(menuFor(VIEWERS[person]), path)).toBe(expected)
  })
})
