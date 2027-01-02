<script setup lang="ts">
import { clubSettingsSchema } from '#shared/validation/department'

// 「クラブの代表番号」のモーダル（SCR-51）。開くときに v-if で出す
const { club } = defineProps<{ club: ClubSettings }>()
const emit = defineEmits<{ close: []; saved: [] }>()

// 開いたときの updatedAt を送る。開いている間に一覧が新しくなっても、ほかの人の変更を気づかずに消さないため
const { updatedAt } = club
const state = reactive({ representativePhone: club.representativePhone ?? '' })
const { sending, message, save } = useSave(async (input: object) => {
  await api('/api/club-settings', { method: 'PATCH', body: { ...input, updatedAt } })
  emit('saved')
})

const input = useTemplateRef('input')
function onError() {
  // 前に保存できなかったときの文を残さない
  message.value = ''
  input.value?.inputRef?.focus()
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    title="クラブの代表番号"
    submit-label="保存"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      :schema="clubSettingsSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      @submit="save($event.data)"
      @error="onError"
    >
      <UFormField label="代表番号" name="representativePhone">
        <UInput
          ref="input"
          v-model="state.representativePhone"
          type="tel"
          inputmode="tel"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
      <p class="text-sm leading-[1.55] text-muted">
        0 から始まる 10〜11
        桁（ハイフンはあってもなくてもかまいません）。空にすると連絡先に出しません
      </p>
      <p v-if="message" role="alert" class="mt-2 text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
