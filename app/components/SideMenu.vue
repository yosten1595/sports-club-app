<script setup lang="ts">
import { MORE_PATH, type Menu, type MenuGroup } from '#shared/navigation'

// パソコン（1024px〜）の左のメニュー。「その他」のタブは出さず、その中身をすべて並べる
const props = defineProps<{ menu: Menu; activePath?: string }>()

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
    <div v-for="(group, index) in groups" :key="index">
      <h2 v-if="group.title" class="mx-2 mt-4 mb-1 text-sm text-muted">{{ group.title }}</h2>
      <hr v-else-if="index > 0" class="mx-2 my-3 border-default" />
      <ul>
        <li v-for="item in group.items" :key="item.to">
          <NuxtLink
            :to="item.to"
            :aria-current="item.to === activePath ? 'page' : undefined"
            class="group flex min-h-11 items-center gap-2 rounded-md px-3 py-2 leading-snug"
            :class="
              item.to === activePath
                ? 'bg-primary font-bold text-inverted hover:bg-primary-700'
                : 'hover:bg-primary-100'
            "
          >
            <UIcon :name="item.icon" class="size-5 shrink-0" />
            <MenuLabel :label="item.label" class="underline-offset-3 group-hover:underline" />
          </NuxtLink>
        </li>
      </ul>
    </div>
  </nav>
</template>
