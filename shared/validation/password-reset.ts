import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { emailSchema } from './invitation.ts'
import { confirmedPassword, linkSchema } from './registration.ts'

/** 再設定のメールを頼むときの入力 */
export const resetRequestSchema = z.object({ email: emailSchema })

/** 再設定のメールを頼む画面の入力。ログイン ID を入れた人には、形の間違いではなく、どうすればよいかを知らせる */
export const resetRequestFormSchema = z.object({
  email: z
    .string()
    .refine((text) => !text.trim() || text.includes('@'), {
      message: 'ログイン ID で使っている人は、保護者にパスワードを設定し直してもらってください',
    })
    .pipe(emailSchema),
})
export type ResetRequest = z.output<typeof resetRequestFormSchema>

/** メールのリンクから、新しいパスワードにするときの入力 */
export const passwordResetSchema = linkSchema.extend({ password: newPasswordSchema })
export type PasswordReset = z.infer<typeof passwordResetSchema>

/** 新しいパスワードを決める画面の入力 */
export const passwordResetFormSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine(...confirmedPassword)
export type PasswordResetForm = z.infer<typeof passwordResetFormSchema>
