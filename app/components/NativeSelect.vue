<script setup lang="ts" generic="T">
// 選択欄。スマートフォンでは、その端末の選び方（iPhone の回る一覧など）が出る。UFormField の中で使う
defineProps<{ options: { value: T; label: string }[] }>()
const model = defineModel<T>({ required: true })
const { id, ariaAttrs } = useFormField()
</script>

<template>
  <span class="relative block">
    <select
      :id="id"
      v-model="model"
      v-bind="ariaAttrs"
      class="block min-h-12 w-full cursor-pointer appearance-none rounded-md border border-default bg-default py-2 pr-10 pl-4 text-base hover:border-primary focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-primary"
    >
      <option v-for="(option, index) in options" :key="index" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <UIcon
      name="i-lucide-chevron-down"
      class="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2"
    />
  </span>
</template>
