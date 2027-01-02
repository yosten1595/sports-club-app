import { z } from 'zod'

/**
 * 半角カタカナを全角に、分かれた濁点（か＋゛）を 1 文字にする。
 * 文字全体に NFKC・NFC をかけると、一部の異体字の漢字が別の字に変わるので、かなの部分だけにかける（account.md 5.1）。
 */
const normalizeKana = (text: string) =>
  text.replace(/[\u3041-\u30ff\uff65-\uff9f]+/g, (kana) => kana.normalize('NFKC'))

/** カタカナをひらがなにする。ひらがなのない字（ヷ など）はそのまま */
const toHiragana = (text: string) =>
  text.replace(/[ァ-ヶヽヾ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60))

// u を付けると、{1,20} が「𠮷」のような字も 1 文字と数える
const NAME = /^[\p{Script=Han}ぁ-ゖゝゞァ-ヺヽヾー・]{1,20}$/u
const KANA = /^[ぁ-ゖゝゞー・]{1,20}$/u

const namePart = (label: string) => {
  const message = `${label}は、漢字・ひらがな・カタカナで入力してください`
  return z.string(message).trim().overwrite(normalizeKana).regex(NAME, message)
}

const KANA_MESSAGE = 'ふりがなは、ひらがなで入力をお願いします'
const kanaSchema = z
  .string(KANA_MESSAGE)
  .trim()
  .overwrite((text) => toHiragana(normalizeKana(text)))
  .regex(KANA, KANA_MESSAGE)

/** 名前の 4 つの項目（account.md 5.1）。登録・子の作成・名前の変更で使う */
export const nameFields = {
  familyName: namePart('姓'),
  givenName: namePart('名'),
  familyNameKana: kanaSchema,
  givenNameKana: kanaSchema,
}

export const nameSchema = z.object(nameFields)

/** 空のときの印。画面では、文は出さずに、欄の枠を赤くするだけにする */
const EMPTY = '入力してください'
const filled = z.string().trim().min(1, EMPTY)
/** 空なら、上の EMPTY だけにする */
const matches = (pattern: RegExp) => (text: string) => !text || pattern.test(text)
const nameInput = filled
  .overwrite(normalizeKana)
  .refine(matches(NAME), '姓・名に使えない文字が入っています')
const kanaInput = filled.refine(matches(KANA), KANA_MESSAGE)

/** 画面の入力欄で使う、名前の 4 つの項目。ふりがなは、カタカナも直さずに断る（account.md 5.1） */
export const nameInputFields = {
  familyName: nameInput,
  givenName: nameInput,
  familyNameKana: kanaInput,
  givenNameKana: kanaInput,
}

export const nameFormSchema = z.object(nameInputFields)
export type NameForm = z.infer<typeof nameFormSchema>

/** 名前の 4 つの欄の間違いから、画面に出す文を選ぶ。空の欄の分は出さず、同じ文は 1 つにする */
export const nameErrorMessages = (errors: readonly { name?: string; message: string }[]) => [
  ...new Set(
    errors
      .filter(({ name = '', message }) => name in nameInputFields && message !== EMPTY)
      .map(({ message }) => message),
  ),
]
