import { createHmac } from 'node:crypto'
import { and, eq, lt, lte, or, sql } from 'drizzle-orm'
import { rateLimits } from '../../db/schema/index.ts'
import { requireEnv } from '../env.ts'
import { ipUnit } from './client-ip.ts'
import { authDb } from './database.ts'

interface Rule {
  name: string
  limit: number
  seconds: number
}

// 回数と時間は account.md 5.6 の表
const LOGIN_BY_ACCOUNT: Rule = { name: 'login-ip-account', limit: 5, seconds: 60 }
const LOGIN_BY_IP: Rule = { name: 'login-ip', limit: 100, seconds: 10 * 60 }
const RESET_BY_EMAIL: Rule = { name: 'reset-email', limit: 3, seconds: 60 * 60 }
const LINK_BY_IP: Rule = { name: 'link-ip', limit: 10, seconds: 60 }

/** IP アドレスやメールアドレスを残さないよう、秘密の鍵を使ったハッシュにする */
const hashKey = (rule: Rule, unit: string) =>
  createHmac('sha256', requireEnv('AUTH_SECRET')).update(`${rule.name}\n${unit}`).digest('hex')

type Hit =
  { allowed: true; keyHash: string; startedAt: Date } | { allowed: false; waitSeconds: number }

/**
 * 1 回と数える。上限に達していたら、数えずに断る。
 * 1 つの SQL で「確かめる」と「数える」を行うので、同時に何回送られても、上限を超えて通らない。
 */
async function hit(rule: Rule, unit: string): Promise<Hit> {
  const keyHash = hashKey(rule, unit)
  const now = new Date()
  const fresh = {
    count: 1,
    windowStartedAt: now,
    expiresAt: new Date(now.getTime() + rule.seconds * 1000),
  }
  const isOver = lte(rateLimits.expiresAt, now)
  const [counted] = await authDb()
    .insert(rateLimits)
    .values({ keyHash, ...fresh })
    .onConflictDoUpdate({
      target: rateLimits.keyHash,
      set: {
        count: sql`CASE WHEN ${isOver} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${isOver} THEN excluded.window_started_at ELSE ${rateLimits.windowStartedAt} END`,
        expiresAt: sql`CASE WHEN ${isOver} THEN excluded.expires_at ELSE ${rateLimits.expiresAt} END`,
      },
      setWhere: or(isOver, lt(rateLimits.count, rule.limit)),
    })
    .returning()
  if (counted) return { allowed: true, keyHash, startedAt: counted.windowStartedAt }

  const [full] = await authDb().select().from(rateLimits).where(eq(rateLimits.keyHash, keyHash))
  const rest = full ? Math.ceil((full.expiresAt.getTime() - now.getTime()) / 1000) : 1
  return { allowed: false, waitSeconds: Math.max(rest, 1) }
}

/** 数えた 1 回を取り消す。そのあとに時間が過ぎて数え直しになっていたら、何もしない */
async function undo({ keyHash, startedAt }: Extract<Hit, { allowed: true }>) {
  await authDb()
    .update(rateLimits)
    .set({ count: sql`greatest(${rateLimits.count} - 1, 0)` })
    .where(and(eq(rateLimits.keyHash, keyHash), eq(rateLimits.windowStartedAt, startedAt)))
}

/** 数えた結果。上限を超えていたら待つ秒数、そうでなければ、成功したときに呼んで取り消すもの */
type Counted = { waitSeconds: number } | { succeeded: () => Promise<void> }

/**
 * ログインを 1 回と数える。**パスワードを確かめる前に**呼び、成功したら succeeded を呼んで取り消す。
 * あとから数えると、同時に送られたときに、数える前にすべて通ってしまう（account.md 5.6）。
 */
export async function countLogin(ip: string, account: string): Promise<Counted> {
  const unit = ipUnit(ip)
  const byAccount = await hit(LOGIN_BY_ACCOUNT, `${unit}\n${account.toLowerCase()}`)
  if (!byAccount.allowed) return { waitSeconds: byAccount.waitSeconds }

  const byIp = await hit(LOGIN_BY_IP, unit)
  if (!byIp.allowed) {
    await undo(byAccount)
    return { waitSeconds: byIp.waitSeconds }
  }
  return {
    async succeeded() {
      await authDb().delete(rateLimits).where(eq(rateLimits.keyHash, byAccount.keyHash))
      await undo(byIp)
    },
  }
}

/**
 * 再設定のメールを頼むのを 1 回と数える。上限を超えていたら、待つ秒数を返す。
 * 登録の有無に関係なく数え、取り消さない（429 になるかどうかで、登録の有無が分からないように）。
 */
export async function countResetRequest(email: string): Promise<number | undefined> {
  const byEmail = await hit(RESET_BY_EMAIL, email)
  return byEmail.allowed ? undefined : byEmail.waitSeconds
}

/** 招待・パスワードの再設定のリンクを使うのを 1 回と数える。**確かめる前に**呼び、使えるリンクなら succeeded で取り消す */
export async function countLink(ip: string): Promise<Counted> {
  const byIp = await hit(LINK_BY_IP, ipUnit(ip))
  return byIp.allowed ? { succeeded: () => undo(byIp) } : { waitSeconds: byIp.waitSeconds }
}
