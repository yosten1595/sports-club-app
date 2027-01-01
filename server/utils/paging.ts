import { z } from 'zod'

/** 続きを読む一覧（API の共通の決まり 6 章）の、受け取るもの。cursor は、前に返した最後の行の ID */
export const pageQuery = {
  cursor: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}

/** limit より 1 行多く読んだものから、一覧の応答を作る。多い 1 行は「続きがある」の印で、返さない */
export function toPage<T extends { id: number }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit)
  return { items, nextCursor: rows.length > limit ? String(items.at(-1)!.id) : null }
}
