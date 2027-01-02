import { sql } from 'drizzle-orm'
import type { UserTransaction } from '../db/client.ts'
import { clubSettings, departments, memberships } from '../db/schema/index.ts'
import { apiError } from './api-error.ts'
import { formatPhone } from './phone.ts'

/** 事務局に見せる、クラブの代表番号と会員の人数（SCR-51） */
export async function readClubSettings(tx: UserTransaction) {
  const [club] = await tx
    .select({
      name: clubSettings.name,
      representativePhone: clubSettings.representativePhone,
      updatedAt: clubSettings.updatedAt,
    })
    .from(clubSettings)
  if (!club) throw apiError('NOT_FOUND')

  // 部門なし：事務局でなく、活動中の部門に 1 つも所属しない人
  const { rows } = await tx.execute<{ memberCount: number; noDepartmentCount: number }>(sql`
    SELECT count(*)::int AS "memberCount", (count(*) FILTER (WHERE NOT EXISTS (
      SELECT FROM ${memberships} other LEFT JOIN ${departments} d ON d.id = other.department_id
      WHERE other.user_id = member.user_id
        AND (other.role = 'OFFICE' OR (d.id IS NOT NULL AND d.closed_at IS NULL))
    )))::int AS "noDepartmentCount"
    FROM ${memberships} member WHERE member.role = 'CLUB_MEMBER'`)
  const phone = club.representativePhone
  return { ...club, representativePhone: phone && formatPhone(phone), ...rows[0]! }
}
