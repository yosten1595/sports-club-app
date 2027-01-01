<script setup lang="ts">
import { isOffice, menuFor } from '#shared/navigation'

// 下のタブの「その他」（事務局は「管理」）。中身は左のメニューと同じ（画面設計書 1.5）
definePageMeta({
  title: (viewer) => (viewer && isOffice(viewer) ? '管理' : 'その他'),
  // 子どもには「その他」がない
  allow: (viewer) => !viewer.isChild,
})

const viewer = useViewer()
const groups = computed(() => (viewer.value ? menuFor(viewer.value).more : []))
</script>

<template>
  <div>
    <section v-for="(group, index) in groups" :key="index" class="mb-8">
      <h2
        v-if="group.title"
        class="border-b-2 border-inverted pb-2 text-lg leading-[1.4] font-bold"
      >
        {{ group.title }}
      </h2>
      <ul class="divide-y divide-default">
        <li v-for="item in group.items" :key="item.to">
          <MenuRow :label="item.label" :icon="item.icon" :to="item.to" />
        </li>
      </ul>
    </section>
  </div>
</template>
