import { expect, it } from 'vitest'
import { phoneSchema } from './phone.ts'

const check = (phone: string | null) =>
  phoneSchema.safeParse({ phone, phonePublic: false }).data?.phone

it.each([
  ['0312345678', '0312345678'],
  ['09012345678', '09012345678'],
  ['090-1234-5678', '09012345678'],
  [' 090 1234 5678 ', '09012345678'],
  ['', null],
  [' - ', null],
])('%j は %j で保存する。画面が送る、直したあとの値も通る', (input, saved) => {
  expect(check(input)).toBe(saved)
  expect(check(saved)).toBe(saved)
})

it.each(['031234567', '090123456789', '19012345678', '０９０１２３４５６７８', '0901234567a'])(
  '%j は断る',
  (input) => expect(check(input)).toBeUndefined(),
)
