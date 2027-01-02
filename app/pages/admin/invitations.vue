<script setup lang="ts">
import { isOffice } from '#shared/navigation'
import { invitationLabel } from '#shared/roles'
import { INVITATION_STATUSES, type InvitationStatus } from '#shared/validation/invitation'

// SCR-54 招待の一覧
definePageMeta({ title: '招待', back: true, allow: isOffice, layout: false })

const FILTERS: { status?: InvitationStatus; label: string }[] = [
  { label: 'すべて' },
  { status: 'PENDING', label: '未登録' },
  { status: 'EXPIRED', label: '期限切れ' },
  { status: 'ACCEPTED', label: '登録済み' },
  { status: 'REVOKED', label: '取り消し' },
]

const route = useRoute()
const toast = useToast()
/** 絞り込み。URL に持たせる。知らない値なら、すべてにする */
const status = computed(() => INVITATION_STATUSES.find((value) => value === route.query.status))

const { data, error, refresh } = useApi('/api/invitations', { query: { status }, lazy: true })

const isLoadingMore = ref(false)
async function loadMore() {
  const before = data.value
  if (!before?.nextCursor || isLoadingMore.value) return
  const asked = status.value
  isLoadingMore.value = true
  try {
    const next = await api('/api/invitations', {
      query: { status: asked, cursor: before.nextCursor },
    })
    // 読んでいる間に絞り込みを変えていたら、捨てる
    if (status.value !== asked || !data.value) return
    data.value = { ...next, items: [...data.value.items, ...next.items] }
  } catch (error) {
    toast.add({ title: errorMessage(error), color: 'error', close: false })
  } finally {
    isLoadingMore.value = false
  }
}

const matches = (invitation: Invitation) => !status.value || invitation.status === status.value
/** 変えた招待を、読み直さずに一覧に映す。読み直すと、続きを読んだ分が消えて、見ていた場所を失うため */
function replace(changed: Invitation) {
  if (!data.value) return
  const items = data.value.items.map((item) => (item.id === changed.id ? changed : item))
  data.value = {
    ...data.value,
    items: items.filter((item) => item.id !== changed.id || matches(item)),
  }
}

const isInviting = ref(false)
const resending = ref<Invitation>()
const revoking = ref<Invitation>()
/** 送ったあとに、結果を知らせる招待 */
const sent = ref<{ title: string; invitation: Invitation }>()

function onInvited(invitation: Invitation) {
  isInviting.value = false
  if (data.value && matches(invitation)) {
    data.value = { ...data.value, items: [invitation, ...data.value.items] }
  }
  sent.value = { title: '招待のメールを送りました', invitation }
}

/** 断られたら、一覧が古くなっている（ほかの人が先に登録・取り消しをした）ので、読み直す */
async function change<T>(send: () => Promise<T>) {
  try {
    return await send()
  } catch (error) {
    if (['INVITATION_CLOSED', 'NOT_FOUND'].includes(errorCode(error) ?? '')) await refresh()
    throw error
  }
}

async function resend({ id }: Invitation) {
  const invitation = await change(() => api(`/api/invitations/${id}/resend`, { method: 'POST' }))
  replace(invitation)
  sent.value = { title: '招待を再送しました', invitation }
}

async function revoke(invitation: Invitation) {
  await change(() => api(`/api/invitations/${invitation.id}/revoke`, { method: 'POST' }))
  replace({ ...invitation, status: 'REVOKED', revokedAt: new Date().toISOString() })
  toast.add({ title: '招待を取り消しました', close: false })
}
</script>

<template>
  <NuxtLayout name="default">
    <template #actions>
      <UButton class="px-3" @click="isInviting = true">＋ 招待する</UButton>
    </template>

    <nav aria-label="状態で絞り込む" class="mb-3">
      <ul class="flex flex-wrap gap-1.5">
        <li v-for="filter in FILTERS" :key="filter.label">
          <NuxtLink
            :to="{ query: { status: filter.status } }"
            replace
            :aria-current="filter.status === status ? 'true' : undefined"
            class="block rounded-full border px-3.5 py-2 leading-[1.55]"
            :class="
              filter.status === status
                ? 'border-primary bg-primary text-inverted hover:bg-primary-700'
                : 'border-default hover:border-primary hover:bg-primary-50 hover:inset-ring hover:inset-ring-primary'
            "
          >
            {{ filter.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <div v-if="error" role="alert" class="py-3.5">
      <p>読み込めませんでした</p>
      <UButton color="neutral" variant="outline" class="mt-2" @click="refresh()">
        もう一度読み込む
      </UButton>
    </div>
    <div v-else-if="!data" role="status" aria-label="読み込んでいます">
      <div v-for="n in 3" :key="n" class="space-y-2 border-b border-default py-3">
        <USkeleton class="h-5 w-1/2" />
        <USkeleton class="h-4 w-1/3" />
        <USkeleton class="h-4 w-2/5" />
      </div>
    </div>
    <template v-else>
      <ul v-if="data.items.length">
        <li v-for="item in data.items" :key="item.id" class="border-b border-default">
          <InvitationRow :invitation="item" @resend="resending = item" @revoke="revoking = item" />
        </li>
      </ul>
      <p v-else class="border-b border-default py-3.5 text-muted">当てはまる招待はありません</p>
      <UButton
        v-if="data.nextCursor"
        color="neutral"
        variant="outline"
        block
        class="mt-3"
        :loading="isLoadingMore"
        @click="loadMore"
      >
        続きを読む
      </UButton>
      <p class="my-3.5 text-sm leading-[1.55] text-muted">
        招待のリンクは 7 日間使えます。期限切れの招待も、再送すると新しいリンクで送り直せます。
      </p>
    </template>

    <InvitationModal v-if="isInviting" @close="isInviting = false" @invited="onInvited" />
    <ConfirmDialog
      v-if="resending"
      title="招待を再送しますか？"
      confirm-label="再送する"
      :action="() => resend(resending!)"
      @close="resending = undefined"
    >
      <p>{{ resending.email }} に、新しいリンクを送ります。期限は 7 日後に戻ります。</p>
      <p><strong>前に送ったリンクは使えなくなります。</strong></p>
    </ConfirmDialog>
    <ConfirmDialog
      v-if="revoking"
      title="招待を取り消しますか？"
      confirm-label="取り消す"
      danger
      :action="() => revoke(revoking!)"
      @close="revoking = undefined"
    >
      <p>{{ revoking.email }} への招待のリンクを、すぐに使えなくします。</p>
    </ConfirmDialog>
    <ConfirmDialog
      v-if="sent && !resending"
      :title="sent.invitation.mailFailed ? 'メールを送れませんでした' : sent.title"
      confirm-label="閉じる"
      no-cancel
      @close="sent = undefined"
    >
      <p v-if="sent.invitation.mailFailed">
        {{ sent.invitation.email }}
        への招待を作りましたが、メールを送れませんでした。再送してください。
      </p>
      <p v-else>
        {{ sent.invitation.email }} に、{{
          invitationLabel(sent.invitation.role, sent.invitation.departmentName)
        }}としての招待を送りました。リンクは 7 日間使えます。
      </p>
    </ConfirmDialog>
  </NuxtLayout>
</template>
