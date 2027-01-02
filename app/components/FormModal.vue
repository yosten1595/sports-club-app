<script setup lang="ts">
// 入力のモーダル（画面設計書 1.4）。スマートフォンでは画面いっぱい、パソコンでは真ん中に出す。
// 開くときに v-if で出し、close で消す。中の UForm に formId を渡すと、下のボタンで送れる
const { sending } = defineProps<{ title: string; submitLabel: string; sending?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const formId = useId()
const isChanged = ref(false)
const isAsking = ref(false)

/** ×・キャンセル・Esc・背景。入力を変えていれば、確かめてから閉じる。送っている間は閉じない */
function requestClose() {
  if (sending) return
  if (isChanged.value) isAsking.value = true
  else emit('close')
}

/** 最初の入力欄から始める（既定では × になる） */
function focusFirstField(event: Event) {
  event.preventDefault()
  document
    .getElementById(formId)
    ?.querySelector<HTMLElement>('input:not([hidden]), select, textarea')
    ?.focus()
}
</script>

<template>
  <UModal
    open
    fullscreen
    :title="title"
    :transition="false"
    :content="{ onOpenAutoFocus: focusFirstField }"
    :ui="{
      content:
        'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:max-h-[88vh] lg:w-[min(92vw,40rem)] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:overflow-hidden lg:rounded-md',
      header:
        'min-h-0 justify-between gap-2 py-2 pr-2 pl-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-0 sm:pr-2 sm:pl-4',
      close: 'static min-w-11',
      body: 'flex-initial p-4 sm:p-4',
      footer: 'justify-end gap-2 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-4',
    }"
    @update:open="requestClose"
  >
    <template #body>
      <div @input="isChanged = true" @change="isChanged = true">
        <slot :form-id="formId" />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" class="min-h-12" @click="requestClose">
        キャンセル
      </UButton>
      <UButton type="submit" :form="formId" :loading="sending" class="min-h-12 px-5">
        {{ submitLabel }}
      </UButton>
    </template>
  </UModal>
  <ConfirmDialog
    v-if="isAsking"
    title="入力した内容を捨てますか？"
    confirm-label="閉じる"
    cancel-label="入力に戻る"
    danger
    :action="() => emit('close')"
    @close="isAsking = false"
  >
    <p>入力した内容は保存されません。閉じてよろしいですか？</p>
  </ConfirmDialog>
</template>
