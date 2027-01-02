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

const nameSchema = (label: string) => {
  const message = `${label}は、漢字・ひらがな・カタカナで入力してください`
  return z.string(message).trim().overwrite(normalizeKana).regex(NAME, message)
}

const KANA_MESSAGE = 'ふりがなは、ひらがなで入力してください'
const kanaSchema = z
  .string(KANA_MESSAGE)
  .trim()
  .overwrite((text) => toHiragana(normalizeKana(text)))
  .regex(KANA, KANA_MESSAGE)

/** 名前の 4 つの項目（account.md 5.1）。登録・子の作成・名前の変更で使う */
export const nameFields = {
  familyName: nameSchema('姓'),
  givenName: nameSchema('名'),
  familyNameKana: kanaSchema,
  givenNameKana: kanaSchema,
}
