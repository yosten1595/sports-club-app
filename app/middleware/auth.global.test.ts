import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Viewer } from '#shared/navigation'

const VIEWERS = {
  未ログイン: null,
  事務局: { roles: ['CLUB_MEMBER', 'OFFICE'], isChild: false, hasChildren: false },
  子のいる事務局: { roles: ['CLUB_MEMBER', 'OFFICE'], isChild: false, hasChildren: true },
  会員: { roles: ['CLUB_MEMBER'], isChild: false, hasChildren: false },
  保護者: { roles: ['CLUB_MEMBER', 'GUARDIAN'], isChild: false, hasChildren: true },
  生徒: { roles: ['CLUB_MEMBER', 'STUDENT'], isChild: true, hasChildren: false },
} satisfies Record<string, Viewer | null>
type Person = keyof typeof VIEWERS

/** その人が URL を開いたあとの、URL とエラーのステータス */
async function visit(person: Person, path: string) {
  useViewer().value = VIEWERS[person]
  await useRouter()
    .push(path)
    .catch(() => {})
  return useError().value?.statusCode ?? useRoute().fullPath
}

beforeAll(() => {
  // どの確かめにも使わない画面から始める
  useRouter().addRoute({
    path: '/start',
    component: { render: () => null },
    meta: { public: true },
  })
  // まだ画面のない URL
  useRouter().addRoute({ path: '/calendar', component: { render: () => null } })
})
beforeEach(async () => {
  useViewer().value = null
  await useRouter().push('/start')
})
afterEach(() => clearError())

describe('画面を開く前の確かめ', () => {
  const cases: [Person, path: string, expected: string | number][] = [
    ['未ログイン', '/', '/login'],
    ['未ログイン', '/login', '/login'],
    ['未ログイン', '/calendar?scope=club&day=1', '/login?redirect=/calendar?scope=club%26day=1'],
    ['未ログイン', '/admin', '/login?redirect=/admin'],
    // ログイン済みなら、ログイン画面ではなくホームを開く。事務局のホームは全体の状況
    ['保護者', '/login', '/'],
    ['生徒', '/login?redirect=/calendar', '/'],
    ['事務局', '/login', '/admin'],
    ['事務局', '/', '/admin'],
    ['保護者', '/', '/'],
    ['保護者', '/calendar', '/calendar'],
    // ロールで使えない画面は 404
    ['事務局', '/admin', '/admin'],
    ['保護者', '/admin', 404],
    ['生徒', '/admin', 404],
    ['事務局', '/admin/departments', '/admin/departments'],
    ['保護者', '/admin/departments', 404],
    ['保護者', '/more', '/more'],
    ['生徒', '/more', 404],
    ['生徒', '/settings', '/settings'],
    // 子どものアカウントは、作れる人と、子のいる人だけ
    ['会員', '/settings/children', '/settings/children'],
    ['保護者', '/settings/children', '/settings/children'],
    ['子のいる事務局', '/settings/children', '/settings/children'],
    ['事務局', '/settings/children', 404],
    ['生徒', '/settings/children', 404],
  ]

  it.each(cases)('%sが %s を開くと %s', async (person, path, expected) => {
    expect(await visit(person, path)).toBe(expected)
  })

  it('ログイン画面に持たせた元の URL は、読み戻すと元のまま', async () => {
    await visit('未ログイン', '/calendar?scope=club&day=1#memo')
    expect(useRoute().query.redirect).toBe('/calendar?scope=club&day=1#memo')
  })
})
