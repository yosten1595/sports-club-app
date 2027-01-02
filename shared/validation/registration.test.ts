import { describe, expect, it } from 'vitest'
import { registrationFormSchema, registrationSchema } from './registration.ts'

// 決まりは account.md 5.1
const valid = {
  token: 'token',
  familyName: '山田',
  givenName: '花子',
  familyNameKana: 'やまだ',
  givenNameKana: 'はなこ',
  password: 'password1',
}
/** 通れば保存する値、だめなら項目とメッセージ */
function check(values: object) {
  const result = registrationSchema.safeParse({ ...valid, ...values })
  if (result.success) return result.data
  return result.error.issues.map(({ path, message }) => [path.join('.'), message])
}

describe('姓・名', () => {
  it.each([
    ['前後の空白は取り除く', ' 山田　', '山田'],
    ['旧字体・異体字は、変えずに保存する', '髙﨑', '髙﨑'],
    ['正規化で別の字になる漢字も、変えない', '\uFA19谷', '\uFA19谷'],
    ['々・ー・「・」', '佐々木ジョー・リー', '佐々木ジョー・リー'],
    ['踊り字', 'みすゞ', 'みすゞ'],
    ['半角カタカナは全角にする', 'ｶﾞﾙｼｱ･ﾊﾟｰｸ', 'ガルシア・パーク'],
    ['分かれた濁点は 1 文字にする', 'た\u3099', 'だ'],
    ['20 文字', '𠮷'.repeat(20), '𠮷'.repeat(20)],
  ])('%s', (_, input, saved) => {
    expect(check({ familyName: input, givenName: input })).toMatchObject({
      familyName: saved,
      givenName: saved,
    })
  })

  it.each([
    '',
    '  ',
    '山'.repeat(21),
    'Smith',
    '山田2',
    '山 田',
    '山田😀',
    '山田!',
    '山\n田',
    null,
  ])('%j は 400', (input) => {
    expect(check({ familyName: input, givenName: input })).toEqual([
      ['familyName', '姓は、漢字・ひらがな・カタカナで入力してください'],
      ['givenName', '名は、漢字・ひらがな・カタカナで入力してください'],
    ])
  })
})

describe('ふりがな', () => {
  it.each([
    ['ヤマダ', 'やまだ'],
    ['ﾔﾏﾀﾞ', 'やまだ'],
    ['ヴァン・ジョー', 'ゔぁん・じょー'],
    ['あ'.repeat(20), 'あ'.repeat(20)],
  ])('%s は %s で保存する', (input, saved) => {
    expect(check({ familyNameKana: input, givenNameKana: input })).toMatchObject({
      familyNameKana: saved,
      givenNameKana: saved,
    })
  })

  it.each(['', 'あ'.repeat(21), '山田', 'yamada', 'やま だ'])('%j は 400', (input) => {
    expect(check({ familyNameKana: input, givenNameKana: input })).toEqual([
      ['familyNameKana', 'ふりがなは、ひらがなで入力してください'],
      ['givenNameKana', 'ふりがなは、ひらがなで入力してください'],
    ])
  })
})

describe('パスワード', () => {
  it.each(['abcdefg1', `${'a'.repeat(127)}1`, '1!"#$%&~A'])('%s は通る', (password) => {
    expect(check({ password })).toMatchObject({ password })
  })

  it.each([
    ['7 文字', 'abcdef1'],
    ['129 文字', `${'a'.repeat(128)}1`],
    ['英字だけ', 'abcdefgh'],
    ['数字だけ', '12345678'],
    ['全角', 'ａｂｃｄｅｆｇ１'],
    ['全角の混ざったもの', 'abcdefg1あ'],
    ['空白の入ったもの', ' abcdefg1'],
  ])('%sは 400', (_, password) => {
    expect(check({ password })).toEqual([
      ['password', 'パスワードは 8 文字以上で、英字と数字を入れてください'],
    ])
  })
})

describe('パスワード（確認）', () => {
  const errorsOf = (values: object) =>
    registrationFormSchema
      .safeParse({ ...valid, confirm: valid.password, ...values })
      .error?.issues.map(({ path, message }) => [path.join('.'), message])
  const mismatch = ['confirm', 'パスワードが一致しません']

  it('同じなら通る', () => expect(errorsOf({})).toBeUndefined())
  it('違えば知らせる', () => expect(errorsOf({ confirm: 'password2' })).toEqual([mismatch]))
  it('名前が間違っていても、一緒に知らせる', () => {
    expect(errorsOf({ familyName: '', confirm: '' })).toEqual([
      ['familyName', '姓は、漢字・ひらがな・カタカナで入力してください'],
      mismatch,
    ])
  })
  it('パスワードの形が間違っているときは、そちらだけを知らせる', () => {
    expect(errorsOf({ password: 'short', confirm: '' })).toEqual([
      ['password', 'パスワードは 8 文字以上で、英字と数字を入れてください'],
    ])
  })
})
