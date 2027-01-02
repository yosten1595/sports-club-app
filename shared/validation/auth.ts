import { z } from 'zod'

/** ログインの入力。形の間違いは「違います」とだけ返すので、ここでは空と長すぎるものだけを断る */
export const loginSchema = z.object({
  /** メールアドレスか、ログイン ID */
  account: z
    .string('メールアドレスかログイン ID を入力してください')
    .trim()
    .min(1, 'メールアドレスかログイン ID を入力してください')
    .max(254, 'メールアドレスかログイン ID が長すぎます'),
  password: z
    .string('パスワードを入力してください')
    .min(1, 'パスワードを入力してください')
    .max(128, 'パスワードは 128 文字までです'),
})

const PASSWORD_MESSAGE = 'パスワードは 8 文字以上で、英字と数字を入れてください'

/**
 * 新しく決めるパスワード（account.md 5.1）。
 * 半角だけにするのは、日本語入力のまま全角で登録して、あとでログインできなくなるのを防ぐため。
 */
export const newPasswordSchema = z
  .string(PASSWORD_MESSAGE)
  .regex(/^(?=.*[A-Za-z])(?=.*\d)[\x21-\x7e]{8,128}$/, PASSWORD_MESSAGE)
