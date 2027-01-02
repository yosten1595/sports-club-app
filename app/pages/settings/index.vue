<script setup lang="ts">
// SCR-40 設定。名前・携帯番号・通知の設定は、それぞれの実装で足す
definePageMeta({ title: '設定', back: true })

const toast = useToast()
const sending = ref(false)

async function logOut() {
  sending.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    // 画面を読み込み直して、前の人の情報をブラウザの中から消す
    await navigateTo('/login', { external: true, replace: true })
  } catch (error) {
    toast.add({ title: errorMessage(error), color: 'error', close: false })
    sending.value = false
  }
}
</script>

<template>
  <MenuRow label="ログアウト" icon="i-lucide-log-out" danger :disabled="sending" @click="logOut" />
</template>
