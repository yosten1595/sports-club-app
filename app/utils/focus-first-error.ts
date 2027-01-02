import type { FormErrorEvent } from '@nuxt/ui'

/** 間違いのある、いちばん上の欄に移る。スマートフォンでは、画面の外にあって気づけないことがあるため */
export function focusFirstError({ errors }: FormErrorEvent) {
  // errors は確かめた順なので、画面の並びで最初のものを探す
  const ids = errors.flatMap(({ id }) => (id ? [`#${CSS.escape(id)}`] : []))
  if (ids.length) document.querySelector<HTMLElement>(ids.join())?.focus()
}
