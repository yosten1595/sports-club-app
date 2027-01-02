import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { emailSchema } from './invitation.ts'
import { linkSchema } from './registration.ts'

/** 再設定のメールを頼むときの入力 */
export const resetRequestSchema = z.object({ email: emailSchema })

/** メールのリンクから、新しいパスワードにするときの入力 */
export const passwordResetSchema = linkSchema.extend({ password: newPasswordSchema })
export type PasswordReset = z.infer<typeof passwordResetSchema>
