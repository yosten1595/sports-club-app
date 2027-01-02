/** JavaScript が動き出す前に入れられた文字（ブラウザの自動入力など）。引き継がないと消えてしまう */
export const typedText = (name: string) =>
  (import.meta.client && document.querySelector<HTMLInputElement>(`input[name=${name}]`)?.value) ||
  ''
