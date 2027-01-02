import { beforeEach, expect, it } from 'vitest'

/** 画面を読み込み直したときと同じように、アプリの準備ができたことを知らせる */
const start = () => useNuxtApp().callHook('app:mounted', useNuxtApp().vueApp)
const titles = () => useState<{ title?: string }[]>('toasts').value.map(({ title }) => title)

beforeEach(() => {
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
