<script setup lang="ts">
// 「項目の名前と値」の 1 行。<dl> の中に並べる
defineProps<{ label: string }>()
</script>

<template>
  <div class="flex gap-3 border-b border-default py-1.5 leading-[1.55]">
    <dt class="w-32 shrink-0 text-muted">{{ label }}</dt>
    <dd class="min-w-0 wrap-anywhere"><slot /></dd>
  </div>
</template>
