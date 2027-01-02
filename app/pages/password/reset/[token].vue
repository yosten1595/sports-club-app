<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { passwordResetFormSchema, type PasswordResetForm } from '#shared/validation/password-reset'

// SCR-03 パスワードの再設定（メールのリンクから、新しいパスワードを決める）
definePageMeta({ title: '新しいパスワード', public: true, layout: false })
useHead({ title: '新しいパスワード' })

const { token } = useRoute('password-reset-token').params
const viewer = useViewer()

// 必ずブラウザから確かめる（理由は invite/[token].vue と同じ）
const {
  data: target,
  error: targetError,
  refresh: verify,
  status,
} = useFetch('/api/auth/password-reset/verify', { method: 'POST', body: { token }, server: false })

const state = reactive<PasswordResetForm>({ password: '', confirm: '' })
const sending = ref(false)
const message = ref('')
/** 送って分かった、もう使えない理由（開いている間に期限が切れたときなど） */
const closedMessage = ref('')

/** リンクが使えないと分かったエラーか。ほか（回数が多すぎる・つながらない）は、やり直せば進める */
const isClosed = (error: unknown) => (error as { statusCode?: number } | null)?.statusCode === 404

const problem = computed(
  () => closedMessage.value || (targetError.value && errorMessage(targetError.value)),
)
const canRetry = computed(() => !closedMessage.value && !isClosed(targetError.value))

async function reset({ data: { password } }: FormSubmitEvent<PasswordResetForm>) {
  if (sending.value) return
  sending.value = true
  message.value = ''
  try {
    await $fetch('/api/auth/password-reset', { method: 'POST', body: { token, password } })
  } catch (error) {
    if (isClosed(error)) closedMessage.value = errorMessage(error)
    else message.value = errorMessage(error)
    sending.value = false
    return
  }
  // 家族の端末で別の人がログインしていると、ログイン画面が開かず、その人のホームに移ってしまう。
  // パスワードはもう変わっているので、ログアウトできなくても先へ進む
  if (viewer.value) await $fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  markNotice('PASSWORD_RESET')
  // 画面を読み込み直して、前の人の情報をブラウザの中から消す。移るまで、ボタンは押せないままにする
  await navigateTo('/login', { external: true, replace: true })
}
</script>

<template>
  <main
    class="mx-auto max-w-[26.25rem] px-4 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
  >
    <h1 class="text-center text-2xl leading-[2.3125rem] font-bold">
      {{ target && !problem ? '新しいパスワード' : 'パスワードの再設定' }}
    </h1>

    <template v-if="problem">
      <p role="alert" class="my-3 rounded-md bg-muted px-3.5 py-3 leading-[1.55]">
        {{ problem }}。
      </p>
      <UButton
        v-if="canRetry"
        block
        :loading="status === 'pending'"
        class="min-h-12"
        @click="verify()"
      >
        もう一度
      </UButton>
      <p v-else class="my-4">
        <NuxtLink to="/password/forgot" class="text-primary underline-offset-3 hover:underline">
          再設定のメールを送る
        </NuxtLink>
      </p>
      <p class="my-4">
        <NuxtLink to="/login" class="text-primary underline-offset-3 hover:underline">
          ログインへ戻る
        </NuxtLink>
      </p>
    </template>

    <template v-else-if="target">
      <p class="mt-1 text-center leading-[1.55] break-all text-muted">{{ target.email }}</p>
      <UForm
        :schema="passwordResetFormSchema"
        :state="state"
        :validate-on="[]"
        :loading-auto="false"
        class="mt-6 space-y-3.5"
        @submit="reset"
        @error="focusFirstError"
      >
        <!-- 見えない欄。ブラウザが、新しいパスワードをこのアドレスのものとして覚えられる -->
        <input
          type="text"
          name="username"
          hidden
          readonly
          autocomplete="username"
          :value="target.email"
        />
        <UFormField label="新しいパスワード" name="password">
          <PasswordInput v-model="state.password" autocomplete="new-password" />
        </UFormField>
        <UFormField label="新しいパスワード（確認）" name="confirm">
          <UInput
            v-model="state.confirm"
            type="password"
            autocomplete="new-password"
            class="w-full"
          />
        </UFormField>
        <div>
          <p class="text-sm leading-[1.55] text-muted">
            8 文字以上で、半角の英字と数字を入れてください（記号も使えます）
          </p>
          <p role="alert" class="mb-2 min-h-6 leading-[1.55] text-error">{{ message }}</p>
          <UButton type="submit" block :loading="sending" class="min-h-12">
            パスワードを変える
          </UButton>
        </div>
      </UForm>
      <p class="my-3.5 text-sm leading-[1.55] text-muted">
        変えると、すべての端末でログインが切れます。新しいパスワードでログインし直してください。
      </p>
    </template>

    <p v-else role="status" class="my-3 text-center text-muted">リンクを確かめています…</p>
  </main>
</template>
