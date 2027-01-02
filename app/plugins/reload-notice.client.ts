import { canCreateChild } from '#shared/navigation'

/** 登録・パスワードの再設定のあと、読み込み直した画面に、終わったことを 1 回だけ出す */
export default defineNuxtPlugin((nuxtApp) => {
  const toast = useToast()
  const viewer = useViewer()
  const isChildGuideOpen = useChildGuide()
  nuxtApp.hook('app:mounted', () => {
    // 印は、ログインしていなくても必ず消す。残ると、次にログインした別の人に出てしまう
    const notice = takeNotice()
    const name = viewer.value?.name
    if (notice === 'REGISTERED' && name) {
      toast.add({ title: `登録しました。${name}さん、ようこそ`, close: false })
      isChildGuideOpen.value = canCreateChild(viewer.value!)
    }
    if (notice === 'PASSWORD_RESET') {
      toast.add({
        title: 'パスワードを変えました。新しいパスワードでログインしてください',
        close: false,
      })
    }
  })
})
