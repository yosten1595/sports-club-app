import type { FormErrorEvent } from '@nuxt/ui'

/** 間違いのある、いちばん上の欄に移る。スマートフォンでは、画面の外にあって気づけないことがあるため */
export function focusFirstError({ errors }: FormErrorEvent) {
  const id = errors[0]?.id
  if (id) document.getElementById(id)?.focus()
}
