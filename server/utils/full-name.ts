import type { z } from 'zod'
import type { nameSchema } from '../../shared/validation/name.ts'

/** 名前の 4 つの項目に、表示用の「姓 名」とそのふりがなを足す。形は DB の制約でも確かめている（ER 図 3 章） */
export const withFullName = (names: z.infer<typeof nameSchema>) => ({
  ...names,
  name: `${names.familyName} ${names.givenName}`,
  nameKana: `${names.familyNameKana} ${names.givenNameKana}`,
})
