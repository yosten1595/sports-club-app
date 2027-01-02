<script setup lang="ts">
import type { FormErrorEvent, FormSubmitEvent } from '@nuxt/ui'
import { resetRequestFormSchema, type ResetRequest } from '#shared/validation/password-reset'

// SCR-03 パスワードの再設定（メールを頼む）
definePageMeta({ title: 'パスワードの再設定', public: true, layout: false })
useHead({ title: 'パスワードの再設定' })

const state = reactive({ email: typedText('email') })
const form = useTemplateRef('form')
const sending = ref(false)
const isSent = ref(false)
const message = ref('')

function showError(event: FormErrorEvent) {
  isSent.value = false
  // 空のときは、文を出さずに枠だけで知らせる
  message.value = state.email.trim() ? (event.errors[0]?.message ?? '') : ''
  focusFirstError(event)
}

async function request({ data }: FormSubmitEvent<ResetRequest>) {
  if (sending.value) return
  sending.value = true
  isSent.value = false
  message.value = ''
  try {
    await $fetch('/api/auth/password-reset/request', { method: 'POST', body: data })
    isSent.value = true
  } catch (error) {
    message.value = errorMessage(error)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <main
    class="mx-auto max-w-[26.25rem] px-4 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
  >
    <h1 class="text-center text-2xl leading-[2.3125rem] font-bold">パスワードの再設定</h1>
    <p class="mt-1 text-center leading-[1.55] text-muted">
      登録しているメールアドレスに、パスワードを決め直すためのリンクを送ります。
    </p>
    <UForm
      ref="form"
      :schema="resetRequestFormSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      novalidate
      class="mt-6 space-y-3.5"
      @submit="request"
      @error="showError"
    >
      <UFormField label="メールアドレス" name="email" :error="false">
        <UInput
          v-model="state.email"
          type="email"
          inputmode="email"
          autocomplete="email"
          class="w-full"
          @input="form?.clear('email')"
        />
      </UFormField>
      <!-- 文が出てもボタンの位置が動かないよう、1 行分を空けておく -->
      <p role="alert" class="mb-2 min-h-6 leading-[1.55] text-error">{{ message }}</p>
      <UButton type="submit" block :loading="sending" class="min-h-12">
        再設定のメールを送る
      </UButton>
    </UForm>
    <div role="status">
      <!-- 登録があってもなくても、同じ文を出す（account.md UC-ACC-05） -->
      <div v-if="isSent" class="my-3 rounded-md bg-muted px-3.5 py-3 leading-[1.55]">
        <p>
          登録されているアドレスなら、再設定のメールを送りました。メールのリンクは 1 時間使えます。
        </p>
        <p class="text-sm leading-[1.55] text-muted">
          メールが届かないときは、迷惑メールのフォルダも確かめてください。
        </p>
      </div>
    </div>
    <p class="my-3.5 text-sm leading-[1.55] text-muted">
      ログイン ID
      でログインしている人（メールアドレスのない子ども）は、保護者にパスワードを設定し直してもらってください。
    </p>
    <p class="my-4">
      <NuxtLink to="/login" class="text-primary underline-offset-3 hover:underline">
        ログインへ戻る
      </NuxtLink>
    </p>
  </main>
</template>
