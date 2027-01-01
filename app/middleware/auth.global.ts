import { homePath } from '#shared/navigation'

/** どの画面を開くときも、先に通る確かめ（ACC-06。account.md 6 章） */
export default defineNuxtRouteMiddleware((to) => {
  // エラーの画面を描いているとき。ログイン画面に移すと、何が起きたか分からなくなる
  const isFirstDraw = import.meta.server || useNuxtApp().isHydrating
  if (isFirstDraw && useError().value) return

  const viewer = useViewer().value
  if (!viewer) {
    if (to.meta.public) return
    const query = to.fullPath === '/' ? {} : { redirect: to.fullPath }
    return navigateTo({ path: '/login', query })
  }

  const home = homePath(viewer)
  if (to.path === '/login' || (to.path === '/' && home !== '/')) return navigateTo(home)
  if (to.meta.allow && !to.meta.allow(viewer)) {
    return abortNavigation(createError({ statusCode: 404, fatal: true }))
  }
})
