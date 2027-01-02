import { z } from 'zod'
import { phoneNumber } from './phone.ts'

const NAME_MESSAGE = '部門の名前を 30 文字以内で入力してください'

/** 部門の名前・代表番号（organization.md 5.1） */
export const departmentSchema = z.object({
  name: z
    .string(NAME_MESSAGE)
    .trim()
    // 制御文字（改行など）は断る。u を付けると、「𠮷」のような字も 1 文字と数える
    .regex(/^\P{Cc}{1,30}$/u, NAME_MESSAGE),
  /** なければ null */
  representativePhone: phoneNumber,
})

/** クラブの代表番号 */
export const clubSettingsSchema = departmentSchema.pick({ representativePhone: true })
