import type { InternalApi } from 'nitropack/types'

/** 設定の画面に出す、自分の情報 */
export type Profile = InternalApi['/api/me/profile']['get']

/** 自分の情報を変えて保存する。できたら onSaved に新しい情報を渡し、できなければ message に理由を入れる */
export function useProfileSave(onSaved: (profile: Profile) => void) {
  const sending = ref(false)
  const message = ref('')

  async function save(body: object) {
    if (sending.value) return
    sending.value = true
    message.value = ''
    try {
      onSaved(await api('/api/me/profile', { method: 'PATCH', body }))
    } catch (error) {
      message.value = errorMessage(error)
    } finally {
      sending.value = false
    }
  }
  return { sending, message, save }
}
