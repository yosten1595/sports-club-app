import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { idSchema } from './id.ts'
import { nameFields, nameInputFields } from './name.ts'
import { confirmedPassword } from './registration.ts'

const LOGIN_ID_MESSAGE = 'ログイン ID は 4〜20 文字の半角英数字で入力してください'
export const AFFILIATION_MESSAGE = '所属を選んでください'

/** ログイン ID。小文字にそろえる（account.md 5.1） */
export const loginIdSchema = z
  .string(LOGIN_ID_MESSAGE)
  .trim()
  .regex(/^[A-Za-z0-9]{4,20}$/, LOGIN_ID_MESSAGE)
  .toLowerCase()

/** 子のアカウントを作るときの入力 */
export const childSchema = z.object({
  ...nameFields,
  loginId: loginIdSchema,
  password: newPasswordSchema,
  /** その部門の生徒にする。部門なしなら null */
  departmentId: idSchema(AFFILIATION_MESSAGE).nullable(),
})
export type NewChild = z.infer<typeof childSchema>

/** 子のアカウントを作る画面の入力 */
export const childFormSchema = childSchema
  .extend({ ...nameInputFields, confirm: z.string() })
  .refine(...confirmedPassword)
export type ChildForm = z.infer<typeof childFormSchema>

/** 子のパスワードを設定し直すときの入力 */
export const childPasswordSchema = z.object({ password: newPasswordSchema })
