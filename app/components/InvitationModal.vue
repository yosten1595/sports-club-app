<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { InternalApi } from 'nitropack/types'
import type { z } from 'zod'
import { ROLE_NAMES, type Role } from '#shared/roles'
import { invitationSchema, rolesFor, takesGuardian } from '#shared/validation/invitation'

// 「招待する」のモーダル（SCR-54）。開くときに v-if で出す
const emit = defineEmits<{ close: []; invited: [invitation: Invitation] }>()

type Candidate = InternalApi['/api/users/guardian-candidates']['get']['items'][number]

const email = ref('')
const departmentId = ref<number | null>(null)
const role = ref<Role>(rolesFor(null)[0]!)
const guardian = ref<Candidate | null>(null)
const canTakeGuardian = computed(() => takesGuardian(role.value))

/** 送るもの。保護者を選んだあとで、選べないロールに変えたら、保護者は送らない */
const input = computed(() => ({
  email: email.value,
  departmentId: departmentId.value,
  role: role.value,
  guardianId: (canTakeGuardian.value && guardian.value?.id) || null,
}))

const roles = computed(() => rolesFor(departmentId.value))
watch(departmentId, () => {
  role.value = roles.value[0]!
})

const { data: departments, error: departmentsError } = useApi('/api/departments', {
  query: { status: 'ACTIVE' },
  server: false,
})
const scopes = computed(() => [
  { value: null, label: '部門なし' },
  ...(departments.value?.items ?? []).map(({ id, name }) => ({ value: id, label: name })),
])

const form = useTemplateRef('form')

// 保護者の欄に文字を入れたまま、候補を選んでいなければ送らない（選んだつもりで、結び付かないまま登録されるのを防ぐ）
const picker = useTemplateRef('picker')
const checkPicked = () =>
  picker.value?.isUnpicked ? [{ name: 'guardianId', message: '候補から選んでください' }] : []
// 候補を選ぶか、文字を消すか、欄が隠れたら、文を消す
watch(
  () => picker.value?.isUnpicked,
  (isUnpicked) => !isUnpicked && form.value?.clear('guardianId'),
)

const sending = ref(false)
const message = ref('')
const messageLine = useTemplateRef('messageLine')
// 形が長いと、いちばん下の文は画面の外になることがある
watch(message, () => messageLine.value?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })

async function invite({ data }: FormSubmitEvent<z.output<typeof invitationSchema>>) {
  if (sending.value) return
  sending.value = true
  message.value = ''
  try {
    emit('invited', await api('/api/invitations', { method: 'POST', body: data }))
  } catch (error) {
    // 形は送る前に確かめているので、ここに来る入力の間違いは、開いている間に選べなくなったものだけ
    message.value = errorDetails(error)[0]?.message ?? errorMessage(error)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    title="招待する"
    submit-label="招待のメールを送る"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      ref="form"
      :schema="invitationSchema"
      :validate="checkPicked"
      :state="input"
      :validate-on="[]"
      :loading-auto="false"
      novalidate
      class="space-y-3.5"
      @submit="invite"
      @error="focusFirstError"
    >
      <!-- 空のときは、文を出さずに枠だけで知らせる -->
      <UFormField label="メールアドレス" name="email" :error="email.trim() ? undefined : false">
        <UInput
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="off"
          class="w-full"
          @input="form?.clear('email')"
        />
      </UFormField>
      <UFormField label="範囲">
        <NativeSelect v-model="departmentId" :options="scopes" />
        <p v-if="departmentsError" role="alert" class="text-sm text-error">
          部門を読み込めませんでした。開き直してください
        </p>
      </UFormField>
      <fieldset>
        <legend class="font-bold">ロール</legend>
        <div class="space-y-3.5">
          <label
            v-for="option in roles"
            :key="option"
            class="flex min-h-11 cursor-pointer items-center gap-[0.6875rem] pl-[0.3125rem] font-bold underline-offset-3 hover:underline"
          >
            <input
              v-model="role"
              type="radio"
              name="role"
              :value="option"
              class="size-5 cursor-pointer accent-primary"
            />
            {{ ROLE_NAMES[option] }}
          </label>
        </div>
        <p class="mt-3.5 text-sm leading-[1.55] text-muted">
          部門なしは「クラブ会員・事務局」、部門は「指導者・保護者・生徒」から選びます。2
          つ目の所属は、登録のあとにユーザーの詳細で足します
        </p>
      </fieldset>
      <GuardianPicker
        v-if="canTakeGuardian"
        ref="picker"
        v-model="guardian"
        name="guardianId"
        label="保護者と結び付ける（任意）"
        help="生徒・クラブ会員の子どもを招待するときに選べます。あとから結び付けることもできます"
      />
      <p ref="messageLine" role="alert" class="min-h-6 text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
