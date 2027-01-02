/** 招待から登録した人がはじめて画面を開いたときに、「ようこそ」を出す */
export default defineNuxtPlugin((nuxtApp) => {
  const toast = useToast()
  const viewer = useViewer()
  nuxtApp.hook('app:mounted', () => {
    // 印は、ログインしていなくても必ず消す。残ると、次にログインした別の人に出てしまう
    const isRegistered = takeRegisteredMark()
    const name = viewer.value?.name
    if (isRegistered && name) {
      toast.add({ title: `登録しました。${name}さん、ようこそ`, close: false })
    }
  })
})
