<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'
import { nameFormSchema, type NameForm } from '#shared/validation/name'

// 「名前を直す」のモーダル（SCR-40）。開くときに v-if で出す
const { profile } = defineProps<{ profile: Profile }>()
const emit = defineEmits<{ close: []; saved: [profile: Profile] }>()

const { familyName, givenName, familyNameKana, givenNameKana } = profile
const names = ref<NameForm>({ familyName, givenName, familyNameKana, givenNameKana })
const form = useTemplateRef('form')
const { sending, message, save } = useProfileSave((saved) => emit('saved', saved))

function onError(event: FormErrorEvent) {
  // 前に保存できなかったときの文を残さない
  message.value = ''
  focusFirstError(event)
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    title="名前を直す"
    submit-label="保存"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      ref="form"
      :schema="nameFormSchema"
      :state="names"
      :validate-on="[]"
      :loading-auto="false"
      @submit="save($event.data)"
      @error="onError"
    >
      <NameFields v-model="names" :form="form" />
      <p v-if="message" role="alert" class="mt-2 text-error">{{ message }}</p>
    </UForm>
  </FormModal>
</template>
