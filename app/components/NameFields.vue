<script setup lang="ts">
import { nameErrorMessages, type NameForm } from '#shared/validation/name'

// 姓・名・せい・めいの 4 つの欄と、その説明（account.md 5.1）。UForm の中に置き、form にその UForm を渡す
const names = defineModel<NameForm>({ required: true })
const { form } = defineProps<{
  form: {
    errors: readonly { name?: string; message: string }[]
    validate: (options: { name: keyof NameForm; silent: true }) => Promise<unknown>
  } | null
}>()

const FIELDS = [
  { name: 'familyName', label: '姓', autocomplete: 'family-name' },
  { name: 'givenName', label: '名', autocomplete: 'given-name' },
  { name: 'familyNameKana', label: 'せい', autocomplete: 'off' },
  { name: 'givenNameKana', label: 'めい', autocomplete: 'off' },
] as const

/** 4 つの欄の間違い。欄が狭いので、下にまとめて出す */
const messages = computed(() => nameErrorMessages(form?.errors ?? []))
</script>

<template>
  <div>
    <div class="grid grid-cols-2 gap-x-3 gap-y-2">
      <UFormField
        v-for="field in FIELDS"
        :key="field.name"
        :label="field.label"
        :name="field.name"
        :error="false"
      >
        <!-- 離れたときにも確かめる。続きを入れる前に気づけるように -->
        <UInput
          v-model="names[field.name]"
          :autocomplete="field.autocomplete"
          maxlength="20"
          class="w-full"
          @change="form?.validate({ name: field.name, silent: true })"
        />
      </UFormField>
    </div>
    <div class="mt-2 text-sm leading-[1.55]">
      <div role="alert" class="text-error">
        <p v-for="message in messages" :key="message">{{ message }}</p>
      </div>
      <p class="text-muted">
        本名のフルネームを入れてください（ニックネームは使えません）。漢字の名前は漢字で、漢字のない名前はひらがな・カタカナで入れます。ふりがなはひらがなでお願いします
      </p>
    </div>
  </div>
</template>
