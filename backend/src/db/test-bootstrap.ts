// the documented setup keeps the test database settings in .env
import 'dotenv/config'
import { createConnection } from 'mysql2/promise'
import type { Pool } from 'mysql2/promise'
import { createDbPool } from './pool.js'
import type { DbConfig } from './pool.js'
import { runMigrations } from './migrate.js'

export function testDbConfigFromEnv(): DbConfig {
  return {
    host: process.env.TEST_DB_HOST ?? '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT ?? 3306),
    user: process.env.TEST_DB_USER ?? 'root',
    password: process.env.TEST_DB_PASSWORD ?? '',
    database: process.env.TEST_DB_NAME ?? 'notes_app_test',
  }
}

export async function prepareTestDatabase(): Promise<Pool> {
  const config = testDbConfigFromEnv()
  if (!/^[A-Za-z0-9_]+$/.test(config.database)) {
    throw new Error('invalid test database name')
  }

  const setup = await createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    // mysql 8 asks for the rsa public key over plaintext on first connect
    allowPublicKeyRetrieval: true,
  })
  try {
    await setup.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\``)
  } finally {
    await setup.end()
  }

  const pool = createDbPool(config)
  await runMigrations(config)
  return pool
}

export async function resetTables(pool: Pool): Promise<void> {
  // foreign key checks are a per session setting, so the whole reset
  // runs on a single connection and puts the setting back afterwards
  const connection = await pool.getConnection()
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0')
    await connection.query('TRUNCATE TABLE notes')
    await connection.query('TRUNCATE TABLE refresh_tokens')
    await connection.query('TRUNCATE TABLE users')
  } finally {
    let reusable = true
    try {
      await connection.query('SET FOREIGN_KEY_CHECKS = 1')
    } catch {
      // never hand a session with the checks switched off back to the pool
      reusable = false
      connection.destroy()
    }
    if (reusable) {
      connection.release()
    }
  }
}
