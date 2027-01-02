import { createTransport } from 'nodemailer'
import { requireEnv } from './env.ts'

export interface Mail {
  to: string
  subject: string
  text: string
  html: string
}

/** HTML の中に文字を入れるときに使う。部門の名前などに < が入っていても、そのまま文字として出す */
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

/**
 * メールを送る。送れなければ false。画面を待たせすぎないよう、つながらないときは早めにあきらめる。
 * 手元では Mailpit が受け取る。本番で使うサービスは、本番環境と一緒に決める（技術構成書 10 章）。
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  try {
    const transport = createTransport({
      host: requireEnv('SMTP_HOST'),
      port: Number(requireEnv('SMTP_PORT')),
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    })
    await transport.sendMail({ from: requireEnv('MAIL_FROM'), ...mail })
    return true
  } catch (error) {
    // エラーの文には宛先のアドレスが入ることがあるので、種類だけを残す（API の共通の決まり 12 章）
    const { code, responseCode } = error as { code?: string; responseCode?: number }
    console.error('[メール] 送れませんでした：', code ?? '設定の間違い', responseCode ?? '')
    return false
  }
}

interface LinkMail {
  to: string
  subject: string
  /** リンクの前に書く文 */
  lines: string[]
  /** アプリの中の URL（/invite/… など） */
  path: string
  /** HTML のメールで、リンクに付ける名前 */
  label: string
  /** リンクの後ろに書く文 */
  notes: string[]
}

/** リンクを開いてもらうメールを、テキストと HTML の両方で送る。送れなければ false */
export function sendLinkMail({ to, subject, lines, path, label, notes }: LinkMail) {
  const url = new URL(path, requireEnv('APP_URL')).href
  const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`
  return sendMail({
    to,
    subject,
    text: [...lines, '', url, '', ...notes].join('\n'),
    html: [
      ...lines.map(paragraph),
      `<p><a href="${escapeHtml(url)}">${escapeHtml(label)}</a></p>`,
      ...notes.map(paragraph),
    ].join('\n'),
  })
}

const deadlineFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** メールに書く期限（日本時間） */
export const formatDeadline = (date: Date) => deadlineFormat.format(date)
