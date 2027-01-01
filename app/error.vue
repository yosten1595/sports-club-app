<script setup lang="ts">
import type { NuxtError } from '#app'
import { ja } from '@nuxt/ui/locale'

const props = defineProps<{ error: NuxtError }>()

// 「ない」と「見る権限がない」は、同じ文にする（画面設計書 1.3）。エラーの中身は画面に出さない
const isNotFound = computed(() => props.error.statusCode === 404)
const title = computed(() => (isNotFound.value ? 'ページが見つかりません' : 'エラー'))
</script>

<template>
  <UApp :locale="ja">
    <!-- 枠のない画面（ログイン）で起きたエラーでも、枠を出す -->
    <NuxtLayout name="default" :title="title">
      <div v-if="isNotFound" class="px-4 py-12 text-center">
        <p class="text-5xl leading-[1.6] font-bold text-muted">404</p>
        <p class="my-4">ページが見つかりません。</p>
        <NuxtLink to="/" class="text-primary underline-offset-3 hover:underline">
          ホームへ戻る
        </NuxtLink>
      </div>
      <div v-else class="px-4 py-12 text-center">
        <p>うまくいきませんでした。もう一度お試しください。</p>
        <UButton class="mt-6" @click="reloadNuxtApp({ force: true })">もう一度</UButton>
      </div>
    </NuxtLayout>
  </UApp>
</template>
