<script setup lang="ts">
// 新しいパスワードと、その確認の欄・説明。UForm の中に置く（欄の名前は password・confirm）
const { label = 'パスワード' } = defineProps<{ label?: string }>()
const password = defineModel<string>('password', { required: true })
const confirm = defineModel<string>('confirm', { required: true })
</script>

<template>
  <div class="space-y-3.5">
    <UFormField :label="label" name="password">
      <PasswordInput v-model="password" autocomplete="new-password" />
    </UFormField>
    <UFormField :label="`${label}（確認）`" name="confirm">
      <UInput v-model="confirm" type="password" autocomplete="new-password" class="w-full" />
    </UFormField>
    <p class="text-sm leading-[1.55] text-muted">
      8 文字以上で、半角の英字と数字を入れてください（記号も使えます）
    </p>
  </div>
</template>
