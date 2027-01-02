/** モーダルの入力を send で保存する。送っている間は sending が true になり、できなければ message に理由を入れる */
export function useSave<T>(send: (input: T) => Promise<unknown>) {
  const sending = ref(false)
  const message = ref('')

  async function save(input: T) {
    if (sending.value) return
    sending.value = true
    message.value = ''
    try {
      await send(input)
    } catch (error) {
      // 形は送る前に確かめているので、ここに来る入力の間違いは、開いている間に選べなくなったものなど
      message.value = errorDetails(error)[0]?.message ?? errorMessage(error)
    } finally {
      sending.value = false
    }
  }
  return { sending, message, save }
}
