// メールを送る部品（nodemailer）の偽物。テストのファイルの先頭で、次のように入れ替えて使う
//   vi.mock('nodemailer', () => import('../../support/mail.ts'))
import type { Mail } from '../../server/utils/mail.ts'

Object.assign(process.env, {
  SMTP_HOST: 'smtp.invalid',
  SMTP_PORT: '1',
  MAIL_FROM: 'クラブ連絡アプリ <no-reply@example.com>',
})

export const mailbox = {
  sent: [] as Mail[],
  /** 入れておくと、送るたびにこのエラーで失敗する */
  failure: undefined as Error | undefined,
  /** そのアドレスに最後に届いたメール */
  last: (to: string) => mailbox.sent.findLast((mail) => mail.to === to),
  /** そのアドレスに最後に届いたメールの、リンク（招待・パスワードの再設定）の値 */
  token: (to: string) =>
    /\/(?:invite|password\/reset)\/([\w-]+)$/m.exec(mailbox.last(to)?.text ?? '')?.[1],
}

export const createTransport = () => ({
  async sendMail(mail: Mail) {
    if (mailbox.failure) throw mailbox.failure
    mailbox.sent.push(mail)
  },
})
