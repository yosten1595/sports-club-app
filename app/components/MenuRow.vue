<script setup lang="ts">
import { NuxtLink } from '#components'

// 縦に並べるメニューの 1 行。to があればリンク、なければボタン
defineProps<{ label: string; icon: string; to?: string; danger?: boolean }>()
</script>

<template>
  <component
    :is="to ? NuxtLink : 'button'"
    :to="to"
    :type="to ? undefined : 'button'"
    class="group flex min-h-13 w-full cursor-pointer items-center gap-3 px-1 text-left hover:bg-primary-50 disabled:cursor-default"
    :class="danger && 'text-error'"
  >
    <UIcon :name="icon" class="mx-[0.1875rem] size-5 shrink-0" />
    <MenuLabel :label="label" class="flex-1 underline-offset-3 group-hover:underline" />
    <UIcon v-if="to" name="i-lucide-chevron-right" class="-mr-1 size-4 shrink-0 text-muted" />
  </component>
</template>
