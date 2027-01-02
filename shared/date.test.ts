import { expect, it } from 'vitest'
import { formatDate, formatDay, formatTime } from './date.ts'

it.each([
  ['2026-12-31T15:05:00.000Z', '2027/01/01', '1/1(金)', '0:05'],
  ['2026-12-31T14:59:59.000Z', '2026/12/31', '12/31(木)', '23:59'],
])('%s を、日本時間で出す', (iso, date, day, time) => {
  expect([formatDate(iso), formatDay(iso), formatTime(iso)]).toEqual([date, day, time])
})
