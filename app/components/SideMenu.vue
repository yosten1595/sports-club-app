<script setup lang="ts">
import { MORE_PATH, type Menu, type MenuGroup } from '#shared/navigation'

// パソコン（1024px〜）の左のメニュー。「その他」のタブは出さず、その中身をすべて並べる
const props = defineProps<{ menu: Menu; activePath?: string; clubName?: string | null }>()

const groups = computed<MenuGroup[]>(() => [
  { items: props.menu.tabs.filter((tab) => tab.to !== MORE_PATH) },
  ...props.menu.more,
])
</script>

<template>
  <nav
    aria-label="メニュー"
    class="fixed inset-y-0 left-0 hidden w-60 overflow-y-auto border-r border-default p-3 lg:block"
  >
    <p v-if="clubName" class="px-2 pt-2 pb-4 leading-[1.6] font-bold">{{ clubName }}</p>
    <div v-for="(group, index) in groups" :key="index">
      <h2 v-if="group.title" class="mx-2 mt-3.5 mb-1 text-[0.8125rem] text-muted">
        {{ group.title }}
      </h2>
      <div v-else-if="index > 0" class="h-4.5" />
      <ul>
        <li v-for="item in group.items" :key="item.to">
          <NuxtLink
            :to="item.to"
            :aria-current="item.to === activePath ? 'page' : undefined"
            class="group flex items-start gap-2 rounded-md px-3 py-2.5 text-[0.9375rem] leading-[1.4]"
            :class="
              item.to === activePath
                ? 'bg-primary font-bold text-inverted hover:bg-primary-700'
                : 'hover:bg-primary-100'
            "
          >
            <UIcon :name="item.icon" class="mt-px size-[1.1875rem] shrink-0" />
            <MenuLabel :label="item.label" class="underline-offset-3 group-hover:underline" />
          </NuxtLink>
        </li>
      </ul>
    </div>
  </nav>
</template>
