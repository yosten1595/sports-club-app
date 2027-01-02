import { createHash, randomBytes } from 'node:crypto'
import { ROLE_NAMES, type Role } from '../../shared/roles.ts'
import { formatDeadline, sendLinkMail } from './mail.ts'

const WEEK = 7 * 24 * 60 * 60 * 1000

/** DB に持つのは、この値だけ。DB の中身が漏れても、リンクは作れない */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * 新しいリンクの値と、DB に入れるもの。token は、メールに書くほかは、どこにも残さない。
 * validMs は使える長さ（ミリ秒）で、書かなければ招待の 7 日。
 */
export function createLink(validMs = WEEK) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + validMs)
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

/** 招待のメールを送る。送れなければ false */
export function sendInvitation(invitation: InvitationMail): Promise<boolean> {
  const { email, role, departmentName, token, expiresAt } = invitation
  const club = invitation.clubName ?? 'クラブ連絡アプリ'
  const scope = [departmentName, ROLE_NAMES[role]].filter(Boolean).join('・')
  return sendLinkMail({
    to: email,
    subject: `[${club}] クラブ連絡アプリへの招待`,
    lines: [
      `${club}から、クラブ連絡アプリに招待されました（${scope}）。`,
      '次のリンクを開いて、名前とパスワードを登録してください。',
    ],
    path: `/invite/${token}`,
    label: '登録する',
    notes: [
      `リンクは ${formatDeadline(expiresAt)} まで使えます。期限が過ぎたら、事務局に送り直しを頼んでください。`,
      'リンクを開いた人が登録できるので、ほかの人に転送しないでください。',
      '心当たりがないときは、このメールを消してください。',
    ],
  })
}
