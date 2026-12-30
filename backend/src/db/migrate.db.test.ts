import { expect } from 'chai'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { prepareTestDatabase, resetTables } from './test-bootstrap.js'
import { runMigrations } from './migrate.js'
import { testDbConfigFromEnv } from './test-bootstrap.js'

const runDbTests = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip

runDbTests('migration runner', () => {
  let pool: Pool

  before(async () => {
    pool = await prepareTestDatabase()
  })

  beforeEach(async () => {
    await resetTables(pool)
  })

  after(async () => {
    await pool.end()
  })

  async function tableExists(name: string): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>('SHOW TABLES LIKE ?', [name])
    return rows.length === 1
  }

  it('applies pending migrations and creates the tables', async () => {
    const applied = await runMigrations(testDbConfigFromEnv())
    expect(applied).to.have.length(0)

    expect(await tableExists('users')).to.equal(true)
    expect(await tableExists('notes')).to.equal(true)
    expect(await tableExists('refresh_tokens')).to.equal(true)
    expect(await tableExists('schema_migrations')).to.equal(true)
  })

  it('does not reapply migrations that already ran', async () => {
    const first = await runMigrations(testDbConfigFromEnv())
    const second = await runMigrations(testDbConfigFromEnv())

    expect(first).to.have.length(0)
    expect(second).to.have.length(0)
  })

  it('pins every pooled session to utc', async () => {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT @@session.time_zone AS zone')

    expect(rows[0]?.zone).to.equal('+00:00')
  })

  it('resumes a migration whose table exists but was never recorded', async () => {
    // the state left behind when a run dies between the ddl and the ledger insert
    await pool.query("DELETE FROM schema_migrations WHERE name = '002_create_notes.sql'")

    const applied = await runMigrations(testDbConfigFromEnv())

    expect(applied).to.deep.equal(['002_create_notes.sql'])
    expect(await tableExists('notes')).to.equal(true)
  })

  it('lets concurrent runs take turns instead of applying the same file twice', async () => {
    await pool.query("DELETE FROM schema_migrations WHERE name = '003_create_refresh_tokens.sql'")

    const [first, second] = await Promise.all([runMigrations(testDbConfigFromEnv()), runMigrations(testDbConfigFromEnv())])

    expect([...first, ...second]).to.deep.equal(['003_create_refresh_tokens.sql'])
  })
})
