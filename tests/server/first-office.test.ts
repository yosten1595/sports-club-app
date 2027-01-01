import { eq } from 'drizzle-orm'
import { expect, it, vi } from 'vitest'
import { inviteFirstOffice } from '../../scripts/first-office.ts'
import { invitations, memberships } from '../../server/db/schema/index.ts'
import { hashToken } from '../../server/utils/invitation-link.ts'
import { useTestDatabase } from '../support/database.ts'
import { createMember } from '../support/factories.ts'
import { mailbox } from '../support/mail.ts'

vi.mock('nodemailer', () => import('../support/mail.ts'))
process.env.APP_URL = 'https://club.example.com'

const database = useTestDatabase()
const all = () => database.db.select().from(invitations).orderBy(invitations.id)

it('事務局がいない間だけ招待でき、やり直すと前の招待は使えなくなる', async () => {
  expect(await inviteFirstOffice(database.db, 'first@example.com')).toBe('SENT')
  expect(await inviteFirstOffice(database.db, 'second@example.com')).toBe('SENT')
  const [first, second] = await all()
  expect(first!.revokedAt).not.toBeNull()
  expect(second).toMatchObject({
    email: 'second@example.com',
    role: 'OFFICE',
    departmentId: null,
    invitedBy: null,
    revokedAt: null,
    sentAt: expect.any(Date),
    tokenHash: hashToken(mailbox.token('second@example.com')!),
  })

  // 登録済みの人には送らない
  const member = await createMember(database.db)
  expect(await inviteFirstOffice(database.db, member.email!)).toBe('ALREADY_REGISTERED')

  // やめた事務局は、数えない
  await createMember(database.db, { deletedAt: new Date() }, [['OFFICE']])
  const left = await createMember(database.db, {}, [['OFFICE']])
  await database.db.delete(memberships).where(eq(memberships.userId, left.id))
  await database.db.insert(memberships).values({ userId: left.id, role: 'OFFICE' })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mailbox.failure = new Error('つながらない')
  expect(await inviteFirstOffice(database.db, 'third@example.com')).toBe('MAIL_FAILED')
  mailbox.failure = undefined

  // 1 人でもいれば、何もしない
  await createMember(database.db, {}, [['OFFICE']])
  const before = await all()
  expect(await inviteFirstOffice(database.db, 'fourth@example.com')).toBe('OFFICE_EXISTS')
  expect(await all()).toEqual(before)
  expect(mailbox.last('fourth@example.com')).toBeUndefined()
})
