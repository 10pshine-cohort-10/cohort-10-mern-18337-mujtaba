import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createConnection } from 'mysql2/promise'
import type { RowDataPacket } from 'mysql2/promise'
import type { DbConfig } from './pool.js'

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations')

// a named mysql lock, so two migration runs cannot execute the same file at once
const LOCK_NAME = 'notes_app_schema_migrations'
const LOCK_WAIT_SECONDS = 30

interface MigrationRow extends RowDataPacket {
  name: string
}

interface LockRow extends RowDataPacket {
  acquired: number | null
}

// applies every migration file that is not recorded yet, in name order.
// the files use CREATE TABLE IF NOT EXISTS, so a run that was interrupted
// after creating a table but before recording it can simply be run again.
export async function runMigrations(config: DbConfig): Promise<string[]> {
  const connection = await createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: true,
  })

  // the lock lives on this connection, so it goes away if the process dies
  let locked = false
  try {
    const [lockRows] = await connection.query<LockRow[]>('SELECT GET_LOCK(?, ?) AS acquired', [
      LOCK_NAME,
      LOCK_WAIT_SECONDS,
    ])
    locked = Number(lockRows[0]?.acquired) === 1
    if (!locked) {
      throw new Error(`could not get the migration lock within ${LOCK_WAIT_SECONDS}s, another run may be in progress`)
    }

    await connection.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(255) PRIMARY KEY, applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3))',
    )

    const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort()
    const [rows] = await connection.query<MigrationRow[]>('SELECT name FROM schema_migrations')
    const appliedNames = new Set(rows.map((row) => row.name))
    const appliedNow: string[] = []

    for (const file of files) {
      if (appliedNames.has(file)) {
        continue
      }
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      await connection.query(sql)
      await connection.query('INSERT INTO schema_migrations (name) VALUES (?)', [file])
      appliedNow.push(file)
    }

    return appliedNow
  } finally {
    try {
      if (locked) {
        await connection.query('SELECT RELEASE_LOCK(?)', [LOCK_NAME])
      }
    } finally {
      await connection.end()
    }
  }
}
