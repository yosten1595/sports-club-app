<script setup lang="ts">
import { formatDate } from '#shared/date'
import { isOffice } from '#shared/navigation'

// SCR-51 クラブと部門の管理。閉鎖・再開・記録を見るは、連絡の実装で足す（#122）
definePageMeta({ title: 'クラブと部門', back: true, allow: isOffice })

const route = useRoute()
const toast = useToast()

const {
  data: club,
  error: clubError,
  refresh: refreshClub,
} = useApi('/api/club-settings', { lazy: true })
const { data, error: listError, refresh: refreshList } = useApi('/api/departments', { lazy: true })
const error = computed(() => clubError.value ?? listError.value)
const refresh = () => Promise.all([refreshClub(), refreshList()])

/** 見ているタブ。URL に持たせる */
const isClosedTab = computed(() => route.query.tab === 'closed')
const TABS = [
  { label: '活動中', query: {}, closed: false },
  { label: '閉鎖した部門', query: { tab: 'closed' }, closed: true },
]
const departments = computed(
  () => data.value?.items.filter(({ closedAt }) => !!closedAt === isClosedTab.value) ?? [],
)

/** 開いているモーダル。department がなければ、追加 */
const editing = shallowRef<{ type: 'club' } | { type: 'department'; department?: Department }>()

/** 閉じるときは、いつも読み直す。保存できなかったのは、ほかの人が先に変えたからかもしれないため */
function close() {
  editing.value = undefined
  return refresh()
}
function onSaved(title: string) {
  toast.add({ title, close: false })
  return close()
}
</script>

<template>
  <div>
    <div v-if="error" role="alert" class="py-3.5">
      <p>読み込めませんでした</p>
      <UButton color="neutral" variant="outline" class="mt-2" @click="refresh()">
        もう一度読み込む
      </UButton>
    </div>
    <div
      v-else-if="!club || !data"
      role="status"
      aria-label="読み込んでいます"
      class="space-y-4 py-3"
    >
      <USkeleton v-for="n in 6" :key="n" class="h-5 w-2/3" />
    </div>
    <template v-else>
      <section class="mb-8 border-b border-default pb-3">
        <h2 class="border-b-2 border-inverted pb-2 text-lg leading-[1.4] font-bold">クラブ</h2>
        <h3 class="mt-4 text-[1.0625rem] leading-[1.55] font-bold wrap-anywhere">
          {{ club.name }}
        </h3>
        <dl>
          <InfoRow label="代表番号">
            <template v-if="club.representativePhone">{{ club.representativePhone }}</template>
            <span v-else class="text-muted">未登録</span>
            {{ ' ' }}
            <UButton
              color="neutral"
              variant="outline"
              class="px-[0.8125rem]"
              aria-label="クラブの代表番号を編集"
              @click="editing = { type: 'club' }"
            >
              編集
            </UButton>
          </InfoRow>
          <InfoRow label="会員" class="border-b-0">
            {{ club.memberCount }} 人（うち部門なし {{ club.noDepartmentCount }} 人）
          </InfoRow>
        </dl>
      </section>

      <section class="mb-8">
        <div class="flex items-center justify-between gap-2 border-b-2 border-inverted pb-2">
          <h2 class="text-lg leading-[1.4] font-bold">部門</h2>
          <UButton class="min-h-12 px-4" @click="editing = { type: 'department' }">
            ＋ 部門を追加
          </UButton>
        </div>
        <nav aria-label="部門の状態" class="mt-2 mb-4 border-b border-default">
          <ul class="flex gap-6">
            <li v-for="tab in TABS" :key="tab.label">
              <NuxtLink
                :to="{ query: tab.query }"
                replace
                :aria-current="tab.closed === isClosedTab ? 'true' : undefined"
                class="-mb-px flex min-h-11 items-center border-b-3"
                :class="
                  tab.closed === isClosedTab
                    ? 'border-primary font-bold text-primary'
                    : 'border-transparent text-muted'
                "
              >
                {{ tab.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <ul v-if="departments.length">
          <li
            v-for="department in departments"
            :key="department.id"
            class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-default py-3 leading-[1.55]"
          >
            <div class="min-w-0">
              <h3 class="font-bold wrap-anywhere">{{ department.name }}</h3>
              <p class="mt-0.5 text-sm leading-[1.55] text-muted">
                <template v-if="department.closedAt">
                  {{ formatDate(department.closedAt) }} 閉鎖・所属していた人
                  {{ department.memberCount }} 人
                </template>
                <template v-else>
                  代表 {{ department.representativePhone ?? '未登録' }}・{{
                    department.memberCount
                  }}
                  人
                </template>
              </p>
            </div>
            <UButton
              v-if="!department.closedAt"
              color="neutral"
              variant="outline"
              class="px-[0.8125rem]"
              :aria-label="`${department.name}を編集`"
              @click="editing = { type: 'department', department }"
            >
              編集
            </UButton>
          </li>
        </ul>
        <p v-else class="border-b border-default py-3.5 text-muted">
          {{ isClosedTab ? '閉鎖した部門はありません' : '部門はありません' }}
        </p>
      </section>

      <ClubPhoneModal
        v-if="editing?.type === 'club'"
        :club="club"
        @close="close"
        @saved="onSaved('保存しました')"
      />
      <DepartmentModal
        v-if="editing?.type === 'department'"
        :department="editing.department"
        @close="close"
        @saved="onSaved"
      />
    </template>
  </div>
</template>
