import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createDatabaseAdapter } from '../apps/server/src/storage/db.ts'

const [action, backupDir] = process.argv.slice(2)
const url = URL.parse(process.env.DATABASE_URL ?? '')
if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)) {
  throw new Error('Load the release environment with node --env-file before running this command.')
}

if (action === 'status') {
  const db = await createDatabaseAdapter(url.href)
  try {
    const schema = await db.query<{ name: string | null }>("SELECT to_regclass('rooms')::text AS name")
    const playing = schema.rows[0]?.name
      ? Number((await db.query<{ count: string }>(
        "SELECT COUNT(*) FROM rooms WHERE is_active AND phase NOT IN ('lobby', 'finished')",
      )).rows[0]?.count)
      : 0
    console.log(`Active classes in progress: ${playing}`)
    if (playing > 0) process.exitCode = 2
  } finally {
    await db.close()
  }
} else if (action === 'backup' && backupDir) {
  const pgBin = process.env.PGBIN
  const binary = (name: string) => pgBin
    ? join(pgBin, process.platform === 'win32' ? `${name}.exe` : name)
    : name
  const password = url.searchParams.get('password') ?? (url.password ? decodeURIComponent(url.password) : undefined)
  url.password = ''
  url.searchParams.delete('password')
  const env: NodeJS.ProcessEnv = { ...process.env, ...(password === undefined ? {} : { PGPASSWORD: password }) }
  delete env.DATABASE_URL
  delete env.HOST_PASSWORD
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = resolve(backupDir, `hcm202-${stamp}-${randomUUID().slice(0, 8)}.dump`)
  const partial = `${backup}.partial`

  const run = (program: string, args: string[]) => {
    const result = spawnSync(binary(program), args, {
      env,
      stdio: program === 'pg_restore' ? ['ignore', 'ignore', 'inherit'] : 'inherit',
      windowsHide: true,
    })
    if (result.error || result.status !== 0) {
      throw new Error(`${program} failed: ${result.error?.message ?? result.status}`)
    }
  }

  try {
    run('pg_dump', ['--no-password', '--format=custom', '--no-owner', '--file', partial, '--dbname', url.href])
    run('pg_restore', ['--list', partial])
    renameSync(partial, backup)
    console.log(backup)
  } finally {
    rmSync(partial, { force: true })
  }
} else {
  throw new Error('Usage: node --env-file=PATH scripts/release-db.ts status | backup BACKUP_DIRECTORY')
}
