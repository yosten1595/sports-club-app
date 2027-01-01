import { createHash, randomBytes } from 'node:crypto'
import { ROLE_NAMES, type Role } from '../../shared/roles.ts'
import { requireEnv } from './env.ts'
import { escapeHtml, sendMail } from './mail.ts'

const VALID_DAYS = 7

/** DB に持つのは、この値だけ。DB の中身が漏れても、リンクは作れない */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** 新しいリンクの値と、DB に入れるもの。token は、メールに書くほかは、どこにも残さない */
export function createLink() {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000)
  return { token, stored: { tokenHash: hashToken(token), expiresAt } }
}

interface InvitationMail {
  email: string
  role: Role
  departmentName: string | null
  clubName: string | null
  token: string
  expiresAt: Date
}

const deadlineFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** 招待のメールを送る。送れなければ false */
export function sendInvitation(invitation: InvitationMail): Promise<boolean> {
  const { email, role, departmentName, token, expiresAt } = invitation
  const club = invitation.clubName ?? 'クラブ連絡アプリ'
  const url = new URL(`/invite/${token}`, requireEnv('APP_URL')).href
  const scope = [departmentName, ROLE_NAMES[role]].filter(Boolean).join('・')
  const lines = [
    `${club}から、クラブ連絡アプリに招待されました（${scope}）。`,
    '次のリンクを開いて、名前とパスワードを登録してください。',
  ]
  const notes = [
    `リンクは ${deadlineFormat.format(expiresAt)} まで使えます。期限が過ぎたら、事務局に送り直しを頼んでください。`,
    'リンクを開いた人が登録できるので、ほかの人に転送しないでください。',
    '心当たりがないときは、このメールを消してください。',
  ]
  const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`
  return sendMail({
    to: email,
    subject: `[${club}] クラブ連絡アプリへの招待`,
    text: [...lines, '', url, '', ...notes].join('\n'),
    html: [
      ...lines.map(paragraph),
      `<p><a href="${escapeHtml(url)}">登録する</a></p>`,
      ...notes.map(paragraph),
    ].join('\n'),
  })
}
