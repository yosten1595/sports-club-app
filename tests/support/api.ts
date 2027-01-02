import { globSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  createApp,
  createRouter,
  toWebHandler,
  type EventHandler,
  type H3Error,
  type H3Event,
  type HTTPMethod,
} from 'h3'
import { beforeAll } from 'vitest'
import type { useTestDatabase } from './database.ts'

export const APP_ORIGIN = 'https://club.example.com'

const API_DIRECTORY = fileURLToPath(new URL('../../server/api', import.meta.url))

/** server/api/ のファイルの名前から、メソッドと URL を決める（Nitro と同じ決まり） */
export const apiRoutes = globSync('**/*.ts', { cwd: API_DIRECTORY })
  .map((file) => {
    const path = file.replaceAll('\\', '/')
    const [, name, method] = /^(.*?)(?:\.(get|post|patch|delete))?\.ts$/.exec(path)!
    const url = `/api/${name}`
      .replace(/\/index$/, '')
      .replace(/\[\.\.\.\w+\]/, '**')
      .replace(/\[(\w+)\]/g, ':$1')
    return { file: resolve(API_DIRECTORY, file), method: method?.toUpperCase(), url }
  })
  .sort((a, b) => a.url.localeCompare(b.url))

interface RequestOptions {
  body?: unknown
  cookie?: string
  ip?: string
  headers?: Record<string, string>
}

/**
 * API を、ログインの確かめ・エラーの形も含めて、本物と同じ順番で動かす。サーバーは立てないので速く、時刻も固定できる。
 * DB は useTestDatabase のもの。onRequest には、server/plugins/ で入れる処理を渡せる。
 */
export function useTestApi(
  database: ReturnType<typeof useTestDatabase>,
  onRequest?: (event: H3Event) => void,
) {
  let handle: ReturnType<typeof toWebHandler>

  beforeAll(async () => {
    process.env.DATABASE_URL = database.appUserUrl
    process.env.AUTH_DATABASE_URL = database.authUserUrl
    process.env.APP_URL = APP_ORIGIN
    process.env.AUTH_SECRET = 'test-secret-test-secret-test-secret'

    const load = async (file: string) =>
      (await import(/* @vite-ignore */ pathToFileURL(file).href)).default as EventHandler
    const onError = (await import('../../server/error-handler.ts')).default
    const app = createApp({
      onRequest,
      onError: (error, event) => onError(error as H3Error, event),
    })
    app.use(await load(resolve(API_DIRECTORY, '../middleware/api.ts')))
    const router = createRouter({ preemptive: true })
    for (const { file, method, url } of apiRoutes) {
      router.add(url, await load(file), method?.toLowerCase() as Lowercase<HTTPMethod> | undefined)
    }
    handle = toWebHandler(app.use(router))
  })

  async function request(method: string, path: string, options: RequestOptions = {}) {
    const { body, cookie, ip = '192.0.2.1', headers = {} } = options
    const response = await handle(
      new Request(APP_ORIGIN + path, {
        method,
        headers: {
          origin: APP_ORIGIN,
          'content-type': 'application/json',
          ...(cookie && { cookie }),
          ...headers,
        },
        body:
          body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
      { clientAddress: ip },
    )
    const text = await response.text()
    return {
      status: response.status,
      headers: response.headers,
      body: text ? JSON.parse(text) : null,
      /** 次のリクエストに付ける Cookie */
      cookie: response.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; '),
    }
  }

  return {
    request,
    login: (account: string, password: string, options: Omit<RequestOptions, 'body'> = {}) =>
      request('POST', '/api/auth/login', { ...options, body: { account, password } }),
  }
}
