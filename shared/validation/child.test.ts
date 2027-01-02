import { expect, it } from 'vitest'
import { loginIdSchema } from './child.ts'

// 決まりは account.md 5.1
it.each([
  ['abcd', 'abcd'],
  ['a'.repeat(20), 'a'.repeat(20)],
  [' Taro01 ', 'taro01'],
  ['1234', '1234'],
])('%j は %j として保存する', (input, saved) => {
  expect(loginIdSchema.parse(input)).toBe(saved)
})

it.each([
  'abc',
  'a'.repeat(21),
  'taro@1',
  'taro_1',
  'taro-1',
  'ta ro1',
  'ｔａｒｏ１',
  // 小文字にすると、ふつうの k になる記号（ケルビン）
  '\u212Aaro',
  'たろう01',
  '',
  null,
])('%j は使えない', (input) => {
  expect(loginIdSchema.safeParse(input).error?.issues.map(({ message }) => message)).toEqual([
    'ログイン ID は 4〜20 文字の半角英数字で入力してください',
  ])
})
