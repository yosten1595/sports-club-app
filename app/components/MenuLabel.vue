<script setup lang="ts">
// 「・」の後ろでだけ折り返す。日本語はどこでも折り返せるため、狭いと「問い合わ｜せ」のように切れて読みにくい
const props = defineProps<{ label: string }>()
const parts = computed(() => props.label.split(/(?<=・)/))
</script>

<template>
  <span
    ><template v-for="(part, index) in parts" :key="index"
      ><wbr v-if="index > 0" /><span class="whitespace-nowrap">{{ part }}</span></template
    ></span
  >
</template>
