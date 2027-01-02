import { expect, it } from 'vitest'
import { invitationLabel } from './roles.ts'

it.each([
  ['GUARDIAN', 'サッカー部門', 'サッカー部門の保護者'],
  ['CLUB_MEMBER', null, 'クラブ会員（部門なし）'],
  ['OFFICE', null, '事務局'],
] as const)('招待の内容の言い方：%s・%s', (role, departmentName, expected) => {
  expect(invitationLabel(role, departmentName)).toBe(expected)
})
