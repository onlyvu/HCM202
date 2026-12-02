import { createDatabaseAdapter } from './db.ts'
import { runMigrations } from './migrations.ts'
import { seedDatabase } from './seed.ts'

const action = process.argv[2] ?? 'all'
const db = await createDatabaseAdapter()
try {
  if (action === 'migrate' || action === 'all') {
    const applied = await runMigrations(db)
    console.log(
      applied.length > 0
        ? `Applied migrations (${db.engine}): ${applied.join(', ')}`
        : `Migrations up to date (${db.engine}).`,
    )
  }
  if (action === 'seed' || action === 'all') {
    const res = await seedDatabase(db)
    console.log(
      `Seed complete (${db.engine}): version=${res.seededVersion ? 'inserted+locked' : 'verified'}, host=${res.seededHost ? 'inserted' : 'existing'}`,
    )
  }
} finally {
  await db.close()
}
