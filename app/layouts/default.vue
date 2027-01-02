<script setup lang="ts">
import { activeMenuPath, menuFor } from '#shared/navigation'

// どの画面でも使う枠（画面設計書 1.4）。範囲の切り替え・未読の数は、使う機能の PR で足す
const props = defineProps<{
  /** 画面名。ふだんは各画面の definePageMeta の title を使い、404 などだけここで渡す */
  title?: string
}>()

const route = useRoute()
const viewer = useViewer()

const title = computed(() => {
  if (props.title) return props.title
  const { title } = route.meta
  return (typeof title === 'function' ? title(viewer.value) : title) ?? ''
})
useHead({ title })
// ログインしていない人には、メニューを出さない
const menu = computed(() => viewer.value && menuFor(viewer.value))
// 404 などの画面は、どのメニューの中でもない
const activePath = computed(() =>
  menu.value && !props.title ? activeMenuPath(menu.value, route.path) : undefined,
)
// 404 などの画面からも戻れるようにする
const hasBack = computed(() => viewer.value && (props.title || route.meta.back))

/** 前の画面に戻る。このアプリの中に前の画面がなければ（URL を直接開いたとき）、ホームを開く */
function goBack() {
  if (window.history.state?.back) useRouter().back()
  else clearError({ redirect: '/' })
}

const iconLink =
  'inline-flex size-11 items-center justify-center rounded-md cursor-pointer hover:bg-primary-100 shrink-0'
</script>

<template>
  <div>
    <SideMenu v-if="menu" :menu="menu" :club-name="viewer?.clubName" :active-path="activePath" />
    <div :class="menu && 'pb-[calc(var(--tabs-height)+1rem)] lg:pb-0 lg:pl-60'">
      <header
        class="sticky top-0 z-10 border-b border-default bg-default pt-[env(safe-area-inset-top)]"
      >
        <div class="flex min-h-[3.4375rem] items-center gap-1 pr-3 pl-2">
          <button v-if="hasBack" type="button" aria-label="戻る" :class="iconLink" @click="goBack">
            <UIcon name="i-lucide-arrow-left" class="size-5" />
          </button>
          <h1 class="flex-1 truncate text-lg font-bold" :class="hasBack ? 'ml-1' : 'ml-3'">
            {{ title }}
          </h1>
          <!-- その画面だけのボタン。使う画面は layout: false にして、<NuxtLayout> を自分で書く -->
          <slot name="actions" />
          <template v-if="viewer">
            <NuxtLink to="/notifications" aria-label="通知" :class="iconLink">
              <UIcon name="i-lucide-bell" class="size-[1.5625rem]" />
            </NuxtLink>
            <NuxtLink v-if="viewer.isChild" to="/settings" aria-label="設定" :class="iconLink">
              <UIcon name="i-lucide-settings" class="size-[1.5625rem]" />
            </NuxtLink>
          </template>
        </div>
      </header>
      <main class="mx-auto max-w-[47.5rem] p-3 lg:max-w-[68.75rem] lg:px-6 lg:py-5">
        <slot />
      </main>
    </div>
    <BottomTabs v-if="menu" :menu="menu" :active-path="activePath" />
  </div>
</template>
