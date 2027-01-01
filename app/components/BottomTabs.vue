<script setup lang="ts">
import { MORE_PATH, type Menu } from '#shared/navigation'

// スマートフォン・タブレット（〜1023px）の下のタブ
const props = defineProps<{ menu: Menu; activePath?: string }>()

/** タブにない画面は「その他」（事務局は「管理」）の中にあるので、そこを選んでいる印にする */
const activeTab = computed(() => {
  if (!props.activePath) return undefined
  return props.menu.tabs.some((tab) => tab.to === props.activePath) ? props.activePath : MORE_PATH
})
</script>

<template>
  <nav
    aria-label="タブ"
    class="fixed inset-x-0 bottom-0 z-10 h-(--tabs-height) border-t border-default bg-default pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    <ul class="grid h-full auto-cols-fr grid-flow-col">
      <li v-for="tab in menu.tabs" :key="tab.to">
        <NuxtLink
          :to="tab.to"
          :aria-current="tab.to === activeTab ? 'page' : undefined"
          class="group flex h-full flex-col items-center justify-center gap-0.5 text-xs hover:text-primary"
          :class="tab.to === activeTab ? 'font-bold text-primary' : 'text-muted'"
        >
          <UIcon :name="tab.icon" class="size-7" />
          <span class="underline-offset-3 group-hover:underline">{{ tab.label }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
