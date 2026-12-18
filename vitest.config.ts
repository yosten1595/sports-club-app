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
