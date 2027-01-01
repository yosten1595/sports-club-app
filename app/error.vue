<script setup lang="ts">
import type { NuxtError } from '#app'
import { ja } from '@nuxt/ui/locale'

const props = defineProps<{ error: NuxtError }>()

// 「ない」と「見る権限がない」は、同じ文にする（画面設計書 1.3）。エラーの中身は画面に出さない
const isNotFound = computed(() => props.error.statusCode === 404)
const title = computed(() => (isNotFound.value ? 'ページが見つかりません' : 'エラー'))
useHead({ title })
</script>

<template>
  <UApp :locale="ja">
    <!-- 枠のない画面（ログイン）で起きたエラーでも、枠を出す -->
    <NuxtLayout name="default" :title="title">
      <div class="py-12 text-center">
        <p>
          {{
            isNotFound
              ? '見つかりませんでした。'
              : 'うまくいきませんでした。もう一度お試しください。'
          }}
        </p>
        <UButton v-if="isNotFound" class="mt-6" @click="clearError({ redirect: '/' })">
          ホームへ戻る
        </UButton>
        <UButton v-else class="mt-6" @click="reloadNuxtApp({ force: true })">もう一度</UButton>
      </div>
    </NuxtLayout>
  </UApp>
</template>
