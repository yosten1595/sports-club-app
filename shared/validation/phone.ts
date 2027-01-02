import { z } from 'zod'

const MESSAGE = '電話番号の形が正しくありません'

/** 電話番号。ハイフンと空白を取り除いて保存する。空なら null（account.md 5.1）。画面は、ここを通した null を送る */
export const phoneNumber = z
  .string(MESSAGE)
  .nullable()
  .transform((text) => text?.replace(/[-\s]/g, '') || null)
  .pipe(
    z
      .string()
      .regex(/^0\d{9,10}$/, MESSAGE)
      .nullable(),
  )

/** 自分の携帯番号と、連絡先に載せるか */
export const phoneSchema = z
  .object({
    phone: phoneNumber,
    phonePublic: z.boolean('連絡先に載せるかを選んでください'),
  })
  .refine(({ phone, phonePublic }) => phone || !phonePublic, {
    path: ['phonePublic'],
    message: '載せるには携帯番号を入力してください',
  })
