import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { departments, memberships, users } from '../../db/schema/index.ts'
import { withUser } from '../../utils/db.ts'
import { isPossibleGuardian } from '../../utils/guardian.ts'
import { nameIncludes, searchKey } from '../../utils/name-search.ts'
import { requireOffice } from '../../utils/require-office.ts'
import { readValidQuery } from '../../utils/validate.ts'

const LIMIT = 10
const querySchema = z.object({
  q: z.string().max(50).transform(searchKey).pipe(z.string().min(1)),
})

/** 保護者として結び付けられる人を、名前・ふりがなで探す（ADM-03。organization.md 5.5） */
export default defineEventHandler(async (event) => {
  const userId = await requireOffice(event)
  const { q } = readValidQuery(event, querySchema)
  return withUser(userId, async (tx) => {
    const found = await tx
      .select({ id: users.id, name: users.name, nameKana: users.nameKana })
      .from(users)
      .where(and(isPossibleGuardian, nameIncludes(q)))
      .orderBy(asc(users.nameKana), asc(users.id))
      .limit(LIMIT + 1)
    const people = found.slice(0, LIMIT)

    // 同じ名前の人を見分けられるように、所属も返す。閉鎖した部門は出さない
    const roles = await tx
      .select({
        userId: memberships.userId,
        role: memberships.role,
        departmentName: departments.name,
      })
      .from(memberships)
      .leftJoin(departments, eq(departments.id, memberships.departmentId))
      .where(
        and(
          inArray(
            memberships.userId,
            people.map(({ id }) => id),
          ),
          isNull(departments.closedAt),
        ),
      )
      .orderBy(asc(departments.sortOrder), asc(memberships.id))
    return {
      items: people.map((person) => ({
        ...person,
        memberships: roles
          .filter((row) => row.userId === person.id)
          .map(({ role, departmentName }) => ({ role, departmentName })),
      })),
      hasMore: found.length > LIMIT,
    }
  })
})
