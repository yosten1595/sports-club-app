// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-12-19',
  devtools: { enabled: true },
  modules: ['@nuxt/eslint', '@nuxt/test-utils/module', '@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  ui: {
    // 字体は main.css で、自分のサーバーから配る（画面設計書 1.6）。外から取りに行く @nuxt/fonts は使わない
    fonts: false,
    // 暗い配色は作らない
    colorMode: false,
  },
  icon: {
    // 使う印だけをアプリに入れる。見つからなくても、外のサーバー（Iconify）には取りに行かない
    fallbackToApi: false,
    // 既定は /api/ の下。/api/ は「ログインが必要なもの」だけにしたいので、外に出す
    localApiEndpoint: '/_icons',
    clientBundle: {
      scan: { globInclude: ['app/**/*.vue', 'shared/**/*.ts'], globExclude: ['**/*.test.ts'] },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'ja' },
      // ブラウザのタブの題名。画面名は layouts/default.vue と login.vue が入れる
      titleTemplate: '%s - クラブ連絡アプリ',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      ],
    },
  },
  routeRules: {
    // URL にリンクの値が入る画面。ほかへ移るときに、URL を伝えない（account.md 6 章）
    '/invite/**': { headers: { 'referrer-policy': 'no-referrer' } },
    '/password/reset/**': { headers: { 'referrer-policy': 'no-referrer' } },
  },
  typescript: {
    strict: true,
  },
  hooks: {
    // API のエラーは、Nuxt のエラーの画面より前に、共通の形の JSON にする
    'nitro:config'(config) {
      config.errorHandler = ['~~/server/error-handler', config.errorHandler ?? []].flat()
    },
  },
  nitro: {
    typescript: {
      // サーバーのテスト・スクリプトも、サーバーのコードと同じ設定で型を調べる（.nuxt/ からの相対パス）
      tsConfig: {
        include: [
          '../tests/**/*',
          '../scripts/**/*',
          '../drizzle.config.ts',
          '../playwright.config.ts',
        ],
      },
    },
  },
})
