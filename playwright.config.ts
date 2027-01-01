import { defineConfig, devices } from '@playwright/test'

// E2E 用のポート（CLAUDE.md 5 章）。pnpm dev の 3000 と分けるので、開発サーバーを動かしたままでよい
const APP_URL = 'http://localhost:3100'

// 動かし方は、スキル quality-check の「E2E テスト」
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // やり直しで成功にしない。たまに失敗するテストは直す（CLAUDE.md 8 章）
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: APP_URL,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    // 押せない・見つからないときに、テストの時間切れ（30 秒）まで待たずに失敗にする
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
  },
  projects: [
    // スマートフォンが主（技術構成書 5.6）。iPhone は Safari のエンジン（WebKit）で動く
    { name: 'iphone', use: devices['iPhone 15'] },
    { name: 'android', use: devices['Pixel 7'] },
    { name: 'desktop', use: devices['Desktop Chrome'] },
  ],
  webServer: {
    command: 'node tests/e2e/server.ts',
    env: { APP_URL },
    url: `${APP_URL}/api/auth/club`,
    // 前から動いているサーバーは使わない（古いコードや、ほかの DB を確かめてしまうため）
    reuseExistingServer: false,
    // サーバーが出した DB の接続先を、環境変数 E2E_DATABASE_URL に入れる（fixtures.ts で使う）
    wait: { stdout: /E2E_DATABASE_URL=(?<e2e_database_url>\S+)/ },
    // はじめての手元では、PostgreSQL のイメージを取るのに時間がかかる
    timeout: 120_000,
  },
})
