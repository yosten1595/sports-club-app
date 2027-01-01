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

// 読めなくても、名前を出さないだけにして、ログインはできるようにする
const { data: club } = await useFetch('/api/auth/club')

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
    <h1 class="text-center text-2xl leading-[2.3125rem] font-bold">クラブ連絡アプリ</h1>
    <p v-if="club?.name" class="mt-1 text-center leading-[1.6] text-muted">{{ club.name }}</p>
    <UForm
      :schema="loginSchema"
      :state="state"
      :validate-on="['input']"
      :loading-auto="false"
      class="mt-6 space-y-3.5"
      @submit="logIn"
    >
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
              color="neutral"
              variant="ghost"
              :icon="isPasswordShown ? 'i-lucide-eye-off' : 'i-lucide-eye'"
              :aria-label="isPasswordShown ? 'パスワードを隠す' : 'パスワードを表示'"
              class="min-w-11"
              @click="isPasswordShown = !isPasswordShown"
            />
          </template>
        </UInput>
      </UFormField>
      <!-- 文が出てもボタンの位置が動かないよう、1 行分を空けておく -->
      <p role="alert" class="mb-2 min-h-6 text-error">{{ message }}</p>
      <UButton type="submit" block :loading="sending" class="min-h-12">ログイン</UButton>
    </UForm>
    <p class="mt-8 text-sm text-muted">
      ※ アカウントは招待制です。クラブの事務局にお問い合わせください。
    </p>
  </main>
</template>
