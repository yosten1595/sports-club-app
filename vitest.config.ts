import { defineVitestProject } from '@nuxt/test-utils/config'
import { defineConfig } from 'vitest/config'

// テストの置き場所はスキル quality-check の表に合わせる
export default defineConfig({
  test: {
    projects: [
      {
        // 画面とサーバーで共通の処理（Nuxt を起動しない）
        test: {
          name: 'unit',
          include: ['shared/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // サーバー・DB（Testcontainers の使い捨ての PostgreSQL。Docker が必要）
        test: {
          name: 'server',
          include: ['tests/server/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['tests/support/postgres.ts'],
        },
      },
      await defineVitestProject({
        // 画面の部品・画面（Nuxt の環境で動かす）
        test: {
          name: 'nuxt',
          include: ['app/**/*.test.ts'],
          environment: 'nuxt',
          environmentOptions: { nuxt: { domEnvironment: 'happy-dom' } },
        },
      }),
    ],
  },
})
