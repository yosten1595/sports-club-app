import { z } from 'zod'
import { CLUB_ROLES, DEPARTMENT_ROLES, ROLES, type Role } from '../roles.ts'
import { idSchema } from './id.ts'

export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'] as const
/** 未登録・登録済み・期限切れ・取り消し */
export type InvitationStatus = (typeof INVITATION_STATUSES)[number]

/** その範囲で招待できるロール。部門なしは、クラブ会員か事務局 */
export const rolesFor = (departmentId: number | null): readonly Role[] =>
  departmentId === null ? CLUB_ROLES : DEPARTMENT_ROLES

/** 保護者を選べるのは、生徒か、部門なしの子ども（クラブ会員）の招待だけ */
export const takesGuardian = (role: Role) => role === 'STUDENT' || role === 'CLUB_MEMBER'

/** メールアドレス。小文字にそろえる（account.md 5.1） */
export const emailSchema = z
  .string('メールアドレスを入力してください')
  .trim()
  .toLowerCase()
  .max(254, 'メールアドレスの形が正しくありません')
  .pipe(z.email('メールアドレスの形が正しくありません'))

export const GUARDIAN_MESSAGE = 'この招待には保護者を結び付けられません'

export const invitationSchema = z
  .object({
    email: emailSchema,
    /** 部門なしなら null */
    departmentId: idSchema('範囲を選んでください').nullable(),
    role: z.enum(ROLES, 'ロールを選んでください'),
    guardianId: idSchema(GUARDIAN_MESSAGE).nullable().default(null),
  })
  .superRefine(({ departmentId, role, guardianId }, context) => {
    if (!rolesFor(departmentId).includes(role)) {
      context.addIssue({ code: 'custom', path: ['role'], message: 'ロールを選んでください' })
    }
    if (guardianId !== null && !takesGuardian(role)) {
      context.addIssue({ code: 'custom', path: ['guardianId'], message: GUARDIAN_MESSAGE })
    }
  })
