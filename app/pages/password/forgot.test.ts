import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/vue'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ForgotPage from './forgot.vue'

const { answer } = vi.hoisted(() => ({ answer: vi.fn() }))
registerEndpoint('/api/auth/password-reset/request', {
  method: 'POST',
  handler: async (event: H3Event) => answer(await readBody(event), event),
})

const SENT = /登録されているアドレスなら、再設定のメールを送りました/
const email = () => screen.getByLabelText<HTMLInputElement>('メールアドレス')
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: '再設定のメールを送る' })
const alert = () => screen.getByRole('alert').textContent

async function send(text: string) {
  await userEvent.clear(email())
  if (text) await userEvent.type(email(), text)
  await userEvent.click(button())
}

beforeEach(async () => {
  useViewer().value = null
  answer.mockReset().mockReturnValue(null)
  await renderSuspended(ForgotPage, { route: '/password/forgot' })
})

describe('再設定のメールを頼む画面', () => {
  it('送ると、登録の有無が分からない文を出す', async () => {
    await send('Yamada@Example.com')
    expect(await screen.findByText(SENT)).toBeTruthy()
    expect(answer.mock.calls.map(([body]) => body)).toEqual([{ email: 'yamada@example.com' }])
    expect(button().disabled).toBe(false)
  })

  it.each([
    ['sakura01', 'ログイン ID で使っている人は、保護者にパスワードを設定し直してもらってください'],
    ['yamada@example', 'メールアドレスの形が正しくありません'],
  ])('%s は送らずに、理由を出す', async (text, reason) => {
    await send(text)
    await waitFor(() => expect(alert()).toBe(reason))
    expect(document.activeElement).toBe(email())
    expect(answer).not.toHaveBeenCalled()
  })

  it('空なら、文は出さずに枠だけで知らせ、入れ始めると消える', async () => {
    await send('')
    await waitFor(() => expect(email().getAttribute('aria-invalid')).toBe('true'))
    expect(alert()).toBe('')
    expect(answer).not.toHaveBeenCalled()

    await userEvent.type(email(), 'a')
    await waitFor(() => expect(email().getAttribute('aria-invalid')).toBe('false'))
  })

  it('断られたら、前の「送りました」を消してサーバーの文を出し、もう一度押せる', async () => {
    await send('yamada@example.com')
    await screen.findByText(SENT)

    const message = '回数が多すぎます。60 分ほど待ってからお試しください'
    answer.mockImplementation((_body, event: H3Event) => {
      setResponseStatus(event, 429)
      return { error: { code: 'TOO_MANY_REQUESTS', message } }
    })
    await userEvent.click(button())
    await waitFor(() => expect(alert()).toBe(message))
    expect(screen.queryByText(SENT)).toBeNull()
    expect(email().value).toBe('yamada@example.com')
    expect(button().disabled).toBe(false)
  })
})
