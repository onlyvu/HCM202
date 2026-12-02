import { createDatabaseAdapter } from './storage/db.ts'
import { runMigrations } from './storage/migrations.ts'
import { seedDatabase } from './storage/seed.ts'
import { GameEngine } from './engine.ts'
import { createAppServer } from './http.ts'

const port = Number(process.env.PORT || 3001)
const host = process.env.HOST || '127.0.0.1'
const production = process.env.NODE_ENV === 'production'

if (production) {
  const origin = URL.parse(process.env.PUBLIC_ORIGIN ?? '')
  if (origin?.protocol !== 'https:' || origin.origin !== process.env.PUBLIC_ORIGIN) {
    throw new Error('PUBLIC_ORIGIN must be a canonical HTTPS origin in production.')
  }
  if (!/^postgres(?:ql)?:\/\//.test(process.env.DATABASE_URL ?? '')) {
    throw new Error('Production requires a PostgreSQL DATABASE_URL.')
  }
}

const db = await createDatabaseAdapter()
await runMigrations(db)
await seedDatabase(db)

const engine = new GameEngine({
  db,
  publicOrigin: process.env.PUBLIC_ORIGIN,
  bambooRanked: (process.env.BAMBOO_RANKED ?? (production ? '0' : '1')) === '1',
})
await engine.recoverActiveRooms()

const app = createAppServer({
  engine,
  publicOrigin: process.env.PUBLIC_ORIGIN,
})

app.httpServer.listen(port, host, () => {
  console.log(`HCM202 server (${db.engine}) listening on http://${host}:${port}`)
})

const shutdown = async () => {
  await app.close()
  await db.close()
  process.exit(0)
}

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
