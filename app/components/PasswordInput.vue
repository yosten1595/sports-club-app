<script setup lang="ts">
// パスワードの入力欄。右の目の印で、入れた文字を見せる・隠す。autocomplete などの属性は、そのまま入力欄に付く
const model = defineModel<string>({ required: true })
const isShown = ref(false)
</script>

<template>
  <UInput
    v-model="model"
    :type="isShown ? 'text' : 'password'"
    autocapitalize="none"
    spellcheck="false"
    class="w-full"
    :ui="{ base: 'pe-12', trailing: 'pe-0' }"
  >
    <template #trailing>
      <UButton
        color="neutral"
        variant="ghost"
        :icon="isShown ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        :aria-label="isShown ? 'パスワードを隠す' : 'パスワードを表示'"
        class="min-w-11"
        @click="isShown = !isShown"
      />
    </template>
  </UInput>
</template>
