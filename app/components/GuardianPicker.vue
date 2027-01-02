<script setup lang="ts">
import type { InternalApi } from 'nitropack/types'
import { invitationLabel, ROLE_NAMES } from '#shared/roles'

// 保護者として結び付ける人を、名前・ふりがなで探して選ぶ。決まりは organization.md 7 章「候補の探し方」
type Candidates = InternalApi['/api/users/guardian-candidates']['get']
type Candidate = Candidates['items'][number]

const model = defineModel<Candidate | null>({ required: true })
defineProps<{ label: string; help?: string; name?: string }>()

const text = ref('')
/** 文字を入れたまま、だれも選んでいない。選んだつもりで送るのを、使う側で止める */
const isUnpicked = computed(() => !model.value && text.value.trim() !== '')
defineExpose({ isUnpicked })
const found = ref<Candidates>()
const message = ref('')

// 入力が 0.3 秒止まったら探す。続きを入れたら、前の問い合わせの答えは捨てる（順番が入れ替わるため）
watch(text, (value, _, onCleanup) => {
  const q = value.trim()
  message.value = ''
  if (!q) {
    found.value = undefined
    return
  }
  const controller = new AbortController()
  const { signal } = controller
  const timer = setTimeout(async () => {
    try {
      const answer = await api('/api/users/guardian-candidates', { query: { q }, signal })
      if (!signal.aborted) found.value = answer
    } catch (error) {
      if (signal.aborted) return
      found.value = undefined
      message.value = errorMessage(error)
    }
  }, 300)
  onCleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
})

/** 同じ名前の人を見分けるための所属：「サッカー部門の指導者・陸上部門の保護者」 */
function summary({ memberships }: Candidate) {
  const labels = memberships
    .filter(({ role }) => role !== 'CLUB_MEMBER')
    .map(({ role, departmentName }) => invitationLabel(role, departmentName))
  return labels.join('・') || `部門なしの${ROLE_NAMES.CLUB_MEMBER}`
}

function choose(person: Candidate) {
  model.value = person
  text.value = ''
}

const field = useTemplateRef('field')
function clear() {
  model.value = null
  field.value?.inputRef?.focus()
}
</script>

<template>
  <div>
    <UFormField :label="label" :name="name">
      <!-- Enter で、選ばないまま形が送られるのを防ぐ -->
      <UInput
        ref="field"
        v-model="text"
        type="search"
        placeholder="名前・ふりがなで探す"
        autocomplete="off"
        maxlength="50"
        class="w-full"
        @keydown.enter.prevent
      />
      <div
        v-if="model"
        class="mt-1.5 rounded-md bg-primary-50 px-2.5 py-2 leading-[1.55] font-bold"
      >
        選んだ人：{{ model.name }}
        <span class="text-sm font-normal text-muted">{{ summary(model) }}</span>
        <button
          type="button"
          class="block min-h-11 cursor-pointer font-normal text-primary underline hover:decoration-2"
          @click="clear"
        >
          選び直す
        </button>
      </div>
      <div role="status" class="text-sm leading-[1.55] text-muted">
        <ul v-if="found?.items.length" class="mt-1">
          <li v-for="person in found.items" :key="person.id">
            <button
              type="button"
              class="min-h-11 w-full cursor-pointer border-b border-default px-2.5 py-2 text-left underline-offset-3 hover:bg-primary-50 hover:underline"
              @click="choose(person)"
            >
              <span class="text-[0.9375rem] font-bold text-default">{{ person.name }}</span>
              {{ summary(person) }}
            </button>
          </li>
        </ul>
        <p v-else-if="found">見つかりません（在籍中の人だけを探せます）</p>
        <p v-if="found?.hasMore" class="py-2">さらに文字を入れて絞り込んでください</p>
      </div>
      <p v-if="message" role="alert" class="text-sm text-error">{{ message }}</p>
    </UFormField>
    <p v-if="help" class="mt-1 text-sm leading-[1.55] text-muted">{{ help }}</p>
  </div>
</template>
