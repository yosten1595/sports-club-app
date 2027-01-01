import { defineEventHandler } from 'h3'
import { apiError } from '../utils/api-error.ts'

/** どの API にも当てはまらない URL。これがないと、画面の HTML が返ってしまう */
export default defineEventHandler(() => {
  throw apiError('NOT_FOUND')
})
