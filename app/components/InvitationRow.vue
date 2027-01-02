<script setup lang="ts">
import { formatDate, formatDay, formatTime } from '#shared/date'
import { invitationLabel } from '#shared/roles'

// 招待の一覧の 1 行（SCR-54）。保護者・登録した人の名前は、ユーザーの詳細（SCR-53）ができたらリンクにする
const { invitation } = defineProps<{ invitation: Invitation }>()
defineEmits<{ resend: []; revoke: [] }>()

const isOpen = computed(() => ['PENDING', 'EXPIRED'].includes(invitation.status))
</script>

<template>
  <div class="py-3 text-sm leading-[1.55]">
    <h2 class="text-base leading-[1.55] font-bold wrap-anywhere">{{ invitation.email }}</h2>
    <p>
      {{ invitationLabel(invitation.role, invitation.departmentName)
      }}{{ invitation.guardianName && `・保護者：${invitation.guardianName}` }}
    </p>
    <p v-if="invitation.status === 'PENDING'">
      <TextBadge>未登録</TextBadge>
      {{ ' ' }}
      <template v-if="invitation.sentAt">
        {{ formatDay(invitation.expiresAt) }} {{ formatTime(invitation.expiresAt) }} まで
      </template>
      <b v-else>メールを送れませんでした</b>
    </p>
    <p v-else-if="invitation.status === 'EXPIRED'">
      <TextBadge muted>期限切れ</TextBadge>
      {{ formatDay(invitation.expiresAt) }} に切れました
      <b v-if="!invitation.sentAt">メールを送れませんでした</b>
    </p>
    <p v-else-if="invitation.status === 'ACCEPTED'">
      <TextBadge>登録済み</TextBadge>
      {{ formatDate(invitation.acceptedAt!)
      }}{{ invitation.registeredUserName && `・${invitation.registeredUserName}` }}
    </p>
    <p v-else>
      <TextBadge muted>取り消し</TextBadge>
      {{ formatDate(invitation.revokedAt!) }}
    </p>
    <p class="text-muted">
      招待した人：{{ invitation.invitedByName ?? '管理用のコマンド' }}・{{
        formatDate(invitation.createdAt)
      }}
    </p>
    <div v-if="isOpen" class="mt-2 flex flex-wrap gap-2">
      <UButton color="neutral" variant="outline" class="px-[0.8125rem]" @click="$emit('resend')"
        >再送</UButton
      >
      <UButton color="error" variant="outline" class="px-[0.8125rem]" @click="$emit('revoke')"
        >取り消す</UButton
      >
    </div>
  </div>
</template>
