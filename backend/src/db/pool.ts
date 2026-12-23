import { createPool } from 'mysql2/promise'
import type { Pool, PoolConnection } from 'mysql2/promise'

export interface DbConfig {
  host: string
  port: number
  user: string
  password: string
  database: string
}

export function createDbPool(config: DbConfig): Pool {
  const pool = createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    connectionLimit: 10,
    charset: 'utf8mb4',
    timezone: 'Z',
    decimalNumbers: true,
    // mysql 8 asks for the rsa public key over plaintext on first connect,
    // which mysql2 refuses unless this is set. fine for local development.
    allowPublicKeyRetrieval: true,
  })

  // the timezone option only tells mysql2 how to read dates. column defaults
  // like created_at use the server session zone, so every session is pinned to utc
  pool.on('connection', (connection: PoolConnection) => {
    // the pool hands out the callback style connection here, even in the promise api
    const raw = connection as unknown as { query(sql: string, done: (error: Error | null) => void): void }
    raw.query("SET time_zone = '+00:00'", (error) => {
      // a session that could not be pinned is not safe to hand to the app
      if (error) {
        connection.destroy()
      }
    })
  })

  return pool
}
