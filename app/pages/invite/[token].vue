<script setup lang="ts">
import type { FormErrorEvent, FormSubmitEvent } from '@nuxt/ui'
import { invitationLabel } from '#shared/roles'
import { nameErrorMessages } from '#shared/validation/name'
import { registrationFormSchema, type RegistrationForm } from '#shared/validation/registration'

// SCR-02 招待からの登録
definePageMeta({ title: '招待からの登録', public: true, layout: false })
useHead({ title: '招待からの登録' })

const { token } = useRoute('invite-token').params
const viewer = useViewer()

const { data: club } = await useFetch('/api/auth/club')
// 必ずブラウザから確かめる。サーバーで描くときに呼ぶと、だれが開いても同じ IP アドレスに見えて、
// 使えないリンクの回数の制限に、全員が巻き込まれる
const {
  data: invitation,
  error: invitationError,
  refresh: verify,
  status,
} = useFetch('/api/auth/invitations/verify', {
  method: 'POST',
  body: { token },
  server: false,
  immediate: !viewer.value,
})

const state = reactive<RegistrationForm>({
  familyName: '',
  givenName: '',
  familyNameKana: '',
  givenNameKana: '',
  password: '',
  confirm: '',
})
const sending = ref(false)
const message = ref('')
/** 登録しようとして分かった、もう使えない理由（開いている間に期限が切れたときなど） */
const closedMessage = ref('')

/** 招待が使えないと分かったエラーか。ほか（回数が多すぎる・つながらない）は、やり直せば進める */
const isClosed = (error: unknown) =>
  [404, 409].includes((error as { statusCode?: number } | null)?.statusCode ?? 0)

const problem = computed(
  () => closedMessage.value || (invitationError.value && errorMessage(invitationError.value)),
)
const canRetry = computed(() => !closedMessage.value && !isClosed(invitationError.value))

const label = computed(
  () => invitation.value && invitationLabel(invitation.value.role, invitation.value.departmentName),
)
const nameFields = [
  { name: 'familyName', label: '姓', autocomplete: 'family-name' },
  { name: 'givenName', label: '名', autocomplete: 'given-name' },
  { name: 'familyNameKana', label: 'せい', autocomplete: 'off' },
  { name: 'givenNameKana', label: 'めい', autocomplete: 'off' },
] as const

const form = useTemplateRef('form')
/** 名前の 4 つの欄の間違い。欄が狭いので、下にまとめて出す */
const nameErrors = computed(() => nameErrorMessages(form.value?.errors ?? []))

/** 名前の欄は、離れたときにも確かめる。続きを入れる前に気づけるように */
const checkName = (name: (typeof nameFields)[number]['name']) =>
  form.value?.validate({ name, silent: true })

/** 間違いのある、いちばん上の欄に移る。スマートフォンでは、画面の外にあって気づけないことがあるため */
function focusFirstError({ errors }: FormErrorEvent) {
  const id = errors[0]?.id
  if (id) document.getElementById(id)?.focus()
}

async function register({ data }: FormSubmitEvent<RegistrationForm>) {
  if (sending.value) return
  sending.value = true
  message.value = ''
  const { confirm: _, ...input } = data
  try {
    const { loggedIn } = await $fetch('/api/auth/invitations/accept', {
      method: 'POST',
      body: { token, ...input },
    })
    if (loggedIn) markRegistered()
    // 画面を読み込み直して、ログインした人の画面をサーバーで描く。移るまで、ボタンは押せないままにする
    await navigateTo(loggedIn ? '/' : '/login', { external: true, replace: true })
  } catch (error) {
    if (isClosed(error)) closedMessage.value = errorMessage(error)
    else message.value = errorMessage(error)
    sending.value = false
  }
}

async function logOut() {
  sending.value = true
  message.value = ''
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    // 同じ画面を読み込み直して、前の人の情報をブラウザの中から消す
    reloadNuxtApp({ force: true })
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
    <h1 class="text-center text-2xl leading-[2.3125rem] font-bold">
      {{ invitation && !problem ? 'ようこそ' : '招待からの登録' }}
    </h1>

    <template v-if="viewer">
      <p class="my-3 rounded-md bg-muted px-3.5 py-3 leading-[1.55]">
        いまは{{
          viewer.name
        }}さんでログインしています。招待からの登録は、ログアウトしてから進みます。
      </p>
      <p v-if="message" role="alert" class="my-2 text-error">{{ message }}</p>
      <UButton block :loading="sending" class="min-h-12" @click="logOut">
        ログアウトして登録に進む
      </UButton>
      <p class="my-4">
        <NuxtLink to="/" class="text-primary underline-offset-3 hover:underline">
          ログインしたままホームへ戻る
        </NuxtLink>
      </p>
    </template>

    <template v-else-if="problem">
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
      <p class="my-4">
        <NuxtLink to="/login" class="text-primary underline-offset-3 hover:underline">
          ログインへ
        </NuxtLink>
      </p>
    </template>

    <template v-else-if="invitation">
      <p class="mt-1 text-center leading-[1.55] text-muted">
        {{ club?.name && `${club.name}の` }}「{{ label }}」として招待されています。
      </p>
      <UForm
        ref="form"
        :schema="registrationFormSchema"
        :state="state"
        :validate-on="[]"
        :loading-auto="false"
        class="mt-6"
        @submit="register"
        @error="focusFirstError"
      >
        <UFormField label="メールアドレス" name="email" help="変更できません" class="mb-3.5">
          <!-- username にすると、ブラウザがパスワードと一緒に覚えられる -->
          <UInput :model-value="invitation.email" readonly autocomplete="username" class="w-full" />
        </UFormField>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <UFormField
            v-for="field in nameFields"
            :key="field.name"
            :label="field.label"
            :name="field.name"
            :error="false"
          >
            <UInput
              v-model="state[field.name]"
              :autocomplete="field.autocomplete"
              maxlength="20"
              class="w-full"
              @change="checkName(field.name)"
            />
          </UFormField>
        </div>
        <div class="mt-2 text-sm leading-[1.55]">
          <div role="alert" class="text-error">
            <p v-for="error in nameErrors" :key="error">{{ error }}</p>
          </div>
          <p class="text-muted">
            本名のフルネームを入れてください（ニックネームは使えません）。漢字の名前は漢字で、漢字のない名前はひらがな・カタカナで入れます。ふりがなはひらがなでお願いします
          </p>
        </div>
        <UFormField label="パスワード" name="password" class="mb-3.5">
          <PasswordInput v-model="state.password" autocomplete="new-password" />
        </UFormField>
        <UFormField label="パスワード（確認）" name="confirm" class="mb-3.5">
          <UInput
            v-model="state.confirm"
            type="password"
            autocomplete="new-password"
            class="w-full"
          />
        </UFormField>
        <p class="text-sm leading-[1.55] text-muted">
          8 文字以上で、半角の英字と数字を入れてください（記号も使えます）
        </p>
        <p v-if="message" role="alert" class="my-2 text-error">{{ message }}</p>
        <UButton type="submit" block :loading="sending" class="min-h-12">登録する</UButton>
      </UForm>
    </template>

    <p v-else role="status" class="my-3 text-center text-muted">招待を確かめています…</p>
  </main>
</template>
