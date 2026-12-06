import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse, type Server as HttpServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { isIP } from 'node:net'
import { fileURLToPath } from 'node:url'
import { Server as SocketIOServer, type Socket } from 'socket.io'
import {
  LOBBY_EMOTES,
  type CommandAck,
  type HostCommand,
  type LobbyEmote,
  type LobbyEmoteBroadcast,
  type PlayerAnswerCommand,
  type PlayerBambooDropCommand,
  type PlayerFlightActionCommand,
  type PlayerLobbyEmoteCommand,
  type PlayerMinigameDraftCommand,
} from '../../../packages/contracts/index.ts'
import { EngineError, GameEngine } from './engine.ts'
import { SlidingWindowRateLimiter } from './identity/rateLimit.ts'

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!cookieHeader) return out
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const k = part.slice(0, eq).trim()
    const v = part.slice(eq + 1).trim()
    if (k) {
      try {
        out[k] = decodeURIComponent(v)
      } catch {
        out[k] = v
      }
    }
  }
  return out
}

function buildCookieHeader(
  name: string,
  value: string,
  maxAgeSec: number,
  isSecure: boolean,
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ]
  if (isSecure) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 64 * 1024) {
      throw new EngineError('INVALID_PAYLOAD', 'Payload vượt quá giới hạn 64KB.', 413)
    }
    chunks.push(buf)
  }
  if (chunks.length === 0) return {} as T
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {} as T
  try {
    return JSON.parse(raw) as T
  } catch {
    throw new EngineError('INVALID_PAYLOAD', 'JSON không hợp lệ.', 400)
  }
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string | string[]> = {},
): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(payload)
}

function inferPublicOrigin(req: IncomingMessage, configuredOrigin?: string): string {
  if (configuredOrigin) return configuredOrigin.replace(/\/+$/, '')
  const originHeader = req.headers.origin
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    return originHeader.replace(/\/+$/, '')
  }
  const protoRaw = req.headers['x-forwarded-proto']
  const proto =
    typeof protoRaw === 'string' ? protoRaw.split(',')[0]!.trim() : 'http'
  const host = req.headers['x-forwarded-host'] ?? req.headers.host ?? '127.0.0.1:5173'
  const hostStr = Array.isArray(host) ? host[0]! : host
  return `${proto}://${hostStr}`
}

function getClientIp(req: IncomingMessage): string {
  const peer = req.socket.remoteAddress ?? '127.0.0.1'
  if (peer !== process.env.TRUSTED_PROXY_IP) return peer

  if (process.env.TRUST_CLOUDFLARE_CONNECTING_IP === '1') {
    const connectingIp = req.headers['cf-connecting-ip']
    return typeof connectingIp === 'string' && isIP(connectingIp) ? connectingIp : peer
  }
  const xff = req.headers['x-forwarded-for']
  const forwardedPeer = typeof xff === 'string' ? xff.split(',').at(-1)?.trim() : undefined
  return forwardedPeer && isIP(forwardedPeer) ? forwardedPeer : peer
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

export interface AppServerOptions {
  engine: GameEngine
  publicOrigin?: string
  webDistDir?: string
  rateLimitScale?: number
}

export interface RunningAppServer {
  httpServer: HttpServer
  io: SocketIOServer
  engine: GameEngine
  close: () => Promise<void>
}

export function createAppServer(options: AppServerOptions): RunningAppServer {
  const { engine } = options
  const configuredOrigin = options.publicOrigin ?? process.env.PUBLIC_ORIGIN
  const isProdHttps =
    process.env.NODE_ENV === 'production' || Boolean(configuredOrigin?.startsWith('https://'))
  const webDistDir = options.webDistDir ?? fileURLToPath(new URL('../../web/dist/', import.meta.url))
  const serveStatic = process.env.SERVE_WEB_DIST === '1'

  const scale = options.rateLimitScale ?? Number(process.env.RATE_LIMIT_SCALE ?? 1)
  const loginLimiter = new SlidingWindowRateLimiter(Math.max(20, 20 * scale), 60_000)
  const pinLimiter = new SlidingWindowRateLimiter(Math.max(60, 120 * scale), 60_000)
  const joinLimiter = new SlidingWindowRateLimiter(Math.max(100, 300 * scale), 60_000)
  const commandLimiter = new SlidingWindowRateLimiter(80, 10_000)
  const emoteLimiter = new SlidingWindowRateLimiter(1, 800)
  const checkCommandRate = (actorId: string, nowMs: number) => {
    if (!commandLimiter.allow(actorId, nowMs)) {
      throw new EngineError('RATE_LIMITED', 'Thao tác quá nhanh, vui lòng chờ.', 429)
    }
  }
  const emitLobbyEmote = async (
    roomId: string,
    participantId: string,
    rawEmote: unknown,
    nowMs: number,
  ): Promise<{ ok: boolean; code?: string; emote?: LobbyEmoteBroadcast }> => {
    const emote = String(rawEmote ?? '') as LobbyEmote
    if (!(LOBBY_EMOTES as readonly string[]).includes(emote)) {
      return { ok: false, code: 'INVALID_PAYLOAD' }
    }
    if (!emoteLimiter.allow(`${roomId}:${participantId}`, nowMs)) {
      return { ok: false, code: 'RATE_LIMITED' }
    }
    const actor = await engine.resolveLobbyEmoteActor(roomId, participantId)
    if (!actor) return { ok: false, code: 'WRONG_PHASE' }
    const payload: LobbyEmoteBroadcast = {
      id: `em-${randomUUID().slice(0, 10)}`,
      roomId,
      participantId,
      displayName: actor.displayName,
      emote,
      sentAt: nowMs,
    }
    io.to(`room:${roomId}:screen`).emit('lobby.emote', payload)
    io.to(`room:${roomId}:players`).emit('lobby.emote', payload)
    return { ok: true, emote: payload }
  }

  const extractHostToken = (req: IncomingMessage): string | null => {
    const cookies = parseCookies(req.headers.cookie)
    if (cookies.hcm_host_session) return cookies.hcm_host_session
    const auth = req.headers.authorization
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      return auth.slice(7).trim()
    }
    return null
  }

  const extractPlayerToken = (req: IncomingMessage, roomId: string): string | null => {
    const auth = req.headers.authorization
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      const bearer = auth.slice(7).trim()
      if (bearer) return bearer
    }
    const cookies = parseCookies(req.headers.cookie)
    const key = `hcm_player_${roomId}`
    if (cookies[key]) return cookies[key]!
    return null
  }

  const httpServer = createServer(async (req, res) => {
    const nowMs = engine.now()
    const method = req.method ?? 'GET'
    const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const pathname = parsedUrl.pathname

    // CORS preflight for local dev if hitting port 3001 directly
    const reqOrigin = req.headers.origin
    if (configuredOrigin && reqOrigin && reqOrigin !== configuredOrigin) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'Nguồn truy cập không hợp lệ.' })
      return
    }
    if (reqOrigin) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    }
    if (method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    try {
      // Health & Readiness
      if (method === 'GET' && pathname === '/health') {
        sendJson(res, 200, { status: 'ok', serverTime: nowMs })
        return
      }

      if (method === 'GET' && pathname === '/ready') {
        const verCheck = await engine.db.query<{ version: string }>(
          'SELECT version FROM game_versions WHERE version = $1',
          ['hcm202-v1'],
        )
        const ready = verCheck.rows.length > 0
        sendJson(res, ready ? 200 : 503, {
          status: ready ? 'ready' : 'not_seeded',
          dbEngine: engine.db.engine,
          serverTime: nowMs,
        })
        return
      }

      // Auth Endpoints
      if (method === 'POST' && pathname === '/api/auth/login') {
        const ip = getClientIp(req)
        if (!loginLimiter.allow(ip, nowMs)) {
          throw new EngineError('RATE_LIMITED', 'Quá nhiều lần đăng nhập, vui lòng thử lại sau.', 429)
        }
        const body = await readJsonBody<{ username?: string; password?: string }>(req)
        const session = await engine.loginHost(body.username ?? '', body.password ?? '')
        const cookie = buildCookieHeader(
          'hcm_host_session',
          session.rawSessionToken,
          12 * 3600,
          isProdHttps,
        )
        sendJson(
          res,
          200,
          {
            ok: true,
            host: {
              hostId: session.hostId,
              username: session.username,
              displayName: session.displayName,
            },
            serverTime: nowMs,
          },
          { 'Set-Cookie': cookie },
        )
        return
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const token = extractHostToken(req)
        await engine.logoutHost(token)
        if (token) {
          for (const [id, meta] of socketMeta) {
            if (meta.hostToken === token) io.sockets.sockets.get(id)?.disconnect(true)
          }
        }
        const clearCookie = buildCookieHeader('hcm_host_session', '', 0, isProdHttps)
        sendJson(res, 200, { ok: true, serverTime: nowMs }, { 'Set-Cookie': clearCookie })
        return
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const host = await engine.authenticateHost(extractHostToken(req))
        if (!host) {
          throw new EngineError('UNAUTHORIZED', 'Chưa đăng nhập quản trị viên.', 401)
        }
        sendJson(res, 200, { ok: true, host, serverTime: nowMs })
        return
      }

      // Host Room List & Create
      if (method === 'GET' && pathname === '/api/rooms') {
        const host = await engine.authenticateHost(extractHostToken(req))
        if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
        const rooms = await engine.listHostRooms(host.hostId)
        sendJson(res, 200, { ok: true, rooms, serverTime: nowMs })
        return
      }

      if (method === 'POST' && pathname === '/api/rooms') {
        const host = await engine.authenticateHost(extractHostToken(req))
        if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
        const body = await readJsonBody<{
          title?: string
          capacity?: number
          questionDurationSec?: number
        }>(req)
        const pubOrigin = inferPublicOrigin(req, configuredOrigin)
        engine.setDefaultPublicOrigin(pubOrigin)
        const created = await engine.createRoom(host.hostId, {
          ...body,
          publicOrigin: pubOrigin,
        })
        sendJson(res, 201, { ok: true, ...created, serverTime: nowMs })
        return
      }

      // Join Lookup & Join Submit
      if (method === 'GET' && pathname === '/api/join/lookup') {
        const ip = getClientIp(req)
        if (!pinLimiter.allow(ip, nowMs)) {
          throw new EngineError('RATE_LIMITED', 'Thao tác dò mã PIN quá nhanh, vui lòng chờ.', 429)
        }
        const pin = parsedUrl.searchParams.get('pin')
        const info = await engine.lookupRoomByPin(pin)
        sendJson(res, 200, { ok: true, room: info, serverTime: nowMs })
        return
      }

      if (method === 'POST' && pathname === '/api/join') {
        const ip = getClientIp(req)
        if (!joinLimiter.allow(ip, nowMs)) {
          throw new EngineError('RATE_LIMITED', 'Thao tác tham gia quá nhanh, vui lòng chờ.', 429)
        }
        const body = await readJsonBody<{
          pin?: string
          displayName?: string
          mssv?: string
          recoveryCode?: string
        }>(req)
        const pubOrigin = inferPublicOrigin(req, configuredOrigin)
        // Check if browser already has a cookie for the looked-up room
        let existingToken: string | null = null
        if (body.pin && /^\d{6}$/.test(String(body.pin).trim())) {
          try {
            const looked = await engine.lookupRoomByPin(body.pin)
            existingToken = extractPlayerToken(req, looked.roomId)
          } catch {
            // Room errors will be handled cleanly inside joinRoom
          }
        }
        const joined = await engine.joinRoom({
          pin: body.pin,
          displayName: body.displayName,
          mssv: body.mssv,
          existingPlayerToken: existingToken,
          recoveryCode: body.recoveryCode ?? null,
          publicOrigin: pubOrigin,
        })
        const cookie = buildCookieHeader(
          `hcm_player_${joined.roomId}`,
          joined.playerToken,
          24 * 3600,
          isProdHttps,
        )
        sendJson(
          res,
          200,
          {
            ok: true,
            roomId: joined.roomId,
            participantId: joined.participantId,
            playerToken: joined.playerToken,
            resumed: joined.resumed,
            snapshot: joined.snapshot,
            serverTime: nowMs,
          },
          { 'Set-Cookie': cookie },
        )
        return
      }

      // Room-Scoped Routes: /api/rooms/:roomId/...
      const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/([a-z.-]+)$/)
      if (roomMatch) {
        const roomId = decodeURIComponent(roomMatch[1]!)
        const subRoute = roomMatch[2]!
        const pubOrigin = inferPublicOrigin(req, configuredOrigin)

        if (method === 'GET' && subRoute === 'host') {
          const host = await engine.authenticateHost(extractHostToken(req))
          if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
          const snapshot = await engine.getHostSnapshot(host.hostId, roomId, pubOrigin)
          sendJson(res, 200, { ok: true, snapshot, serverTime: nowMs })
          return
        }

        if (method === 'POST' && subRoute === 'command') {
          const host = await engine.authenticateHost(extractHostToken(req))
          if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
          checkCommandRate(host.hostId, nowMs)
          const body = await readJsonBody<Omit<HostCommand, 'roomId'>>(req)
          const result = await engine.handleHostCommand(
            host.hostId,
            { ...body, roomId },
            pubOrigin,
          )
          sendJson(res, result.ack.ok ? 200 : 409, { ok: result.ack.ok, ...result })
          return
        }

        if (method === 'POST' && subRoute === 'recovery-code') {
          const host = await engine.authenticateHost(extractHostToken(req))
          if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
          checkCommandRate(host.hostId, nowMs)
          const body = await readJsonBody<{ participantId?: string }>(req)
          if (!body.participantId) {
            throw new EngineError('INVALID_PAYLOAD', 'Thiếu participantId.', 400)
          }
          const out = await engine.issueRecoveryCode(host.hostId, roomId, body.participantId)
          sendJson(res, 200, { ok: true, ...out, serverTime: nowMs })
          return
        }

        if (method === 'GET' && subRoute === 'export.csv') {
          const host = await engine.authenticateHost(extractHostToken(req))
          if (!host) throw new EngineError('UNAUTHORIZED', 'Cần đăng nhập quản trị viên.', 401)
          const { filename, csv } = await engine.exportRoomCsv(host.hostId, roomId)
          res.writeHead(200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            'Cache-Control': 'no-store',
          })
          res.end(csv)
          return
        }

        if (method === 'GET' && subRoute === 'screen') {
          const screenToken = parsedUrl.searchParams.get('token')
          const snapshot = await engine.getProjectorSnapshot(roomId, screenToken, pubOrigin)
          sendJson(res, 200, { ok: true, snapshot, serverTime: nowMs })
          return
        }

        if (method === 'GET' && subRoute === 'player') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) {
            throw new EngineError('UNAUTHORIZED', 'Phiên sinh viên không hợp lệ hoặc đã hết hạn.', 401)
          }
          if (pAuth.kicked) {
            throw new EngineError('KICKED', 'Bạn đã bị loại khỏi phòng trước giờ thi.', 403)
          }
          const snapshot = await engine.getPlayerSnapshot(roomId, pAuth.participantId, pubOrigin)
          sendJson(res, 200, { ok: true, snapshot, serverTime: nowMs })
          return
        }

        if (method === 'POST' && subRoute === 'answer') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) throw new EngineError('UNAUTHORIZED', 'Chưa xác thực người chơi.', 401)
          checkCommandRate(pAuth.participantId, nowMs)
          const body = await readJsonBody<Omit<PlayerAnswerCommand, 'roomId'>>(req)
          const ack = await engine.submitQuizAnswer(pAuth.participantId, { ...body, roomId })
          sendJson(res, ack.ok ? 200 : 409, ack)
          return
        }

        if (method === 'POST' && subRoute === 'minigame-draft') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) throw new EngineError('UNAUTHORIZED', 'Chưa xác thực người chơi.', 401)
          checkCommandRate(pAuth.participantId, nowMs)
          const body = await readJsonBody<Omit<PlayerMinigameDraftCommand, 'roomId'>>(req)
          const ack = await engine.submitMinigameDraft(pAuth.participantId, { ...body, roomId })
          sendJson(res, ack.ok ? 200 : 409, ack)
          return
        }

        if (method === 'POST' && subRoute === 'flight-action') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) throw new EngineError('UNAUTHORIZED', 'Chưa xác thực người chơi.', 401)
          checkCommandRate(pAuth.participantId, nowMs)
          const body = await readJsonBody<Omit<PlayerFlightActionCommand, 'roomId'>>(req)
          const ack = await engine.submitFlightAction(pAuth.participantId, { ...body, roomId })
          sendJson(res, ack.ok ? 200 : 409, ack)
          return
        }

        if (method === 'POST' && subRoute === 'bamboo-drop') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) throw new EngineError('UNAUTHORIZED', 'Chưa xác thực người chơi.', 401)
          checkCommandRate(pAuth.participantId, nowMs)
          const body = await readJsonBody<Omit<PlayerBambooDropCommand, 'roomId'>>(req)
          const ack = await engine.submitBambooDrop(pAuth.participantId, { ...body, roomId })
          sendJson(res, ack.ok ? 200 : 409, ack)
          return
        }

        if (method === 'POST' && subRoute === 'lobby-emote') {
          const pAuth = await engine.authenticatePlayer(roomId, extractPlayerToken(req, roomId))
          if (!pAuth) throw new EngineError('UNAUTHORIZED', 'Chưa xác thực người chơi.', 401)
          const body = await readJsonBody<Omit<PlayerLobbyEmoteCommand, 'roomId'>>(req)
          const resEmote = await emitLobbyEmote(roomId, pAuth.participantId, body.emote, nowMs)
          sendJson(res, resEmote.ok ? 200 : 429, { ...resEmote, serverTime: nowMs })
          return
        }
      }

      // Optional Static SPA Serving for Staging / Production
      if (serveStatic && method === 'GET' && !pathname.startsWith('/api/') && existsSync(webDistDir)) {
        const safeRel = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '')
        let candidate = join(webDistDir, safeRel)
        if (!existsSync(candidate) || statSync(candidate).isDirectory()) {
          candidate = join(webDistDir, 'index.html')
        }
        if (existsSync(candidate)) {
          const ext = extname(candidate).toLowerCase()
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
            'Referrer-Policy': 'same-origin',
          })
          res.end(readFileSync(candidate))
          return
        }
      }

      sendJson(res, 404, { error: 'not_found', ok: false, code: 'NOT_FOUND', serverTime: nowMs })
    } catch (err) {
      if (err instanceof EngineError) {
        sendJson(res, err.status, {
          ok: false,
          code: err.code,
          message: err.message,
          serverTime: engine.now(),
        })
        return
      }
      sendJson(res, 500, {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: 'Lỗi máy chủ nội bộ.',
        serverTime: engine.now(),
      })
    }
  })

  // ===========================================================================
  // Socket.IO Server & Role-Isolated Broadcast Channels
  // ===========================================================================

  const io = new SocketIOServer(httpServer, {
    serveClient: false,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin
      callback(null, !configuredOrigin || !origin || origin === configuredOrigin)
    },
    cors: {
      origin: configuredOrigin ?? true,
      credentials: true,
    },
  })

  interface SocketSessionMeta {
    role: 'host' | 'screen' | 'player'
    roomId: string
    hostId?: string
    hostToken?: string
    expiryTimer?: NodeJS.Timeout
    participantId?: string
  }

  const socketMeta = new Map<string, SocketSessionMeta>()
  const playerSocketsByRoom = new Map<string, Map<string, Set<Socket>>>()

  const registerPlayerSocket = (roomId: string, participantId: string, sock: Socket) => {
    let byParticipant = playerSocketsByRoom.get(roomId)
    if (!byParticipant) {
      byParticipant = new Map()
      playerSocketsByRoom.set(roomId, byParticipant)
    }
    let set = byParticipant.get(participantId)
    if (!set) {
      set = new Set()
      byParticipant.set(participantId, set)
    }
    set.add(sock)
  }

  const unregisterPlayerSocket = (roomId: string, participantId: string, sock: Socket) => {
    const byParticipant = playerSocketsByRoom.get(roomId)
    if (!byParticipant) return
    const set = byParticipant.get(participantId)
    if (set) {
      set.delete(sock)
      if (set.size === 0) byParticipant.delete(participantId)
    }
    if (byParticipant.size === 0) playerSocketsByRoom.delete(roomId)
  }

  engine.onPlayerSessionRotated = (roomId, participantId) => {
    for (const socket of playerSocketsByRoom.get(roomId)?.get(participantId) ?? []) {
      socket.emit('room.error', {
        code: 'UNAUTHORIZED',
        message: 'Phiên sinh viên đã được chuyển sang thiết bị khác.',
      })
      socket.disconnect(true)
    }
  }

  engine.setBroadcastHandler(({ roomId, events, bundle, kickedParticipantId }) => {
    const isProgressOnly = events.length === 1 && events[0] === 'progress.updated'

    if (kickedParticipantId) {
      const kickedSet = playerSocketsByRoom.get(roomId)?.get(kickedParticipantId)
      if (kickedSet) {
        for (const s of kickedSet) {
          s.emit('player.kicked', {
            roomId,
            message: 'Bạn đã bị quản trị viên loại khỏi sảnh chờ.',
          })
          s.leave(`room:${roomId}:players`)
        }
      }
    }

    // Host channel gets full HostRoomSnapshot
    io.to(`room:${roomId}:host`).emit('room.snapshot', {
      events,
      snapshot: bundle.host,
    })

    // Projector channel gets read-only ProjectorRoomSnapshot (no MSSV, no unrevealed answers)
    io.to(`room:${roomId}:screen`).emit('room.snapshot', {
      events,
      snapshot: bundle.screen,
    })

    if (isProgressOnly) {
      // O(1) lightweight progress delta to all players in room
      io.to(`room:${roomId}:players`).emit('progress.updated', {
        roomId,
        roomVersion: bundle.screen.roomVersion,
        eventId: bundle.screen.eventId,
        serverTime: bundle.screen.serverTime,
        progress: bundle.screen.progress,
      })
      return
    }

    // Full phase / reveal / rank / finish transition: send personalized PlayerRoomSnapshot to each connected participant
    const byParticipant = playerSocketsByRoom.get(roomId)
    if (byParticipant) {
      for (const [pid, sockets] of byParticipant.entries()) {
        if (pid === kickedParticipantId) continue
        const pSnap = bundle.buildPlayer(pid)
        if (!pSnap) continue
        for (const s of sockets) {
          s.emit('room.snapshot', {
            events,
            snapshot: pSnap,
          })
        }
      }
    }
  })

  io.on('connection', async (socket) => {
    // Always emit clock.sync on connect per baseline contract & README
    socket.emit('clock.sync', { serverTime: engine.now() })

    socket.on('clock.ping', (clientSentAt: unknown, cb?: (res: { serverTime: number; clientSentAt: unknown }) => void) => {
      if (typeof cb === 'function') {
        cb({ serverTime: engine.now(), clientSentAt })
      } else {
        socket.emit('clock.sync', { serverTime: engine.now() })
      }
    })

    // Authenticate role subscription if handshake auth provides { role, roomId }
    const auth = (socket.handshake.auth ?? {}) as {
      role?: 'host' | 'screen' | 'player'
      roomId?: string
      screenToken?: string
      playerToken?: string
      hostToken?: string
    }
    const cookies = parseCookies(socket.handshake.headers.cookie)

    if (auth.role && auth.roomId) {
      const roomId = String(auth.roomId)
      try {
        if (auth.role === 'host') {
          const rawHostToken = cookies.hcm_host_session ?? auth.hostToken ?? null
          const host = await engine.authenticateHost(rawHostToken)
          if (!host) {
            socket.emit('room.error', { code: 'UNAUTHORIZED', message: 'Phiên quản trị viên hết hạn.' })
            return
          }
          const snap = await engine.getHostSnapshot(host.hostId, roomId)
          if (!socket.connected) return
          const expiryTimer = setTimeout(() => socket.disconnect(true), Math.max(0, host.expiresAt - engine.now()))
          expiryTimer.unref()
          socketMeta.set(socket.id, { role: 'host', roomId, hostId: host.hostId, hostToken: rawHostToken!, expiryTimer })
          await socket.join(`room:${roomId}:host`)
          socket.emit('room.snapshot', { events: [], snapshot: snap })
        } else if (auth.role === 'screen') {
          const snap = await engine.getProjectorSnapshot(roomId, auth.screenToken ?? null)
          socketMeta.set(socket.id, { role: 'screen', roomId })
          await socket.join(`room:${roomId}:screen`)
          socket.emit('room.snapshot', { events: [], snapshot: snap })
        } else if (auth.role === 'player') {
          const explicitToken =
            typeof auth.playerToken === 'string' && auth.playerToken.trim()
              ? auth.playerToken.trim()
              : null
          const rawPlayerToken = explicitToken ?? cookies[`hcm_player_${roomId}`] ?? null
          const pAuth = await engine.authenticatePlayer(roomId, rawPlayerToken)
          if (!pAuth) {
            socket.emit('room.error', {
              code: 'UNAUTHORIZED',
              message: 'Phiên sinh viên không hợp lệ.',
            })
            return
          }
          if (pAuth.kicked) {
            socket.emit('player.kicked', {
              roomId,
              message: 'Bạn đã bị loại khỏi phòng trước giờ thi.',
            })
            return
          }
          if (!socket.connected) return
          const becameOnline = engine.presence.connectStudent(
            socket.id,
            roomId,
            pAuth.participantId,
            engine.now(),
          )
          socketMeta.set(socket.id, {
            role: 'player',
            roomId,
            participantId: pAuth.participantId,
          })
          registerPlayerSocket(roomId, pAuth.participantId, socket)
          await socket.join(`room:${roomId}:players`)

          const snap = await engine.getPlayerSnapshot(roomId, pAuth.participantId)
          socket.emit('room.snapshot', { events: [], snapshot: snap })

          if (becameOnline) {
            engine.notifyPresenceChanged(roomId)
          }
        }
      } catch (err) {
        if (err instanceof EngineError) {
          socket.emit('room.error', { code: err.code, message: err.message })
        }
      }
    }

    socket.on('presence.heartbeat', (_payload: unknown, cb?: (res: { ok: boolean; serverTime: number }) => void) => {
      const nowMs = engine.now()
      engine.presence.heartbeat(socket.id, nowMs)
      cb?.({ ok: true, serverTime: nowMs })
    })

    socket.on('host.command', async (cmd: HostCommand, cb?: (res: CommandAck) => void) => {
      const meta = socketMeta.get(socket.id)
      const nowMs = engine.now()
      if (!meta || meta.role !== 'host' || !meta.hostId || meta.roomId !== cmd?.roomId) {
        cb?.({
          ok: false,
          commandId: cmd?.commandId ?? '',
          code: 'FORBIDDEN',
          message: 'Chỉ quản trị viên sở hữu phòng mới có quyền điều khiển.',
          roomVersion: 0,
          serverTime: nowMs,
        })
        return
      }
      try {
        checkCommandRate(meta.hostId, nowMs)
        const host = await engine.authenticateHost(meta.hostToken)
        if (!host) {
          throw new EngineError('UNAUTHORIZED', 'Phiên quản trị viên hết hạn.', 401)
        }
        const res = await engine.handleHostCommand(meta.hostId, cmd)
        cb?.(res.ack)
      } catch (err) {
        const e = err instanceof EngineError ? err : null
        cb?.({
          ok: false,
          commandId: cmd?.commandId ?? '',
          code: e?.code ?? 'INTERNAL_ERROR',
          message: e?.message ?? 'Lỗi thực thi lệnh.',
          roomVersion: 0,
          serverTime: engine.now(),
        })
      }
    })

    socket.on('player.answer', async (cmd: PlayerAnswerCommand, cb?: (res: CommandAck) => void) => {
      const meta = socketMeta.get(socket.id)
      const nowMs = engine.now()
      if (!meta || meta.role !== 'player' || !meta.participantId || meta.roomId !== cmd?.roomId) {
        cb?.({
          ok: false,
          commandId: cmd?.commandId ?? '',
          code: 'FORBIDDEN',
          message: 'Phiên người chơi không hợp lệ.',
          roomVersion: 0,
          serverTime: nowMs,
        })
        return
      }
      try {
        checkCommandRate(meta.participantId, nowMs)
        const ack = await engine.submitQuizAnswer(meta.participantId, cmd)
        cb?.(ack)
      } catch (err) {
        const e = err instanceof EngineError ? err : null
        cb?.({
          ok: false,
          commandId: cmd?.commandId ?? '',
          code: e?.code ?? 'INTERNAL_ERROR',
          message: e?.message ?? 'Lỗi nộp câu trả lời.',
          roomVersion: 0,
          serverTime: engine.now(),
        })
      }
    })

    socket.on(
      'player.minigame.draft',
      async (cmd: PlayerMinigameDraftCommand, cb?: (res: CommandAck) => void) => {
        const meta = socketMeta.get(socket.id)
        const nowMs = engine.now()
        if (!meta || meta.role !== 'player' || !meta.participantId || meta.roomId !== cmd?.roomId) {
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: 'FORBIDDEN',
            message: 'Phiên người chơi không hợp lệ.',
            roomVersion: 0,
            serverTime: nowMs,
          })
          return
        }
        try {
          checkCommandRate(meta.participantId, nowMs)
          const ack = await engine.submitMinigameDraft(meta.participantId, cmd)
          cb?.(ack)
        } catch (err) {
          const e = err instanceof EngineError ? err : null
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: e?.code ?? 'INTERNAL_ERROR',
            message: e?.message ?? 'Lỗi lưu minigame.',
            roomVersion: 0,
            serverTime: engine.now(),
          })
        }
      },
    )

    socket.on(
      'player.flight.action',
      async (cmd: PlayerFlightActionCommand, cb?: (res: CommandAck) => void) => {
        const meta = socketMeta.get(socket.id)
        const nowMs = engine.now()
        if (!meta || meta.role !== 'player' || !meta.participantId || meta.roomId !== cmd?.roomId) {
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: 'FORBIDDEN',
            message: 'Phiên người chơi không hợp lệ.',
            roomVersion: 0,
            serverTime: nowMs,
          })
          return
        }
        try {
          checkCommandRate(meta.participantId, nowMs)
          const ack = await engine.submitFlightAction(meta.participantId, cmd)
          cb?.(ack)
        } catch (err) {
          const e = err instanceof EngineError ? err : null
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: e?.code ?? 'INTERNAL_ERROR',
            message: e?.message ?? 'Lỗi thao tác Chuyến bay Hòa bình.',
            roomVersion: 0,
            serverTime: engine.now(),
          })
        }
      },
    )

    socket.on(
      'player.bamboo.drop',
      async (cmd: PlayerBambooDropCommand, cb?: (res: CommandAck) => void) => {
        const meta = socketMeta.get(socket.id)
        const nowMs = engine.now()
        if (!meta || meta.role !== 'player' || !meta.participantId || meta.roomId !== cmd?.roomId) {
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: 'FORBIDDEN',
            message: 'Phiên người chơi không hợp lệ.',
            roomVersion: 0,
            serverTime: nowMs,
          })
          return
        }
        try {
          checkCommandRate(meta.participantId, nowMs)
          const ack = await engine.submitBambooDrop(meta.participantId, cmd)
          cb?.(ack)
        } catch (err) {
          const e = err instanceof EngineError ? err : null
          cb?.({
            ok: false,
            commandId: cmd?.commandId ?? '',
            code: e?.code ?? 'INTERNAL_ERROR',
            message: e?.message ?? 'Lỗi thả đốt tre.',
            roomVersion: 0,
            serverTime: engine.now(),
          })
        }
      },
    )

    socket.on(
      'player.lobby.emote',
      async (cmd: PlayerLobbyEmoteCommand, cb?: (res: { ok: boolean; code?: string; serverTime: number }) => void) => {
        const meta = socketMeta.get(socket.id)
        const nowMs = engine.now()
        if (!meta || meta.role !== 'player' || !meta.participantId || meta.roomId !== cmd?.roomId) {
          cb?.({ ok: false, code: 'FORBIDDEN', serverTime: nowMs })
          return
        }
        const resEmote = await emitLobbyEmote(meta.roomId, meta.participantId, cmd.emote, nowMs)
        cb?.({ ok: resEmote.ok, code: resEmote.code, serverTime: nowMs })
      },
    )

    socket.on('disconnect', () => {
      const meta = socketMeta.get(socket.id)
      socketMeta.delete(socket.id)
      if (meta?.expiryTimer) clearTimeout(meta.expiryTimer)
      if (meta?.role === 'player' && meta.participantId) {
        unregisterPlayerSocket(meta.roomId, meta.participantId, socket)
        const disc = engine.presence.disconnectSocket(socket.id, engine.now())
        if (disc?.becameOffline) {
          engine.notifyPresenceChanged(meta.roomId)
        }
      }
    })
  })

  return {
    httpServer,
    io,
    engine,
    async close() {
      await engine.shutdown()
      await new Promise<void>((resolveClose) => {
        io.close(() => resolveClose())
      })
      if (httpServer.listening) {
        await new Promise<void>((resolveClose) => {
          httpServer.close(() => resolveClose())
        })
      }
    },
  }
}
