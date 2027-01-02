import { expect, it } from 'vitest'
import { z } from 'zod'
import { nameErrorMessages, nameInputFields } from './name.ts'

const schema = z.object(nameInputFields)
const valid = {
  familyName: '山田',
  givenName: '花子',
  familyNameKana: 'やまだ',
  givenNameKana: 'はなこ',
}
const KANA = 'ふりがなは、ひらがなで入力をお願いします'
const NAME = '姓・名に使えない文字が入っています'

it.each([
  ['空の欄だけなら、文は出さない', { familyName: '', familyNameKana: ' ' }, []],
  ['カタカナのふりがな', { familyNameKana: 'ヤマダ', givenNameKana: 'ハナコ' }, [KANA]],
  ['漢字のふりがな', { givenNameKana: '花子' }, [KANA]],
  ['英字の姓と名', { familyName: 'Smith', givenName: 'John' }, [NAME]],
  ['両方', { givenName: 'John', givenNameKana: 'john', familyName: '' }, [NAME, KANA]],
])('画面の名前の欄：%s', (_, values, expected) => {
  const result = schema.safeParse({ ...valid, ...values })
  // 文を出さないときも、先には進めない
  expect(result.success).toBe(false)
  const errors = result.error!.issues.map(({ path, message }) => ({
    name: path.join('.'),
    message,
  }))
  expect(nameErrorMessages(errors)).toEqual(expected)
})

it('正しければ通る', () => {
  expect(schema.parse({ ...valid, familyName: ' ｶﾞﾙｼｱ ' })).toEqual({
    ...valid,
    familyName: 'ガルシア',
  })
})
