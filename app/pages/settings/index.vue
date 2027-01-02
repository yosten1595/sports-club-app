<script setup lang="ts">
import { canEditPhone, canSeeChildren, isOffice } from '#shared/navigation'
import { roleSummary } from '#shared/roles'

// SCR-40 設定。通知の設定は、通知の実装で足す
definePageMeta({ title: '設定', back: true })

const viewer = useViewer()
const toast = useToast()
const { data: profile, error, refresh } = useApi('/api/me/profile', { lazy: true })

const isChild = computed(() => viewer.value?.isChild ?? false)
const roles = computed(() => roleSummary(viewer.value?.memberships ?? [], isChild.value))

const isCoach = computed(() => viewer.value?.roles.includes('COACH'))
/** 携帯番号がだれに見えるか。事務局と指導者を兼ねていれば、両方を出す */
const phoneNotes = computed(() => [
  ...(viewer.value && isOffice(viewer.value) ? ['事務局の番号は、会員全員の連絡先に出ます。'] : []),
  ...(isCoach.value ? ['指導者の番号は、自分の部門の人の連絡先に出ます。'] : []),
])
/** 番号を載せていない事務局は、名前も連絡先に出ない（calendar-contacts.md 5.9） */
const phoneModalNote = computed(() =>
  [
    ...phoneNotes.value,
    ...(isCoach.value ? ['載せないときは、指導者の欄に名前だけが出ます。'] : []),
  ].join(''),
)

const editing = ref<'name' | 'phone'>()
function onSaved(saved: Profile) {
  profile.value = saved
  // ほかの画面に出す名前も、読み込み直さずに変える
  if (viewer.value) viewer.value = { ...viewer.value, name: saved.name }
  editing.value = undefined
  toast.add({ title: '保存しました', close: false })
}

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
  <div>
    <div v-if="error" role="alert" class="mb-8 border-b border-default pb-3.5">
      <p>読み込めませんでした</p>
      <UButton color="neutral" variant="outline" class="mt-2" @click="refresh()">
        もう一度読み込む
      </UButton>
    </div>
    <div v-else-if="!profile" role="status" aria-label="読み込んでいます" class="mb-8 space-y-4">
      <USkeleton v-for="n in 4" :key="n" class="h-5 w-2/3" />
    </div>
    <template v-else>
      <section class="mb-8 border-b border-default pb-3">
        <h2 class="border-b-2 border-inverted pb-2 text-lg leading-[1.4] font-bold">アカウント</h2>
        <dl class="pt-3">
          <InfoRow label="名前">
            <strong>{{ profile.name }}</strong>
          </InfoRow>
          <InfoRow label="ふりがな">{{ profile.nameKana }}</InfoRow>
          <InfoRow v-if="profile.email" label="メールアドレス">{{ profile.email }}</InfoRow>
          <InfoRow v-else label="ログイン ID">{{ profile.loginId }}</InfoRow>
          <InfoRow label="ロール">{{ roles }}</InfoRow>
        </dl>
        <p v-if="isChild" class="my-3.5 text-sm leading-[1.55] text-muted">
          名前を直すときは、保護者にお願いしてください。
        </p>
        <UButton v-else color="neutral" variant="outline" class="mt-2" @click="editing = 'name'">
          名前を直す
        </UButton>
        <p class="my-3.5 text-sm leading-[1.55] text-muted">
          メールアドレスとログイン ID は変えられません。
        </p>
      </section>

      <section v-if="viewer && canEditPhone(viewer)" class="mb-8 border-b border-default pb-5">
        <h2 class="border-b-2 border-inverted pb-2 text-lg leading-[1.4] font-bold">携帯番号</h2>
        <dl class="pt-3">
          <InfoRow label="番号">
            <template v-if="profile.phone">{{ profile.phone }}</template>
            <span v-else class="text-muted">登録していません</span>
          </InfoRow>
          <InfoRow label="連絡先に載せる">
            {{ profile.phonePublic ? '載せる' : '載せない' }}
          </InfoRow>
        </dl>
        <p class="my-3.5 text-sm leading-[1.55] text-muted">{{ phoneNotes.join('') }}</p>
        <UButton color="neutral" variant="outline" @click="editing = 'phone'">
          携帯番号を直す
        </UButton>
      </section>
    </template>

    <div class="divide-y divide-default">
      <MenuRow
        v-if="viewer && canSeeChildren(viewer)"
        label="子どものアカウント"
        icon="i-lucide-user"
        to="/settings/children"
      />
      <MenuRow
        label="ログアウト"
        icon="i-lucide-log-out"
        danger
        :disabled="sending"
        @click="logOut"
      />
    </div>

    <template v-if="profile">
      <NameModal
        v-if="editing === 'name'"
        :person="profile"
        :action="async (names) => onSaved(await saveProfile(names))"
        @close="editing = undefined"
      />
      <PhoneModal
        v-if="editing === 'phone'"
        :profile="profile"
        :note="phoneModalNote"
        @close="editing = undefined"
        @saved="onSaved"
      />
    </template>
  </div>
</template>
