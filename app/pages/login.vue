<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { loginSchema } from '#shared/validation/auth'

// SCR-01 ログイン
definePageMeta({ title: 'ログイン', public: true, layout: false })
useHead({ title: 'ログイン' })

/** JavaScript が動き出す前に入れられた文字（ブラウザの自動入力など）。引き継がないと消えてしまう */
const typed = (name: string) =>
  (import.meta.client && document.querySelector<HTMLInputElement>(`input[name=${name}]`)?.value) ||
  ''

const route = useRoute()
const state = reactive({ account: typed('account'), password: typed('password') })
const isPasswordShown = ref(false)
const sending = ref(false)
const message = ref('')

async function logIn({ data }: FormSubmitEvent<{ account: string; password: string }>) {
  if (sending.value) return
  sending.value = true
  message.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: data })
    // 画面を読み込み直して、ログインした人の画面をサーバーで描く。移るまで、ボタンは押せないままにする
    await navigateTo(safeRedirect(route.query.redirect) ?? '/', { external: true, replace: true })
  } catch (error) {
    message.value = errorMessage(error)
    sending.value = false
  }
}
</script>

<template>
  <main
    class="mx-auto max-w-[26.25rem] px-4 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
  >
    <h1 class="mb-8 text-center text-2xl font-bold">スポーツクラブ連絡アプリ</h1>
    <!-- method：JavaScript が動き出す前に送られても、パスワードが URL に付かないようにする -->
    <UForm
      method="post"
      :schema="loginSchema"
      :state="state"
      :validate-on="['input']"
      :loading-auto="false"
      class="space-y-4"
      @submit="logIn"
    >
      <p role="alert" class="text-error empty:hidden">{{ message }}</p>
      <UFormField label="メールアドレス または ログインID" name="account">
        <UInput
          v-model="state.account"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          class="w-full"
        />
      </UFormField>
      <UFormField label="パスワード" name="password">
        <UInput
          v-model="state.password"
          :type="isPasswordShown ? 'text' : 'password'"
          autocomplete="current-password"
          autocapitalize="none"
          spellcheck="false"
          class="w-full"
          :ui="{ base: 'pe-12', trailing: 'pe-0' }"
        >
          <template #trailing>
            <UButton
              variant="ghost"
              :icon="isPasswordShown ? 'i-lucide-eye-off' : 'i-lucide-eye'"
              :aria-label="isPasswordShown ? 'パスワードを隠す' : 'パスワードを表示'"
              class="min-w-11"
              @click="isPasswordShown = !isPasswordShown"
            />
          </template>
        </UInput>
      </UFormField>
      <UButton type="submit" block :loading="sending">ログイン</UButton>
    </UForm>
    <p class="mt-8 text-sm text-muted">
      ※ アカウントは招待制です。クラブの事務局にお問い合わせください。
    </p>
  </main>
</template>
