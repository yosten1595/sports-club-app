<script setup lang="ts">
import { ja } from '@nuxt/ui/locale'

// トーストは、画面の下の真ん中。スマートフォンでは、下のタブと重ならない高さにする
const toaster = {
  position: 'bottom-center',
  progress: false,
  ui: { viewport: 'bottom-[calc(var(--tabs-height)+4.375rem)] lg:bottom-20' },
} as const

const isChildGuideOpen = useChildGuide()
</script>

<template>
  <UApp :locale="ja" :toaster="toaster">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ConfirmDialog
      v-if="isChildGuideOpen"
      title="お子さんのアカウントを作りますか？"
      confirm-label="作る"
      cancel-label="あとで"
      :action="() => navigateTo('/settings/children')"
      @close="isChildGuideOpen = false"
    >
      <p>
        メールアドレスのないお子さんは、ここで作るログイン ID
        とパスワードでログインします。あとから「子どものアカウント」でも作れます。
      </p>
    </ConfirmDialog>
  </UApp>
</template>
