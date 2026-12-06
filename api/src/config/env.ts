import { z } from 'zod'

// Único lugar da API que lê process.env (G5). A subida (scripts/up.sh) preenche estes valores por cópia.
const emptyAsUndefined = (value: unknown) => (value === '' ? undefined : value)
const text = (fallback: string) => z.preprocess(emptyAsUndefined, z.string().min(1).default(fallback))
const positiveInt = (fallback: number) => z.preprocess(emptyAsUndefined, z.coerce.number().int().positive().default(fallback))

const schema = z.object({
  DATABASE_URL: z.string().default(''),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: positiveInt(4000),
  JWT_SECRET: text('dev-secret'),
  AI_MODE: text('fake'),
  OPENAI_API_KEY: z.string().default(''),
  UPLOAD_DIR: text('/tmp/balcao/uploads'),
  TRIAGE_INTERVAL_MS: positiveInt(2000),
  CORS_ORIGIN: text('http://localhost:5173'),
})

export const env = schema.parse(process.env)

