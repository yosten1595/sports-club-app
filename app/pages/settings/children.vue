<script setup lang="ts">
import { canCreateChild, canSeeChildren } from '#shared/navigation'
import type { NameForm } from '#shared/validation/name'

// SCR-41 子どものアカウント
definePageMeta({ title: '子どものアカウント', back: true, allow: canSeeChildren })

const viewer = useViewer()
const toast = useToast()
const canCreate = computed(() => !!viewer.value && canCreateChild(viewer.value))

const { data, error, refresh } = useApi('/api/me/children', { lazy: true })
// 「作る」で、先に入れておく姓のため。読み終わるまで「作る」は押せない。読めなくても、自分で入れれば作れる
const { data: profile, status: profileStatus } = useApi('/api/me/profile', {
  lazy: true,
  immediate: canCreate.value,
})

const isCreating = ref(false)
const created = ref<Child>()
const renaming = ref<Child>()
const resetting = ref<Child>()

function onCreated(child: Child) {
  isCreating.value = false
  if (data.value) data.value = { items: [...data.value.items, child] }
  created.value = child
}

/** 断られたら、一覧が古くなっている（事務局が親子の結び付きを外したなど）ので、読み直す */
async function change<T>(send: () => Promise<T>) {
  try {
    return await send()
  } catch (error) {
    if (['NOT_FOUND', 'FORBIDDEN'].includes(errorCode(error) ?? '')) await refresh()
    throw error
  }
}

async function rename({ id }: Child, body: NameForm) {
  const saved = await change(() => api(`/api/me/children/${id}`, { method: 'PATCH', body }))
  if (data.value) {
    data.value = { items: data.value.items.map((item) => (item.id === id ? saved : item)) }
  }
  toast.add({ title: '保存しました', close: false })
}

async function resetPassword({ id }: Child, password: string) {
  await change(() => api(`/api/me/children/${id}/password`, { method: 'POST', body: { password } }))
  toast.add({ title: 'パスワードを設定し直しました', close: false })
}
</script>

<template>
  <div>
    <UButton
      v-if="canCreate"
      :disabled="profileStatus === 'pending'"
      class="mt-2 mb-8 min-h-12 px-4"
      @click="isCreating = true"
    >
      ＋ 子どものアカウントを作る
    </UButton>

    <div v-if="error" role="alert" class="py-3.5">
      <p>読み込めませんでした</p>
      <UButton color="neutral" variant="outline" class="mt-2" @click="refresh()">
        もう一度読み込む
      </UButton>
    </div>
    <div v-else-if="!data" role="status" aria-label="読み込んでいます" class="space-y-4 py-3.5">
      <USkeleton v-for="n in 3" :key="n" class="h-5 w-2/3" />
    </div>
    <template v-else>
      <ul v-if="data.items.length" class="mb-8">
        <li v-for="child in data.items" :key="child.id" class="border-b border-default">
          <ChildCard
            :child="child"
            @rename="renaming = child"
            @reset-password="resetting = child"
          />
        </li>
      </ul>
      <p v-else class="mb-8 border-b border-default py-3.5 leading-[1.55] text-muted">
        まだ子どものアカウントはありません。メールアドレスのない子どもは、ここで作ったログイン ID
        とパスワードでログインします。
      </p>
      <p class="my-3.5 text-sm leading-[1.55] text-muted">
        2 つ目の部門への所属や、保護者の結び付けは、事務局に頼んでください。
      </p>
    </template>

    <ChildModal
      v-if="isCreating"
      :parent="profile"
      @close="isCreating = false"
      @created="onCreated"
    />
    <NameModal
      v-if="renaming"
      :title="`${renaming.name}さんの名前を直す`"
      :person="renaming"
      :action="(names) => rename(renaming!, names)"
      @close="renaming = undefined"
    />
    <ChildPasswordModal
      v-if="resetting"
      :child="resetting"
      :action="(password) => resetPassword(resetting!, password)"
      @close="resetting = undefined"
    />
    <!-- パスワードは画面に出さない（account.md UC-ACC-03） -->
    <ConfirmDialog
      v-if="created"
      title="アカウントを作りました"
      confirm-label="OK"
      no-cancel
      @close="created = undefined"
    >
      <p>
        {{ created.name }}さんのログイン ID は <strong>{{ created.loginId }}</strong> です。
      </p>
      <p>子どもに伝えてください。ログインは、ログイン ID と、決めたパスワードで行います。</p>
    </ConfirmDialog>
  </div>
</template>
