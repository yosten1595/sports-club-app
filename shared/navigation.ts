import type { Role } from './roles.ts'

/** メニューを決めるのに要る、ログイン中の人のこと */
export interface Viewer {
  /** 持っているロール（閉鎖した部門のものは入れない） */
  roles: readonly Role[]
  /** 子どものアカウントか（生徒か、保護者と結び付いた子） */
  isChild: boolean
  /** 結び付いた子がいるか */
  hasChildren: boolean
}

export interface MenuItem {
  label: string
  to: string
  icon: string
}

export interface MenuGroup {
  /** 見出し。なければ、線だけで分ける */
  title?: string
  items: MenuItem[]
}

export interface Menu {
  /** 下のタブ（スマートフォン）。「その他」のほかは、左のメニューの上にも並べる */
  tabs: MenuItem[]
  /** 「その他」（事務局は「管理」）の中。左のメニューでは、タブの下に並べる */
  more: MenuGroup[]
}

export const MORE_PATH = '/more'

export const isOffice = ({ roles }: Viewer) => roles.includes('OFFICE')

/** 携帯番号を登録して、連絡先に載せられるか（account.md 2 章） */
export const canEditPhone = (viewer: Viewer) => isOffice(viewer) || viewer.roles.includes('COACH')

/** 部門にも事務局にも所属していない会員か。閉鎖した部門だけの人も入る */
const isPlainMember = ({ roles }: Viewer) => roles.every((role) => role === 'CLUB_MEMBER')

/** 子どものアカウントを作れるか。保護者と、部門に所属していない大人（account.md 5.7） */
export const canCreateChild = (viewer: Viewer) =>
  !viewer.isChild && (viewer.roles.includes('GUARDIAN') || isPlainMember(viewer))

/** 子どものアカウントの画面を出すか。作れる人と、結び付いた子がいる人（画面設計書 SCR-41） */
export const canSeeChildren = (viewer: Viewer) =>
  !viewer.isChild && (canCreateChild(viewer) || viewer.hasChildren)

/** アプリを開いたとき・ログインしたときの画面。事務局は「全体の状況」（dashboard.md 5.7） */
export const homePath = (viewer: Viewer) => (isOffice(viewer) ? '/admin' : '/')

const HOME = { label: 'ホーム', to: '/', icon: 'i-lucide-house' }
const DASHBOARD = { label: '全体の状況', to: '/admin', icon: 'i-lucide-chart-column' }
const CALENDAR = { label: 'カレンダー', to: '/calendar', icon: 'i-lucide-calendar' }
const ANNOUNCEMENTS = { label: '連絡', to: '/announcements', icon: 'i-lucide-megaphone' }
const TALK = { label: 'トーク', to: '/talk', icon: 'i-lucide-message-square' }
const CONTACTS = { label: '連絡先', to: '/contacts', icon: 'i-lucide-phone' }
const PLACES = { label: '施設', to: '/places', icon: 'i-lucide-map-pin' }
const ROSTER = { label: '名簿', to: '/roster', icon: 'i-lucide-file-text' }
const CHILDREN = { label: '子どものアカウント', to: '/settings/children', icon: 'i-lucide-user' }
const SETTINGS = { label: '設定', to: '/settings', icon: 'i-lucide-settings' }

const more = (label: string) => ({ label, to: MORE_PATH, icon: 'i-lucide-menu' })
const qa = (label: string) => ({ label, to: '/qa', icon: 'i-lucide-message-circle-question-mark' })

const ADMIN_ITEMS = [
  { label: 'クラブと部門', to: '/admin/departments', icon: 'i-lucide-building-2' },
  PLACES,
  { label: 'ユーザー', to: '/admin/users', icon: 'i-lucide-users' },
  { label: '招待', to: '/admin/invitations', icon: 'i-lucide-mail' },
  { label: '権限変更の記録', to: '/admin/role-logs', icon: 'i-lucide-file-text' },
  { label: 'グループ', to: '/admin/groups', icon: 'i-lucide-message-square' },
  { label: '通報', to: '/admin/reports', icon: 'i-lucide-flag' },
  {
    label: '送れなかった通知',
    to: '/admin/notification-failures',
    icon: 'i-lucide-triangle-alert',
  },
]

/**
 * その人のメニュー（画面設計書 1.5）。2 つ以上のロールを持つ人には、使えるものをすべて出す。
 * 見た目を決めるだけで、権限は守らない。見てよいかは、必ずサーバーと DB で確かめる（技術構成書 5.1）。
 */
export function menuFor(viewer: Viewer): Menu {
  const { roles, isChild } = viewer
  // 子どもは操作が少ないので、タブだけにする。設定はヘッダーの歯車から開く
  if (isChild) return { tabs: [HOME, CALENDAR, ANNOUNCEMENTS, CONTACTS], more: [] }

  const office = isOffice(viewer)
  const isCoach = roles.includes('COACH')
  const isPlain = isPlainMember(viewer)

  const items = [
    qa(office ? '質問・問い合わせ・Q&A' : isPlain ? '問い合わせ・Q&A' : '質問・Q&A'),
    CONTACTS,
    ...(isCoach ? [ROSTER] : []),
    ...(isCoach && !office ? [PLACES] : []), // 事務局は「管理」の中にある
    ...(canSeeChildren(viewer) ? [CHILDREN] : []),
    SETTINGS,
  ]

  if (office) {
    return {
      tabs: [DASHBOARD, CALENDAR, ANNOUNCEMENTS, TALK, more('管理')],
      more: [
        { title: '管理', items: ADMIN_ITEMS },
        { title: 'その他', items },
      ],
    }
  }
  return {
    // 部門に所属していない会員は、トークを使わない
    tabs: [HOME, CALENDAR, ANNOUNCEMENTS, ...(isPlain ? [] : [TALK]), more('その他')],
    more: [{ items }],
  }
}

/** メニューにない画面が、どのメニューの続きか（予定の詳細はカレンダー、など） */
const PARENTS: Record<string, string> = {
  '/home': '/admin',
  '/events': '/calendar',
  '/questions': '/qa',
}

/** 今の画面が入っているメニューの行き先。なければ undefined（通知の一覧など） */
export function activeMenuPath(menu: Menu, path: string): string | undefined {
  const top = `/${path.split('/')[1]}`
  const current = (PARENTS[top] ?? top) + path.slice(top.length)
  return (
    [...menu.tabs, ...menu.more.flatMap((group) => group.items)]
      .map((item) => item.to)
      .filter((to) => current === to || current.startsWith(`${to}/`))
      // /settings/children は「設定」ではなく「子どものアカウント」に、/admin/users は「全体の状況」ではなく
      // 「ユーザー」にするため、いちばん長いものを選ぶ
      .sort((a, b) => b.length - a.length)[0]
  )
}
