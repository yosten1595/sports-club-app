import { z } from 'zod'
import { newPasswordSchema } from './auth.ts'
import { nameFields, nameInputFields } from './name.ts'

/** メールのリンクの値。形が違っていても 400 にせず、使えないリンクとして扱う */
export const linkSchema = z.object({ token: z.string('リンクが正しくありません') })

/** 招待から登録するときの入力。メールアドレス・ロールは受け取らず、招待の内容を使う */
export const registrationSchema = linkSchema.extend({ ...nameFields, password: newPasswordSchema })
export type Registration = z.infer<typeof registrationSchema>

/** 登録の画面の入力。パスワード（確認）は、画面だけで確かめる（account.md 5.1） */
export const registrationFormSchema = registrationSchema
  .omit({ token: true })
  .extend({ ...nameInputFields, confirm: z.string() })
  .refine(({ password, confirm }) => password === confirm, {
    path: ['confirm'],
    message: 'パスワードが一致しません',
    // 名前が間違っていても、一緒に知らせる。パスワードの形が間違っているときは、そちらだけを知らせる
    when: ({ value }) =>
      newPasswordSchema.safeParse((value as { password?: unknown }).password).success,
  })
export type RegistrationForm = z.infer<typeof registrationFormSchema>
