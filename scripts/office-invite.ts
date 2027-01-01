// pnpm office:invite <メールアドレス>：事務局が 1 人もいないときに、最初の事務局を招待する（account.md 5.3）
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from '../server/db/schema/index.ts'
import { requireEnv } from '../server/utils/env.ts'
import { emailSchema } from '../shared/validation/invitation.ts'
import { inviteFirstOffice, type FirstOfficeResult } from './first-office.ts'

const MESSAGES: Record<FirstOfficeResult, string> = {
  SENT: '招待のメールを送りました。7 日以内に、メールのリンクから登録してください。',
  MAIL_FAILED: 'メールを送れませんでした。メールの設定を直して、もう一度動かしてください。',
  OFFICE_EXISTS: '事務局がもういるので、何もしませんでした。アプリの「招待」から招待してください。',
  ALREADY_REGISTERED: 'このメールアドレスは、もう登録されています。別のアドレスを使ってください。',
}

const email = emailSchema.safeParse(process.argv[2])
if (!email.success) {
  console.error('使い方：pnpm office:invite <メールアドレス>')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: requireEnv('MIGRATION_DATABASE_URL') })
try {
  const result = await inviteFirstOffice(drizzle(pool, { schema }), email.data)
  console.log(MESSAGES[result])
  if (result !== 'SENT') process.exitCode = 1
} finally {
  await pool.end()
}
