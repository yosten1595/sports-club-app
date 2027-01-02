import { beforeEach, expect, it } from 'vitest'
import type { Role } from '#shared/roles'

/** 画面を読み込み直したときと同じように、アプリの準備ができたことを知らせる */
const start = () => useNuxtApp().callHook('app:mounted', useNuxtApp().vueApp)
const titles = () => useState<{ title?: string }[]>('toasts').value.map(({ title }) => title)

beforeEach(() => {
  useChildGuide().value = false
  sessionStorage.clear()
  useState('toasts').value = []
  useViewer().value = {
    name: '山田 花子',
    roles: ['CLUB_MEMBER'],
    isChild: false,
    hasChildren: false,
  }
})

it('登録したあとに 1 回だけ「ようこそ」を出す', async () => {
  await start()
  expect(titles()).toEqual([])

  markNotice('REGISTERED')
  await start()
  await start()
  await expect.poll(titles).toEqual(['登録しました。山田 花子さん、ようこそ'])
})

it.each([
  ['部門なしの会員', ['CLUB_MEMBER'], false, true],
  ['保護者', ['CLUB_MEMBER', 'GUARDIAN'], false, true],
  ['指導者', ['CLUB_MEMBER', 'COACH'], false, false],
  ['事務局', ['CLUB_MEMBER', 'OFFICE'], false, false],
  ['生徒', ['CLUB_MEMBER', 'STUDENT'], true, false],
] satisfies [string, Role[], boolean, boolean][])(
  '登録したあとの子どものアカウントの案内：%s',
  async (_name, roles, isChild, isOpen) => {
    useViewer().value = { ...useViewer().value!, roles, isChild }
    await start()
    expect(useChildGuide().value).toBe(false)
    markNotice('REGISTERED')
    await start()
    expect(useChildGuide().value).toBe(isOpen)
  },
)

it('ログインしていない画面で開いても印を消し、次にログインした別の人には出さない', async () => {
  const viewer = useViewer().value
  markNotice('REGISTERED')
  useViewer().value = null
  await start()

  useViewer().value = viewer
  await start()
  expect(titles()).toEqual([])
})

it('パスワードを変えたあと、ログインしていない画面に 1 回だけ知らせを出す', async () => {
  useViewer().value = null
  markNotice('PASSWORD_RESET')
  await start()
  await start()
  await expect
    .poll(titles)
    .toEqual(['パスワードを変えました。新しいパスワードでログインしてください'])
})
