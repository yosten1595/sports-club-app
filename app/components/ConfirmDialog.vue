<script setup lang="ts">
// 確認ダイアログ（画面設計書 1.4）。開くときに v-if で出し、close で消す。中身の文は slot に書く
const { cancelLabel = 'キャンセル', action = () => undefined } = defineProps<{
  title: string
  confirmLabel: string
  cancelLabel?: string
  /** 取り消せない操作か。ボタンを赤くする */
  danger?: boolean
  /** 知らせるだけで、選ぶことがない */
  noCancel?: boolean
  /** 押したときにすること。失敗したら、理由を出して開いたままにする */
  action?: () => unknown
}>()
const emit = defineEmits<{ close: [] }>()

const sending = ref(false)
const message = ref('')

async function confirm() {
  if (sending.value) return
  sending.value = true
  message.value = ''
  try {
    await action()
    emit('close')
  } catch (error) {
    message.value = errorMessage(error)
  } finally {
    sending.value = false
  }
}

/** 送っている間は閉じない。できたかどうかが分からなくなるため */
function cancel() {
  if (!sending.value) emit('close')
}

const confirmButton = useTemplateRef('confirmButton')
function focusConfirm(event: Event) {
  event.preventDefault()
  confirmButton.value?.$el.focus()
}
</script>

<template>
  <UModal
    open
    :title="title"
    :close="false"
    :transition="false"
    :content="{ onOpenAutoFocus: focusConfirm }"
    :ui="{
      content:
        'block divide-y-0 w-[min(94vw,30rem)] max-w-none max-h-[88vh] sm:max-h-[88vh] overflow-auto rounded-md p-4 shadow-none ring-0',
      header: 'min-h-0 p-0 sm:px-0',
      body: 'p-0 sm:p-0',
      footer: 'mt-2 flex-wrap justify-end gap-2 p-0 sm:px-0',
    }"
    @update:open="cancel"
  >
    <template #body>
      <div class="space-y-4 py-4 leading-[1.55] wrap-anywhere">
        <slot />
      </div>
      <p role="alert" class="min-h-5 text-error">{{ message }}</p>
    </template>
    <template #footer>
      <UButton v-if="!noCancel" color="neutral" variant="outline" class="min-h-12" @click="cancel">
        {{ cancelLabel }}
      </UButton>
      <UButton
        ref="confirmButton"
        :color="danger ? 'error' : 'primary'"
        :loading="sending"
        class="min-h-12 px-[1.125rem]"
        @click="confirm"
      >
        {{ confirmLabel }}
      </UButton>
    </template>
  </UModal>
</template>
