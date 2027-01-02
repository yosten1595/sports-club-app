<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'
import { childFormSchema, type ChildForm } from '#shared/validation/child'

// 「子どものアカウントを作る」のモーダル（SCR-41）。開くときに v-if で出す
const { parent = undefined } = defineProps<{
  /** 保護者の名前。姓は同じことが多いので、先に入れておく */
  parent?: { familyName: string; familyNameKana: string }
}>()
const emit = defineEmits<{ close: []; created: [child: Child] }>()

const viewer = useViewer()
/** 保護者として所属している部門の生徒か、部門なし（account.md 5.7） */
const affiliations = [
  ...(viewer.value?.memberships ?? [])
    .filter(({ role }) => role === 'GUARDIAN')
    .map(({ departmentId, departmentName }) => ({
      value: departmentId,
      label: `${departmentName}の生徒`,
    })),
  { value: null, label: '部門なし（クラブ会員）' },
]

const state = ref<ChildForm>({
  familyName: parent?.familyName ?? '',
  givenName: '',
  familyNameKana: parent?.familyNameKana ?? '',
  givenNameKana: '',
  loginId: '',
  password: '',
  confirm: '',
  departmentId: affiliations[0]!.value,
})
const form = useTemplateRef('form')
const loginIdInput = useTemplateRef('loginIdInput')
const messageLine = useTemplateRef('messageLine')

const { sending, message, save } = useSave(async ({ confirm: _, ...body }: ChildForm) => {
  try {
    emit('created', await api('/api/me/children', { method: 'POST', body }))
  } catch (error) {
    if (errorCode(error) !== 'LOGIN_ID_TAKEN') throw error
    form.value?.setErrors([{ name: 'loginId', message: errorMessage(error) }])
    loginIdInput.value?.inputRef?.focus()
  }
})
// 形が長いと、いちばん下の文は画面の外になることがある
watch(message, () => messageLine.value?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })

function onError(event: FormErrorEvent) {
  // 前に作れなかったときの文を残さない
  message.value = ''
  focusFirstError(event)
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    title="子どものアカウントを作る"
    submit-label="作る"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      ref="form"
      :schema="childFormSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      class="space-y-3.5"
      @submit="save($event.data)"
      @error="onError"
    >
      <NameFields v-model="state" :form="form" />
      <!-- 空のときは、文を出さずに枠だけで知らせる -->
      <UFormField
        label="ログイン ID"
        name="loginId"
        :error="state.loginId.trim() ? undefined : false"
      >
        <UInput
          ref="loginIdInput"
          v-model="state.loginId"
          maxlength="20"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          class="w-full"
          @input="form?.clear('loginId')"
        />
        <p class="text-sm leading-[1.55] text-muted">
          4〜20 文字の半角の英字と数字だけ（記号は使えません）。子どもがログインするときに入れます
        </p>
      </UFormField>
      <PasswordFields v-model:password="state.password" v-model:confirm="state.confirm" />
      <fieldset>
        <legend class="font-bold">所属</legend>
        <div class="space-y-3.5">
          <label
            v-for="{ value, label } in affiliations"
            :key="label"
            class="flex min-h-11 cursor-pointer items-center gap-[0.6875rem] pl-[0.3125rem] font-bold underline-offset-3 hover:underline"
          >
            <input
              v-model="state.departmentId"
              type="radio"
              name="departmentId"
              :value="value"
              class="size-5 cursor-pointer accent-primary"
            />
            {{ label }}
          </label>
        </div>
        <p class="mt-3.5 text-sm leading-[1.55] text-muted">
          保護者として所属している部門か、部門なしから 1 つ選びます
        </p>
      </fieldset>
      <p ref="messageLine" role="alert" class="text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
