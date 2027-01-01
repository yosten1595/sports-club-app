// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-12-19',
  devtools: { enabled: true },
  modules: ['@nuxt/eslint', '@nuxt/test-utils/module'],
  app: {
    head: {
      htmlAttrs: { lang: 'ja' },
      title: 'スポーツクラブ連絡アプリ',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      ],
    },
  },
  typescript: {
    strict: true,
  },
  nitro: {
    typescript: {
      // サーバーのテスト・スクリプトも、サーバーのコードと同じ設定で型を調べる（.nuxt/ からの相対パス）
      tsConfig: {
        include: ['../tests/**/*', '../scripts/**/*', '../drizzle.config.ts'],
      },
    },
  },
})
