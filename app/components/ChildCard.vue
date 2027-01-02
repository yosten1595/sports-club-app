<script setup lang="ts">
import { roleSummary } from '#shared/roles'

// 子どものアカウントの一覧の 1 人（SCR-41）
defineProps<{ child: Child }>()
defineEmits<{ rename: []; resetPassword: [] }>()
</script>

<template>
  <div class="py-3.5 leading-[1.55]">
    <h2 class="mt-1 text-[1.0625rem] leading-[1.55] font-bold wrap-anywhere">
      {{ child.name }} <span class="text-sm text-muted">{{ child.nameKana }}</span>
    </h2>
    <dl>
      <InfoRow v-if="child.email" label="メールアドレス">{{ child.email }}</InfoRow>
      <InfoRow v-else label="ログイン ID">{{ child.loginId }}</InfoRow>
      <InfoRow label="所属">{{ roleSummary(child.memberships, true) }}</InfoRow>
    </dl>
    <div class="my-2 flex flex-wrap gap-2">
      <UButton color="neutral" variant="outline" @click="$emit('rename')">名前を直す</UButton>
      <UButton
        v-if="!child.email"
        color="neutral"
        variant="outline"
        @click="$emit('resetPassword')"
      >
        パスワードを設定し直す
      </UButton>
    </div>
    <p v-if="child.email" class="my-3.5 text-sm leading-[1.55] text-muted">
      メールアドレスのある子は、ログイン画面の「パスワードを忘れた方」から自分で再設定できます。
    </p>
  </div>
</template>
