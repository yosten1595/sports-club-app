import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { nameFields } from './name.ts'

/** メールのリンクの値。形が違っていても 400 にせず、使えないリンクとして扱う */
export const linkSchema = z.object({ token: z.string('リンクが正しくありません') })

/** 招待から登録するときの入力。メールアドレス・ロールは受け取らず、招待の内容を使う */
export const registrationSchema = linkSchema.extend({ ...nameFields, password: newPasswordSchema })
export type Registration = z.infer<typeof registrationSchema>
