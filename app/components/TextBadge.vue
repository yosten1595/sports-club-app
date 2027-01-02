<script setup lang="ts">
// 文字の小さな印（札）。まだ対応の要るもの・済んだものは紺、終わったものは灰色（画面設計書 1.6）
defineProps<{ muted?: boolean }>()
</script>

<template>
  <span
    class="inline-block rounded-[0.25rem] border px-[0.4375rem] text-[0.8125rem] leading-[1.6] whitespace-nowrap"
    :class="muted ? 'border-default text-muted' : 'border-primary text-primary'"
  >
    <slot />
  </span>
</template>
