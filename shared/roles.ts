/** 部門に付かないロール（クラブ全体のもの） */
export const CLUB_ROLES = ['CLUB_MEMBER', 'OFFICE'] as const

/** 部門ごとに付けるロール */
export const DEPARTMENT_ROLES = ['COACH', 'GUARDIAN', 'STUDENT'] as const

export const ROLES = [...CLUB_ROLES, ...DEPARTMENT_ROLES] as const

export type Role = (typeof ROLES)[number]

/** 画面やメールに出す名前 */
export const ROLE_NAMES: Record<Role, string> = {
  CLUB_MEMBER: 'クラブ会員',
  OFFICE: '事務局',
  COACH: '指導者',
  GUARDIAN: '保護者',
  STUDENT: '生徒',
}

/** 招待の内容の言い方：「サッカー部門の保護者」「クラブ会員（部門なし）」「事務局」 */
export const invitationLabel = (role: Role, departmentName: string | null) => {
  if (departmentName) return `${departmentName}の${ROLE_NAMES[role]}`
  return role === 'OFFICE' ? ROLE_NAMES.OFFICE : `${ROLE_NAMES[role]}（部門なし）`
}
