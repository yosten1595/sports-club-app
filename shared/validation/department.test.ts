import { expect, it } from 'vitest'
import { departmentSchema } from './department.ts'

const check = (name: unknown) =>
  departmentSchema.safeParse({ name, representativePhone: null }).data?.name

it.each([
  ['陸', '陸'],
  ['　陸上 部門 ', '陸上 部門'],
  ['あ'.repeat(30), 'あ'.repeat(30)],
  ['𠮷'.repeat(30), '𠮷'.repeat(30)],
])('部門の名前 %j は、前後の空白を取って通す', (input, saved) => {
  expect(check(input)).toBe(saved)
})

it.each(['', ' 　', 'あ'.repeat(31), '陸上\n部門', '陸上\u0000', null])(
  '部門の名前 %j は断る',
  (input) => expect(check(input)).toBeUndefined(),
)
