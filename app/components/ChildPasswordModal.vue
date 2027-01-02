<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'
import { passwordResetFormSchema, type PasswordResetForm } from '#shared/validation/password-reset'

// 「パスワードを設定し直す」のモーダル（SCR-41）。開くときに v-if で出す
const { child, action } = defineProps<{
  child: Child
  /** 設定し直すこと。失敗したら、理由を出して開いたままにする */
  action: (password: string) => Promise<unknown>
}>()
const emit = defineEmits<{ close: [] }>()

const state = reactive<PasswordResetForm>({ password: '', confirm: '' })
const { sending, message, save } = useSave(async ({ password }: PasswordResetForm) => {
  await action(password)
  emit('close')
})

function onError(event: FormErrorEvent) {
  // 前に保存できなかったときの文を残さない
  message.value = ''
  focusFirstError(event)
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    :title="`${child.name}さんのパスワードを設定し直す`"
    submit-label="設定し直す"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      :schema="passwordResetFormSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      @submit="save($event.data)"
      @error="onError"
    >
      <p class="my-3.5 text-sm leading-[1.55] text-muted">ログイン ID：{{ child.loginId }}</p>
      <!-- 見えない欄。ないと、ブラウザが、保護者のパスワードとして覚え直すことがある -->
      <input
        type="text"
        name="username"
        hidden
        readonly
        autocomplete="username"
        :value="child.loginId"
      />
      <PasswordFields
        v-model:password="state.password"
        v-model:confirm="state.confirm"
        label="新しいパスワード"
      />
      <p class="my-3 rounded-md bg-muted px-3.5 py-3 text-sm leading-[1.55]">
        この子はすべての端末でログインが切れます。新しいパスワードは、子どもに伝えてください。
      </p>
      <p v-if="message" role="alert" class="text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
