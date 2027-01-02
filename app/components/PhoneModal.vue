<script setup lang="ts">
import { phoneSchema } from '#shared/validation/phone'

// 「携帯番号を直す」のモーダル（SCR-40）。開くときに v-if で出す
const { profile, note } = defineProps<{ profile: Profile; note: string }>()
const emit = defineEmits<{ close: []; saved: [profile: Profile] }>()

const state = reactive({ phone: profile.phone ?? '', phonePublic: profile.phonePublic })
const { sending, message, save } = useSave(async (input: object) =>
  emit('saved', await saveProfile(input)),
)

const input = useTemplateRef('input')
function onError() {
  // 前に保存できなかったときの文を残さない
  message.value = ''
  // 「載せるには番号を入力して」の間違いも、直すのは番号の欄
  input.value?.inputRef?.focus()
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    title="携帯番号を直す"
    submit-label="保存"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      :schema="phoneSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      class="space-y-3.5"
      @submit="save($event.data)"
      @error="onError"
    >
      <UFormField label="携帯番号（任意）" name="phone">
        <UInput
          ref="input"
          v-model="state.phone"
          type="tel"
          inputmode="tel"
          autocomplete="tel-national"
          placeholder="090-1234-5678"
          class="w-full"
        />
      </UFormField>
      <UFormField name="phonePublic">
        <label class="flex min-h-11 cursor-pointer items-center gap-3 pl-1 text-base font-bold">
          <input
            v-model="state.phonePublic"
            type="checkbox"
            class="size-5 cursor-pointer accent-primary"
          />
          連絡先に載せる
        </label>
      </UFormField>
      <p class="text-sm leading-[1.55] text-muted">{{ note }}</p>
      <p v-if="message" role="alert" class="text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
