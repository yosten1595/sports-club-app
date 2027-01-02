<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'
import { departmentSchema } from '#shared/validation/department'

// 「部門を追加」「部門を直す」のモーダル（SCR-51）。開くときに v-if で出す
const { department = undefined } = defineProps<{
  /** 直す部門。なければ、追加する */
  department?: Department
}>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

// 開いたときの updatedAt を送る。開いている間に一覧が新しくなっても、ほかの人の変更を気づかずに消さないため
const { id, updatedAt, usage } = department ?? {}
const state = reactive({
  name: department?.name ?? '',
  representativePhone: department?.representativePhone ?? '',
})
const form = useTemplateRef('form')

const { sending, message, save } = useSave(async (input: object) => {
  try {
    if (id) {
      await api(`/api/departments/${id}`, { method: 'PATCH', body: { ...input, updatedAt } })
      emit('saved', '保存しました')
    } else {
      const { name } = await api('/api/departments', { method: 'POST', body: input })
      emit('saved', `${name}を追加しました`)
    }
  } catch (error) {
    if (errorCode(error) !== 'DEPARTMENT_NAME_TAKEN') throw error
    // 直す欄が分かるよう、名前の下に出す
    form.value?.setErrors([{ name: 'name', message: errorMessage(error) }])
  }
})

function onError(event: FormErrorEvent) {
  // 前に保存できなかったときの文を残さない
  message.value = ''
  focusFirstError(event)
}

const isInUse = computed(() => Object.values(usage ?? {}).some((count) => count > 0))
const isDeleting = ref(false)
async function remove() {
  await api(`/api/departments/${id}`, { method: 'DELETE' })
  emit('saved', '削除しました')
}
</script>

<template>
  <FormModal
    v-slot="{ formId }"
    :title="department ? '部門を直す' : '部門を追加'"
    submit-label="保存"
    :sending="sending"
    @close="emit('close')"
  >
    <UForm
      :id="formId"
      ref="form"
      :schema="departmentSchema"
      :state="state"
      :validate-on="[]"
      :loading-auto="false"
      class="space-y-3.5"
      @submit="save($event.data)"
      @error="onError"
    >
      <div>
        <!-- 空のときは、文を出さずに枠だけで知らせる -->
        <UFormField label="部門の名前" name="name" :error="state.name.trim() ? undefined : false">
          <UInput
            v-model="state.name"
            maxlength="30"
            autocomplete="off"
            placeholder="例：卓球部門"
            class="w-full"
            @input="form?.clear('name')"
          />
        </UFormField>
        <p class="text-sm leading-[1.55] text-muted">
          30 文字まで。閉鎖した部門を含めて、同じ名前の部門は作れません
        </p>
      </div>
      <UFormField label="代表番号（任意）" name="representativePhone">
        <UInput
          v-model="state.representativePhone"
          type="tel"
          inputmode="tel"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
      <p v-if="message" role="alert" class="text-error">{{ message }}</p>

      <div v-if="usage" class="mt-6 border-t border-dashed border-default pt-3">
        <UButton
          color="error"
          variant="outline"
          class="disabled:opacity-45"
          :disabled="isInUse"
          @click="isDeleting = true"
        >
          この部門を削除
        </UButton>
        <p class="mt-1 text-sm leading-[1.55] text-muted">
          <!-- 「閉鎖してください」は、閉鎖の実装（#122）で足す -->
          <template v-if="isInUse">
            記録が残っているため削除できません（所属 {{ usage.memberships }}・招待
            {{ usage.invitations }}・権限変更の記録 {{ usage.roleChangeLogs }}）
          </template>
          <template v-else>
            作り間違えた部門だけを削除できます（所属や招待などが 1 件もないため）
          </template>
        </p>
      </div>
      <p v-else class="text-sm leading-[1.55] text-muted">保存すると、すぐに招待に使えます。</p>
    </UForm>
    <ConfirmDialog
      v-if="isDeleting"
      :title="`${department?.name}を削除しますか？`"
      confirm-label="削除する"
      danger
      :action="remove"
      @close="isDeleting = false"
    >
      <p>元に戻せません。</p>
    </ConfirmDialog>
  </FormModal>
</template>
