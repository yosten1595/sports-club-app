import { z } from 'zod'

/** DB の連番の ID */
export const idSchema = (message: string) => z.int(message).positive(message)
