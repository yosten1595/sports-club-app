import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { nameFields, nameInputFields } from './name.ts'

/** メールのリンクの値。形が違っていても 400 にせず、使えないリンクとして扱う */
export const linkSchema = z.object({ token: z.string('リンクが正しくありません') })

/** 招待から登録するときの入力。メールアドレス・ロールは受け取らず、招待の内容を使う */
export const registrationSchema = linkSchema.extend({ ...nameFields, password: newPasswordSchema })
export type Registration = z.infer<typeof registrationSchema>

/** パスワード（確認）が同じかを確かめる、refine の引数。画面だけで確かめる（account.md 5.1） */
export const confirmedPassword = [
  ({ password, confirm }: { password: string; confirm: string }) => password === confirm,
  {
    path: ['confirm'],
    message: 'パスワードが一致しません',
    // ほかの欄が間違っていても、一緒に知らせる。パスワードの形が間違っているときは、そちらだけを知らせる
    when: ({ value }: { value: unknown }) =>
      newPasswordSchema.safeParse((value as { password?: unknown }).password).success,
  },
] satisfies [unknown, unknown]

/** 登録の画面の入力 */
export const registrationFormSchema = registrationSchema
  .omit({ token: true })
  .extend({ ...nameInputFields, confirm: z.string() })
  .refine(...confirmedPassword)
export type RegistrationForm = z.infer<typeof registrationFormSchema>
