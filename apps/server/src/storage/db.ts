import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import pg from 'pg'
import { PGlite } from '@electric-sql/pglite'

export interface QueryResult<TRow = Record<string, unknown>> {
  rows: TRow[]
  rowCount: number
}

export interface Queryable {
  query<TRow = Record<string, unknown>>(
    sql: string,
    params?: ReadonlyArray<unknown>,
  ): Promise<QueryResult<TRow>>
}

export interface DatabaseAdapter extends Queryable {
  readonly engine: 'postgres' | 'pglite'
  exec(sql: string): Promise<void>
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export async function createDatabaseAdapter(connectionUrl?: string): Promise<DatabaseAdapter> {
  const url = connectionUrl ?? process.env.DATABASE_URL ?? 'pglite://.data/pgdata'

  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.PG_POOL_MAX ?? 20),
    })

    return {
      engine: 'postgres',
      async query<TRow = Record<string, unknown>>(
        sql: string,
        params: ReadonlyArray<unknown> = [],
      ): Promise<QueryResult<TRow>> {
        const res = await pool.query(sql, [...params])
        return { rows: res.rows as TRow[], rowCount: res.rowCount ?? res.rows.length }
      },
      async exec(sql: string): Promise<void> {
        await pool.query(sql)
      },
      async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          const tx: Queryable = {
            async query<TRow = Record<string, unknown>>(
              sql: string,
              params: ReadonlyArray<unknown> = [],
            ): Promise<QueryResult<TRow>> {
              const res = await client.query(sql, [...params])
              return { rows: res.rows as TRow[], rowCount: res.rowCount ?? res.rows.length }
            },
          }
          const out = await fn(tx)
          await client.query('COMMIT')
          return out
        } catch (err) {
          await client.query('ROLLBACK')
          throw err
        } finally {
          client.release()
        }
      },
      async close(): Promise<void> {
        await pool.end()
      },
    }
  }

  const target = url.replace(/^pglite:\/\//, '')
  const pglite =
    target === 'memory' || target === ':memory:'
      ? await PGlite.create()
      : (() => {
          mkdirSync(dirname(target), { recursive: true })
          mkdirSync(target, { recursive: true })
          return PGlite.create(target)
        })()

  const pgliteReady = await pglite

  // Serialize top-level queries & transactions safely on the single embedded Postgres connection
  let mutex = Promise.resolve()
  const runExclusive = async <T>(work: () => Promise<T>): Promise<T> => {
    const prev = mutex
    let release!: () => void
    mutex = new Promise<void>((r) => {
      release = r
    })
    await prev
    try {
      return await work()
    } finally {
      release()
    }
  }

  return {
    engine: 'pglite',
    async query<TRow = Record<string, unknown>>(
      sql: string,
      params: ReadonlyArray<unknown> = [],
    ): Promise<QueryResult<TRow>> {
      return runExclusive(async () => {
        const res = await pgliteReady.query<TRow>(sql, [...params])
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length }
      })
    },
    async exec(sql: string): Promise<void> {
      await runExclusive(async () => {
        await pgliteReady.exec(sql)
      })
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      return runExclusive(async () => {
        return pgliteReady.transaction(async (pgTx) => {
          const tx: Queryable = {
            async query<TRow = Record<string, unknown>>(
              sql: string,
              params: ReadonlyArray<unknown> = [],
            ): Promise<QueryResult<TRow>> {
              const res = await pgTx.query<TRow>(sql, [...params])
              return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length }
            },
          }
          return fn(tx)
        })
      })
    },
    async close(): Promise<void> {
      await runExclusive(async () => {
        await pgliteReady.close()
      })
    },
  }
}
