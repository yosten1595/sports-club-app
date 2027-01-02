import { logRequest } from '../utils/request-log.ts'

export default defineNitroPlugin((app) => {
  app.hooks.hook('request', logRequest)
})
