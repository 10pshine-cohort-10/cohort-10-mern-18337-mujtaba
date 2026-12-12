import { pino } from 'pino'
import type { Env } from '../config/env.js'

export type Logger = pino.Logger

const redactPaths = [
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.passwordHash',
  'accessToken',
  'refreshToken',
]

export function createLogger(env: Env): Logger {
  return pino({
    level: env.LOG_LEVEL,
    redact: { paths: redactPaths, censor: '[redacted]' },
    transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
  })
}
