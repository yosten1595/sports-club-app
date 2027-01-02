<script setup lang="ts">
import { ja } from '@nuxt/ui/locale'

// トーストは、画面の下の真ん中。スマートフォンでは、下のタブと重ならない高さにする
const toaster = {
  position: 'bottom-center',
  progress: false,
  ui: { viewport: 'bottom-[calc(var(--tabs-height)+4.375rem)] lg:bottom-20' },
} as const
</script>

<template>
  <UApp :locale="ja" :toaster="toaster">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
