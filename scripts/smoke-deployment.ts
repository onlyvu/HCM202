import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { io, type Socket } from 'socket.io-client'
import type { HostRoomSnapshot, ProjectorRoomSnapshot } from '../packages/contracts/index.ts'

const origin = new URL(process.env.PUBLIC_ORIGIN ?? '')
assert.equal(origin.protocol, 'https:')
const endpoint = process.argv[2] ? new URL(process.argv[2]) : origin
assert.ok(endpoint.origin === origin.origin || (
  endpoint.protocol === 'http:' && endpoint.hostname === '127.0.0.1'
), 'The optional connection override must be the local loopback origin.')

const username = process.env.HOST_USERNAME
const password = process.env.HOST_PASSWORD
assert.ok(username && password, 'Load HOST_USERNAME and HOST_PASSWORD with node --env-file.')
const unique = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()
let hostCookie: string | undefined
let room: HostRoomSnapshot | undefined
let screen: Socket | undefined

async function request(path: string, options: { cookie?: string; body?: object } = {}) {
  const res = await fetch(new URL(path, endpoint), {
    method: options.body ? 'POST' : 'GET',
    headers: {
      Origin: origin.origin,
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  })
  return res
}

function sessionCookie(res: Response) {
  const header = res.headers.getSetCookie()[0]
  assert.ok(header && header.includes('HttpOnly') && header.includes('Secure') && header.includes('SameSite=Lax'))
  return header.split(';', 1)[0]!
}

try {
  assert.equal((await request('/health')).status, 200)
  const ready = await request('/ready')
  assert.equal(ready.status, 200)
  assert.equal((await ready.json()).dbEngine, 'postgres')
  const adminPage = await request('/admin')
  assert.equal(adminPage.status, 200)
  assert.match(await adminPage.text(), /\/assets\/index-[^"]+\.js/)

  const login = await request('/api/auth/login', { body: { username, password } })
  assert.equal(login.status, 200)
  hostCookie = sessionCookie(login)
  const create = await request('/api/rooms', {
    body: { title: `Nghiệm thu tự động ${unique}`, capacity: 5 },
    cookie: hostCookie,
  })
  assert.equal(create.status, 201)
  room = (await create.json() as { snapshot: HostRoomSnapshot }).snapshot
  assert.equal(room.joinUrl, `${origin.origin}/join?pin=${room.pin}`)
  const screenToken = new URL(room.screenUrl).searchParams.get('token')
  assert.ok(screenToken)

  screen = io(endpoint.origin, {
    transports: ['websocket'],
    reconnection: false,
    auth: { role: 'screen', roomId: room.roomId, screenToken },
    extraHeaders: { Origin: origin.origin },
  })
  const projector = await new Promise<ProjectorRoomSnapshot>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Projector WebSocket snapshot timed out.')), 8_000)
    screen!.once('room.snapshot', ({ snapshot }) => { clearTimeout(timer); resolve(snapshot) })
    screen!.once('connect_error', (error) => { clearTimeout(timer); reject(error) })
  })
  assert.equal(projector.pin, room.pin)
  assert.equal(projector.phase, 'lobby')
  assert.equal(screen.io.engine.transport.name, 'websocket')

  const mssv = `QA${unique}`
  const player = await request('/api/join', {
    body: { pin: room.pin, displayName: 'Sinh viên kiểm thử', mssv },
  })
  assert.ok(player.ok)
  const playerCookie = sessionCookie(player)
  const appRoom = `/api/rooms/${room.roomId}`
  assert.equal((await request(`${appRoom}/player`, { cookie: playerCookie })).status, 200)
  assert.equal((await request(`${appRoom}/export.csv`, { cookie: playerCookie })).status, 401)
  const projected = await request(`${appRoom}/screen?token=${encodeURIComponent(screenToken)}`)
  assert.equal(projected.status, 200)
  assert.ok(!(await projected.text()).includes(mssv))
} finally {
  screen?.disconnect()
  if (hostCookie) {
    try {
      if (room) {
        const path = `/api/rooms/${room.roomId}`
        const latest = await request(`${path}/host`, { cookie: hostCookie })
        assert.ok(latest.ok, 'Could not retrieve smoke room for cleanup.')
        const { snapshot } = await latest.json() as { snapshot: HostRoomSnapshot }
        const finish = await request(`${path}/command`, {
          cookie: hostCookie,
          body: { action: 'finish', commandId: randomUUID(), expectedVersion: snapshot.roomVersion },
        })
        assert.ok(finish.ok, 'Could not finish the synthetic smoke room.')
      }
    } finally {
      await request('/api/auth/logout', { body: {}, cookie: hostCookie })
    }
  }
}

console.log(`PASS ${origin.origin}: PostgreSQL, SPA, QR URL, Secure cookies, role privacy, WebSocket`)
