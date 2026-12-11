import 'dotenv/config'
import { createApp } from './app.js'
import { createLogger } from './common/logger.js'
import { loadEnv } from './config/env.js'

const env = loadEnv()
const logger = createLogger(env)
const app = createApp({ logger })

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'server started')
})

function shutdown(signal: string): void {
  logger.info({ signal }, 'server stopping')
  server.close(() => {
    logger.info('server stopped')
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
