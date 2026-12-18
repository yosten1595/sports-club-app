// @ts-check
import prettier from 'eslint-config-prettier'
import withNuxt from './.nuxt/eslint.config.mjs'

// 整形は Prettier に任せ、ESLint の整形のルールは切る（eslint-config-prettier）
export default withNuxt(prettier)
