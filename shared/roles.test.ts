import { describe, expect, it } from 'vitest'
import { invitationLabel, roleSummary, type Role } from './roles.ts'

it.each([
  ['GUARDIAN', 'サッカー部門', 'サッカー部門の保護者'],
  ['CLUB_MEMBER', null, 'クラブ会員（部門なし）'],
  ['OFFICE', null, '事務局'],
] as const)('招待の内容の言い方：%s・%s', (role, departmentName, expected) => {
  expect(invitationLabel(role, departmentName)).toBe(expected)
})

describe('所属を 1 行で', () => {
  const member = { role: 'CLUB_MEMBER', departmentId: null, departmentName: null } as const
  const inDepartment = (role: Role, departmentName: string) => ({
    role,
    departmentId: 1,
    departmentName,
  })

  it('事務局を先にして、部門の所属を並びのとおりに出す', () => {
    const memberships = [
      inDepartment('COACH', 'サッカー部門'),
      inDepartment('GUARDIAN', '陸上部門'),
      member,
      { ...member, role: 'OFFICE' as const },
    ]
    expect(roleSummary(memberships, false)).toBe('事務局・サッカー部門の指導者・陸上部門の保護者')
  })

  it('部門がなければ、子どもかどうかを添える', () => {
    expect(roleSummary([member], false)).toBe('部門なしの会員')
    expect(roleSummary([member], true)).toBe('部門なしの会員（子ども）')
  })
})
