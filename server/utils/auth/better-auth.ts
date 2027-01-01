import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { username } from 'better-auth/plugins'
import { and, eq, isNull } from 'drizzle-orm'
import { accounts, memberships, sessions, users } from '../../db/schema/index.ts'
import { requireEnv } from '../env.ts'
import { authDb } from './database.ts'

const DAY = 24 * 60 * 60

/** サーバーの中で IP アドレスを渡すための名前。利用者から届いたヘッダーは渡さない（session.ts） */
export const CLIENT_IP_HEADER = 'x-internal-client-ip'

/** 在籍中か。クラブをやめると、クラブ会員の所属が消え、deleted_at が入る */
export async function isActiveMember(userId: number): Promise<boolean> {
  const rows = await authDb()
    .select({ id: users.id })
    .from(users)
    .innerJoin(
      memberships,
      and(eq(memberships.userId, users.id), eq(memberships.role, 'CLUB_MEMBER')),
    )
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
  return rows.length > 0
}

function create() {
  const secret = requireEnv('AUTH_SECRET')
  if (secret.length < 32) throw new Error('AUTH_SECRET は 32 文字以上にしてください')

  return betterAuth({
    baseURL: requireEnv('APP_URL'),
    secret,
    database: drizzleAdapter(authDb(), { provider: 'pg', schema: { users, accounts, sessions } }),
    // 自分で登録する機能は使わない（招待制）
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: { modelName: 'users' },
    account: { modelName: 'accounts' },
    session: {
      modelName: 'sessions',
      expiresIn: 30 * DAY,
      // 使っていれば、1 日に 1 回だけ期限を延ばす
      updateAge: DAY,
      // true にすると、消したセッションがしばらく使えてしまう（account.md 5.4）
      cookieCache: { enabled: false },
    },
    plugins: [
      username({
        displayUsername: false,
        minUsernameLength: 4,
        maxUsernameLength: 20,
        usernameValidator: (value) => /^[a-zA-Z0-9]+$/.test(value),
        schema: { user: { fields: { username: 'loginId' } } },
      }),
    ],
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            // やめた人は、パスワードが合っていてもログインできない
            if (!(await isActiveMember(Number(session.userId)))) throw new APIError('UNAUTHORIZED')
            return {
              data: {
                ...session,
                ipAddress: session.ipAddress || null,
                userAgent: session.userAgent?.slice(0, 255) || null,
              },
            }
          },
        },
      },
    },
    // 回数の制限は自分で数える（rate-limit.ts）
    rateLimit: { enabled: false },
    advanced: {
      // generateId：連番の ID を使う。validateSchema：使わない列を作っていないので切る（account.md 8.1）
      database: { generateId: 'serial', validateSchema: false },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    telemetry: { enabled: false },
    // 追加の情報には、メールアドレスなどが入りうるので、文だけを残す（API の共通の決まり 12 章）
    logger: {
      level: 'error',
      log: (_level, message) => console.error('[Better Auth]', message),
    },
  })
}

let created: ReturnType<typeof create> | undefined

/** サーバーの中から呼ぶ Better Auth。Better Auth の API は公開しない（account.md 7 章） */
export const auth = () => (created ??= create())
