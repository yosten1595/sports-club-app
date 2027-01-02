import { expect, it } from 'vitest'
import { formatPhone } from '../../server/utils/phone.ts'

// 番号の見せ方は calendar-contacts.md 5.9
it.each([
  ['09012345678', '090-1234-5678'],
  ['0312345678', '03-1234-5678'],
  ['0451234567', '045-123-4567'],
  ['0466123456', '0466-12-3456'],
  ['0499212345', '04992-1-2345'],
  ['0120000111', '0120-000-111'],
  ['08001234567', '0800-123-4567'],
])('%s は、市外局番に合わせて %s と区切る', (phone, expected) => {
  expect(formatPhone(phone)).toBe(expected)
})

it('知らない番号は、区切らずにそのまま出す', () => {
  expect(formatPhone('0000000000')).toBe('0000000000')
})
