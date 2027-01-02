import { or, sql, type SQL } from 'drizzle-orm'
import { users } from '../db/schema/index.ts'

const letters = (from: number, to: number) =>
  String.fromCharCode(...Array.from({ length: to - from + 1 }, (_, i) => from + i))
const KATAKANA = letters(0x30a1, 0x30f6)
const HIRAGANA = letters(0x3041, 0x3096)

/** 探す文字を、下の nameIncludes が比べる形にそろえる：全角・半角とカタカナ・ひらがなを同じにし、空白を除く */
export const searchKey = (text: string) =>
  text
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(/[\u30a1-\u30f6]/g, (letter) => HIRAGANA[KATAKANA.indexOf(letter)]!)

/** 名前かふりがなの一部が合う、users の条件（画面設計書 SCR-32 と同じ探し方）。key は searchKey で作る */
export const nameIncludes = (key: string): SQL | undefined =>
  or(
    ...[users.name, users.nameKana].map(
      (column) =>
        // LIKE と違い、% や _ も、ただの文字として探す
        sql`strpos(translate(replace(normalize(${column}, NFKC), ' ', ''), ${KATAKANA}, ${HIRAGANA}), ${key}) > 0`,
    ),
  )
