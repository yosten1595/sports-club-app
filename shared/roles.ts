/** 部門に付かないロール（クラブ全体のもの） */
export const CLUB_ROLES = ['CLUB_MEMBER', 'OFFICE'] as const

/** 部門ごとに付けるロール */
export const DEPARTMENT_ROLES = ['COACH', 'GUARDIAN', 'STUDENT'] as const

export const ROLES = [...CLUB_ROLES, ...DEPARTMENT_ROLES] as const

export type Role = (typeof ROLES)[number]
