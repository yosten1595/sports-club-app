import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
  it.each(['/', '/calendar', '/events/3?scope=club&day=2027-01-05#memo', '/settings/children'])(
    'アプリの中の %s は、そのまま返す',
    (value) => {
      expect(safeRedirect(value)).toBe(value)
    },
  )

  it.each([
    'https://evil.example',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    '/calendar/..//evil.example',
    '/%2e//evil.example',
    'javascript:alert(1)',
    ' //evil.example',
    'evil.example',
    '',
    undefined,
    null,
    ['/calendar', '//evil.example'],
  ])('%j は受け付けない', (value) => {
    expect(safeRedirect(value)).toBeUndefined()
  })
})
