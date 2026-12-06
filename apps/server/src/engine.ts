import { randomUUID } from 'node:crypto'
import {
  BAMBOO_CONSTANTS,
  type CommandAck,
  type ErrorCode,
  type HostCommand,
  type HostRoomSnapshot,
  type PlayerAnswerCommand,
  type PlayerBambooDropCommand,
  type PlayerFlightActionCommand,
  type PlayerMinigameDraftCommand,
  type PlayerRoomSnapshot,
  type ProjectorRoomSnapshot,
} from '../../../packages/contracts/index.ts'
import type { DatabaseAdapter, Queryable } from './storage/db.ts'
import { loadBundledContent } from './storage/seed.ts'
import {
  assignUniqueDisplayName,
  generateOpaqueToken,
  generateRecoveryCode,
  hashSecretToken,
  normalizeDisplayName,
  normalizeMssv,
  verifyPassword,
} from './identity/tokens.ts'
import { generateUniqueRoomPin } from './rooms/pin.ts'
import { PresenceTracker, ProgressCoalescer } from './rooms/presence.ts'
import {
  buildRoomSnapshots,
  loadVersionFromDb,
  toNullableNum,
  toNum,
  type CachedContentVersion,
  type ParticipantRow,
  type RoomRow,
  type RoomSnapshotBundle,
  type RoundRow,
} from './rooms/snapshots.ts'
import { buildCanonicalRoundPlan } from './rounds/plan.ts'
import {
  scoreQuizFirstTry,
  scoreQuizRetry,
  scoreQuizTimeout,
  scoreQuizWrongAttempt,
} from './scoring/quiz.ts'
import {
  buildFlightRoundSchedule,
  convertBambooTechPoints,
  createBambooSchedule,
  scoreBambooDropAtTime,
  scoreCouncilSubmission,
  scoreFlightSubmission,
  scorePairsSubmission,
  verifyFlightUnscramble,
  type FlightRoundSchedule,
} from './scoring/minigames.ts'
import { computeCompetitionLeaderboard } from './scoring/ranking.ts'
import { generateRoomResultsCsv } from './reports/csv.ts'

export class EngineError extends Error {
  readonly code: ErrorCode
  readonly status: number

  constructor(code: ErrorCode, message: string, status = 400) {
    super(message)
    this.name = 'EngineError'
    this.code = code
    this.status = status
  }
}

export type BroadcastEventType =
  | 'lobby.updated'
  | 'phase.changed'
  | 'progress.updated'
  | 'results.revealed'
  | 'ranks.updated'
  | 'game.finished'

export interface RoomBroadcastEvent {
  roomId: string
  events: BroadcastEventType[]
  bundle: RoomSnapshotBundle
  kickedParticipantId?: string
}

export interface GameEngineOptions {
  db: DatabaseAdapter
  now?: () => number
  publicOrigin?: string
  countdownDurationMs?: number
  enableBackgroundTimers?: boolean
  bambooRanked?: boolean
  onBroadcast?: (evt: RoomBroadcastEvent) => void
}

const HOST_SESSION_TTL_MS = 12 * 60 * 60 * 1000
const RECOVERY_CODE_TTL_MS = 10 * 60 * 1000

export class GameEngine {
  readonly db: DatabaseAdapter
  private readonly bambooRanked: boolean
  onPlayerSessionRotated?: (roomId: string, participantId: string) => void
  readonly presence = new PresenceTracker()
  private readonly nowFn: () => number
  private defaultPublicOrigin: string
  private readonly countdownDurationMs: number
  private readonly enableBackgroundTimers: boolean
  private onBroadcast?: (evt: RoomBroadcastEvent) => void
  private readonly contentCache = new Map<string, CachedContentVersion>()
  private readonly roomLocks = new Map<string, Promise<void>>()
  private readonly roomTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly scheduledAnswerFlush = new Set<string>()
  private readonly pendingAnswerBatches = new Map<
    string,
    Array<{
      participantId: string
      cmd: PlayerAnswerCommand
      optIdx: number
      receivedAt: number
      resolve: (ack: CommandAck) => void
      reject: (err: unknown) => void
    }>
  >()
  private readonly coalescer: ProgressCoalescer
  private sweepInterval: ReturnType<typeof setInterval> | null = null

  constructor(options: GameEngineOptions) {
    this.db = options.db
    this.bambooRanked = options.bambooRanked ?? true
    this.nowFn = options.now ?? (() => Date.now())
    this.defaultPublicOrigin = options.publicOrigin ?? 'http://127.0.0.1:5173'
    this.countdownDurationMs = options.countdownDurationMs ?? 3000
    this.enableBackgroundTimers = options.enableBackgroundTimers ?? true
    this.onBroadcast = options.onBroadcast

    this.coalescer = new ProgressCoalescer((roomId) => {
      void this.emitRoomProgress(roomId)
    })

    if (this.enableBackgroundTimers) {
      this.sweepInterval = setInterval(() => {
        void this.processDueTimers()
      }, 1000)
      this.sweepInterval.unref?.()
    }
  }

  setBroadcastHandler(fn: (evt: RoomBroadcastEvent) => void): void {
    this.onBroadcast = fn
  }

  setDefaultPublicOrigin(origin: string): void {
    this.defaultPublicOrigin = origin
  }

  now(): number {
    return this.nowFn()
  }

  notifyPresenceChanged(roomId: string): void {
    this.coalescer.schedule(roomId)
  }

  async shutdown(): Promise<void> {
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval)
      this.sweepInterval = null
    }
    for (const timer of this.roomTimers.values()) {
      clearTimeout(timer)
    }
    this.roomTimers.clear()
    this.coalescer.clearAll()
  }

  private async getContent(
    version = 'hcm202-v1',
    queryable: DatabaseAdapter | Queryable = this.db,
  ): Promise<CachedContentVersion> {
    const cached = this.contentCache.get(version)
    if (cached) return cached
    const loaded = await loadVersionFromDb(queryable, version)
    this.contentCache.set(version, loaded)
    return loaded
  }

  private async getRoomContent(room: RoomRow, queryable: Queryable = this.db): Promise<CachedContentVersion> {
    if (room.game_version === 'hcm202-v2') {
      // Rooms created before the v2 refresh reference v1 question IDs.
      const firstRound = await queryable.query<{ question_id: string }>(
        'SELECT question_id FROM rounds WHERE room_id = $1 AND round_no = 1',
        [room.id],
      )
      if (firstRound.rows[0]?.question_id?.startsWith('hcm202-v1:')) {
        const cached = this.contentCache.get('hcm202-v2-legacy')
        if (cached) return cached
        const legacy = {
          ...(await this.getContent('hcm202-v1', queryable)),
          version: room.game_version,
          minigames: loadBundledContent('hcm202-v2-legacy').minigames,
        }
        this.contentCache.set('hcm202-v2-legacy', legacy)
        return legacy
      }
    }
    return this.getContent(room.game_version, queryable)
  }

  private async withRoomLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomId) ?? Promise.resolve()
    let release!: () => void
    const curr = new Promise<void>((r) => {
      release = r
    })
    this.roomLocks.set(roomId, curr)
    await prev
    try {
      return await fn()
    } finally {
      release()
      if (this.roomLocks.get(roomId) === curr) {
        this.roomLocks.delete(roomId)
      }
    }
  }

  private scheduleRoomDeadlineTimer(roomId: string, targetMs: number): void {
    const prev = this.roomTimers.get(roomId)
    if (prev) clearTimeout(prev)
    if (!this.enableBackgroundTimers) return

    const delay = Math.max(5, targetMs - this.now())
    const timer = setTimeout(() => {
      this.roomTimers.delete(roomId)
      void this.processRoomDueTimer(roomId)
    }, delay)
    timer.unref?.()
    this.roomTimers.set(roomId, timer)
  }

  private clearRoomDeadlineTimer(roomId: string): void {
    const prev = this.roomTimers.get(roomId)
    if (prev) {
      clearTimeout(prev)
      this.roomTimers.delete(roomId)
    }
  }

  private async emitRoomProgress(roomId: string): Promise<void> {
    if (!this.onBroadcast) return
    try {
      const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
      if (roomRes.rows.length === 0) return
      const room = roomRes.rows[0]!
      const content = await this.getRoomContent(room)
      const bundle = await buildRoomSnapshots(
        this.db,
        room,
        content,
        this.presence,
        this.defaultPublicOrigin,
        this.now(),
      )
      this.onBroadcast({ roomId, events: ['progress.updated'], bundle })
    } catch {
      // Ignore transient broadcast error during shutdown
    }
  }

  private async emitBroadcast(
    roomId: string,
    events: BroadcastEventType[],
    originOverride?: string,
    kickedParticipantId?: string,
  ): Promise<RoomSnapshotBundle> {
    this.coalescer.cancel(roomId)
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    if (roomRes.rows.length === 0) {
      throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    }
    const room = roomRes.rows[0]!
    const content = await this.getRoomContent(room)
    const bundle = await buildRoomSnapshots(
      this.db,
      room,
      content,
      this.presence,
      originOverride ?? this.defaultPublicOrigin,
      this.now(),
    )
    this.onBroadcast?.({ roomId, events, bundle, kickedParticipantId })
    return bundle
  }

  // =========================================================================
  // Startup Recovery & Due Timers (PLAN §5, §8, C3)
  // =========================================================================

  async recoverActiveRooms(): Promise<void> {
    const activeRes = await this.db.query<RoomRow>(
      'SELECT * FROM rooms WHERE is_active = TRUE',
    )
    const nowMs = this.now()
    for (const room of activeRes.rows) {
      if (room.phase === 'countdown' && room.countdown_ends_at !== null) {
        const endsAt = toNum(room.countdown_ends_at)
        if (nowMs >= endsAt) {
          await this.processRoomDueTimer(room.id)
        } else {
          this.scheduleRoomDeadlineTimer(room.id, endsAt)
        }
      } else if (
        (room.phase === 'question' || room.phase === 'minigame') &&
        room.active_round_id
      ) {
        const rdRes = await this.db.query<RoundRow>('SELECT * FROM rounds WHERE id = $1', [
          room.active_round_id,
        ])
        const rd = rdRes.rows[0]
        if (rd && rd.status === 'open' && rd.deadline !== null) {
          const dl = toNum(rd.deadline)
          if (nowMs >= dl) {
            await this.processRoomDueTimer(room.id)
          } else {
            this.scheduleRoomDeadlineTimer(room.id, dl)
          }
        }
      }
    }
  }

  async processDueTimers(): Promise<void> {
    const nowMs = this.now()
    const expiredPresenceRooms = this.presence.sweepExpired(nowMs)
    for (const roomId of expiredPresenceRooms) {
      this.coalescer.schedule(roomId)
    }

    const activeRes = await this.db.query<{
      id: string
      phase: string
      countdown_ends_at: string | number | null
      active_round_id: string | null
    }>(
      "SELECT id, phase, countdown_ends_at, active_round_id FROM rooms WHERE is_active = TRUE AND phase IN ('countdown', 'question', 'minigame')",
    )

    for (const r of activeRes.rows) {
      if (r.phase === 'countdown' && r.countdown_ends_at !== null && nowMs >= toNum(r.countdown_ends_at)) {
        await this.processRoomDueTimer(r.id)
      } else if ((r.phase === 'question' || r.phase === 'minigame') && r.active_round_id) {
        const rdRes = await this.db.query<{ deadline: string | number | null; status: string }>(
          'SELECT deadline, status FROM rounds WHERE id = $1',
          [r.active_round_id],
        )
        const rd = rdRes.rows[0]
        if (rd && rd.status === 'open' && rd.deadline !== null && nowMs >= toNum(rd.deadline)) {
          await this.processRoomDueTimer(r.id)
        }
      }
    }
  }

  async processRoomDueTimer(roomId: string): Promise<void> {
    let emittedEvents: BroadcastEventType[] | null = null
    await this.withRoomLock(roomId, async () => {
      const nowMs = this.now()
      const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
      const room = roomRes.rows[0]
      if (!room || !room.is_active) return

      if (
        room.phase === 'countdown' &&
        room.countdown_ends_at !== null &&
        nowMs >= toNum(room.countdown_ends_at)
      ) {
        await this.db.transaction(async (tx) => {
          const locked = await tx.query<RoomRow>(
            'SELECT * FROM rooms WHERE id = $1 FOR UPDATE',
            [roomId],
          )
          const cur = locked.rows[0]
          if (!cur || cur.phase !== 'countdown') return
          await tx.query(
            `UPDATE rooms
             SET phase = 'stage',
                 current_stage_index = 0,
                 stage_mode = 'intro',
                 countdown_ends_at = NULL,
                 room_version = room_version + 1
             WHERE id = $1`,
            [roomId],
          )
          emittedEvents = ['phase.changed']
        })
      } else if (
        (room.phase === 'question' || room.phase === 'minigame') &&
        room.active_round_id
      ) {
        const rdRes = await this.db.query<RoundRow>('SELECT * FROM rounds WHERE id = $1', [
          room.active_round_id,
        ])
        const rd = rdRes.rows[0]
        if (rd && rd.status === 'open' && rd.deadline !== null && nowMs >= toNum(rd.deadline)) {
          const closed = await this.closeOpenRoundLocked(roomId, rd.id, nowMs)
          if (closed) {
            emittedEvents = ['results.revealed', 'ranks.updated', 'phase.changed']
          }
        }
      }
    })

    if (emittedEvents) {
      await this.emitBroadcast(roomId, emittedEvents)
    }
  }

  // =========================================================================
  // Host Authentication & Session Management (B2)
  // =========================================================================

  async loginHost(
    username: string,
    password: string,
  ): Promise<{
    hostId: string
    username: string
    displayName: string
    rawSessionToken: string
    expiresAt: number
  }> {
    const cleanUser = String(username ?? '')
      .trim()
      .toLowerCase()
    const hostRes = await this.db.query<{
      id: string
      username: string
      display_name: string
      password_hash: string
    }>('SELECT id, username, display_name, password_hash FROM hosts WHERE username = $1', [
      cleanUser,
    ])

    const host = hostRes.rows[0]
    if (!host || !verifyPassword(String(password ?? ''), host.password_hash)) {
      throw new EngineError('UNAUTHORIZED', 'Tài khoản hoặc mật khẩu quản trị viên không đúng.', 401)
    }

    const nowMs = this.now()
    const rawSessionToken = generateOpaqueToken(32)
    const tokenHash = hashSecretToken(rawSessionToken)
    const expiresAt = nowMs + HOST_SESSION_TTL_MS

    await this.db.query(
      `INSERT INTO host_sessions (id, host_id, token_hash, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [`hs:${randomUUID()}`, host.id, tokenHash, expiresAt, nowMs],
    )

    return {
      hostId: host.id,
      username: host.username,
      displayName: host.display_name,
      rawSessionToken,
      expiresAt,
    }
  }

  async authenticateHost(
    rawToken: string | null | undefined,
  ): Promise<{ hostId: string; username: string; displayName: string; expiresAt: number } | null> {
    if (!rawToken) return null
    const tokenHash = hashSecretToken(rawToken)
    const nowMs = this.now()
    const res = await this.db.query<{
      host_id: string
      username: string
      display_name: string
      expires_at: string | number
    }>(
      `SELECT hs.host_id, h.username, h.display_name, hs.expires_at
       FROM host_sessions hs
       JOIN hosts h ON h.id = hs.host_id
       WHERE hs.token_hash = $1`,
      [tokenHash],
    )
    const row = res.rows[0]
    if (!row || nowMs >= toNum(row.expires_at)) {
      return null
    }
    return {
      hostId: row.host_id,
      username: row.username,
      displayName: row.display_name,
      expiresAt: toNum(row.expires_at),
    }
  }

  async logoutHost(rawToken: string | null | undefined): Promise<void> {
    if (!rawToken) return
    await this.db.query('DELETE FROM host_sessions WHERE token_hash = $1', [
      hashSecretToken(rawToken),
    ])
  }

  async listHostRooms(hostId: string): Promise<
    Array<{
      roomId: string
      pin: string
      title: string
      phase: string
      isActive: boolean
      createdAt: number
      startedAt: number | null
      endedAt: number | null
      finishReason: string | null
      joinedCount: number
      competingCount: number
    }>
  > {
    const res = await this.db.query<{
      id: string
      pin: string
      title: string
      phase: string
      is_active: boolean
      created_at: string | number
      started_at: string | number | null
      ended_at: string | number | null
      finish_reason: string | null
      joined_count: string | number
      competing_count: string | number
    }>(
      `SELECT r.id, r.pin, r.title, r.phase, r.is_active, r.created_at, r.started_at, r.ended_at, r.finish_reason,
              COUNT(p.id) FILTER (WHERE p.kicked = FALSE) AS joined_count,
              COUNT(p.id) FILTER (WHERE p.is_competing = TRUE AND p.kicked = FALSE) AS competing_count
       FROM rooms r
       LEFT JOIN participants p ON p.room_id = r.id
       WHERE r.host_id = $1
       GROUP BY r.id
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [hostId],
    )

    return res.rows.map((r) => ({
      roomId: r.id,
      pin: r.pin,
      title: r.title,
      phase: r.phase,
      isActive: Boolean(r.is_active),
      createdAt: toNum(r.created_at),
      startedAt: toNullableNum(r.started_at),
      endedAt: toNullableNum(r.ended_at),
      finishReason: r.finish_reason,
      joinedCount: Number(r.joined_count ?? 0),
      competingCount: Number(r.competing_count ?? 0),
    }))
  }

  // =========================================================================
  // Room Creation, PIN Lookup & Student Join / Recovery (B3 & B4)
  // =========================================================================

  async createRoom(
    hostId: string,
    input: {
      title?: string
      capacity?: number
      questionDurationSec?: number
      contentVersion?: string
      publicOrigin?: string
    },
  ): Promise<{ roomId: string; pin: string; snapshot: HostRoomSnapshot }> {
    const title = String(input.title ?? 'Lớp HCM202 · Hành trình kết nối năm châu')
      .trim()
      .slice(0, 80)
    if (!title) {
      throw new EngineError('INVALID_PAYLOAD', 'Tên buổi học không được để trống.')
    }
    const capacity = Math.max(1, Math.min(500, Math.round(Number(input.capacity ?? 50))))
    const questionDurationSec = Math.max(
      5,
      Math.min(120, Math.round(Number(input.questionDurationSec ?? 15))),
    )
    const contentVersion = input.contentVersion ?? 'hcm202-v2'
    const content = await this.getContent(contentVersion)

    const roomId = `room-${randomUUID().slice(0, 12)}`
    const screenTokenRaw = generateOpaqueToken(24)
    const screenTokenHash = hashSecretToken(screenTokenRaw)
    const nowMs = this.now()

    let allocatedPin = ''
    await this.db.transaction(async (tx) => {
      const pinRes = await tx.query<{ pin: string }>(
        'SELECT pin FROM rooms WHERE is_active = TRUE',
      )
      const activePins = new Set(pinRes.rows.map((r) => r.pin))
      allocatedPin = generateUniqueRoomPin(activePins)

      await tx.query(
        `INSERT INTO rooms (
          id, host_id, pin, title, game_version, capacity, question_duration_sec,
          phase, is_active, lobby_locked, room_version, current_stage_index,
          screen_token_hash, screen_token_raw, created_at, bamboo_ranked
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'lobby', TRUE, FALSE, 1, 0, $8, $9, $10, $11)`,
        [
          roomId,
          hostId,
          allocatedPin,
          title,
          contentVersion,
          capacity,
          questionDurationSec,
          screenTokenHash,
          screenTokenRaw,
          nowMs,
          this.bambooRanked,
        ],
      )

      // Pre-build canonical rounds for this room (18 for v1, 19 including flight for v2)
      const plan = buildCanonicalRoundPlan({ includeFlight: Boolean(content.minigames.flight) })
      for (const spec of plan) {
        const roundId = `${roomId}:r${spec.roundNo}`
        if (spec.kind === 'question') {
          const qIds = content.questionsByStage.get(spec.stageIndex) ?? []
          const qId = qIds[spec.questionInStage] ?? null
          await tx.query(
            `INSERT INTO rounds (id, room_id, round_no, kind, stage_index, question_id, status, duration_ms)
             VALUES ($1, $2, $3, 'question', $4, $5, 'pending', $6)`,
            [roundId, roomId, spec.roundNo, spec.stageIndex, qId, questionDurationSec * 1000],
          )
        } else {
          const durSec =
            spec.minigame === 'pairs'
              ? content.minigames.pairs.durationSec
              : spec.minigame === 'flight'
                ? (content.minigames.flight?.durationSec ?? 75)
                : spec.minigame === 'council'
                  ? content.minigames.council.durationSec
                  : content.minigames.bamboo.durationSec
          const sched = spec.minigame === 'bamboo' ? createBambooSchedule(roundId) : null
          await tx.query(
            `INSERT INTO rounds (id, room_id, round_no, kind, stage_index, status, duration_ms, schedule_json)
             VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7::jsonb)`,
            [
              roundId,
              roomId,
              spec.roundNo,
              spec.minigame,
              spec.stageIndex,
              durSec * 1000,
              sched ? JSON.stringify(sched) : null,
            ],
          )
        }
      }
    })

    const snapshot = await this.getHostSnapshot(
      hostId,
      roomId,
      input.publicOrigin ?? this.defaultPublicOrigin,
    )
    return { roomId, pin: allocatedPin, snapshot }
  }

  async lookupRoomByPin(pinRaw: unknown): Promise<{
    roomId: string
    pin: string
    title: string
    phase: string
    lobbyLocked: boolean
    capacity: number
    joined: number
  }> {
    const pin = String(pinRaw ?? '').trim()
    if (!/^\d{6}$/.test(pin)) {
      throw new EngineError('INVALID_PIN', 'Mã phòng (PIN) phải gồm đúng 6 chữ số.', 400)
    }

    const res = await this.db.query<{
      id: string
      pin: string
      title: string
      phase: string
      is_active: boolean
      lobby_locked: boolean
      capacity: number
      joined: string | number
    }>(
      `SELECT r.id, r.pin, r.title, r.phase, r.is_active, r.lobby_locked, r.capacity,
              COUNT(p.id) FILTER (WHERE p.kicked = FALSE) AS joined
       FROM rooms r
       LEFT JOIN participants p ON p.room_id = r.id
       WHERE r.pin = $1
       GROUP BY r.id
       ORDER BY r.is_active DESC, r.created_at DESC
       LIMIT 1`,
      [pin],
    )

    const room = res.rows[0]
    if (!room) {
      throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học với mã PIN này.', 404)
    }
    if (!room.is_active || room.phase === 'finished') {
      throw new EngineError('ROOM_FINISHED', 'Phiên học này đã kết thúc.', 409)
    }

    return {
      roomId: room.id,
      pin: room.pin,
      title: room.title,
      phase: room.phase,
      lobbyLocked: Boolean(room.lobby_locked),
      capacity: Number(room.capacity),
      joined: Number(room.joined ?? 0),
    }
  }

  async joinRoom(input: {
    pin: unknown
    displayName: unknown
    mssv: unknown
    existingPlayerToken?: string | null
    recoveryCode?: string | null
    publicOrigin?: string
  }): Promise<{
    roomId: string
    participantId: string
    playerToken: string
    resumed: boolean
    snapshot: PlayerRoomSnapshot
  }> {
    const pin = String(input.pin ?? '').trim()
    if (!/^\d{6}$/.test(pin)) {
      throw new EngineError('INVALID_PIN', 'Mã PIN gồm 6 chữ số.', 400)
    }

    const cleanName = normalizeDisplayName(input.displayName)
    if (!cleanName) {
      throw new EngineError('INVALID_NAME', 'Vui lòng nhập họ và tên hợp lệ (2–40 ký tự).', 400)
    }

    const cleanMssv = normalizeMssv(input.mssv)
    if (!cleanMssv) {
      throw new EngineError(
        'INVALID_MSSV',
        'MSSV gồm 6–12 ký tự chữ hoặc số (ví dụ: SE123456).',
        400,
      )
    }

    const roomLookup = await this.db.query<RoomRow>(
      'SELECT * FROM rooms WHERE pin = $1 ORDER BY is_active DESC, created_at DESC LIMIT 1',
      [pin],
    )
    const targetRoom = roomLookup.rows[0]
    if (!targetRoom) {
      throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học với mã PIN này.', 404)
    }

    let outParticipantId = ''
    let outPlayerToken = ''
    let resumed = false
    let didJoinNew = false
    let rotated = false

    await this.withRoomLock(targetRoom.id, async () => {
      const nowMs = this.now()
      await this.db.transaction(async (tx) => {
        const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
          targetRoom.id,
        ])
        const room = rRes.rows[0]!
        if (!room.is_active || room.phase === 'finished') {
          throw new EngineError('ROOM_FINISHED', 'Phòng học này đã kết thúc.', 409)
        }

        const existingRes = await tx.query<ParticipantRow>(
          'SELECT * FROM participants WHERE room_id = $1 AND mssv = $2',
          [room.id, cleanMssv],
        )
        const existing = existingRes.rows[0]

        if (existing) {
          if (existing.kicked) {
            throw new EngineError(
              'KICKED',
              'MSSV này đã bị quản trị viên loại khỏi phòng trước giờ thi.',
              403,
            )
          }

          // Check if caller already holds the valid session token for this participant
          const callerHash = input.existingPlayerToken
            ? hashSecretToken(input.existingPlayerToken)
            : null
          if (callerHash && callerHash === existing.session_token_hash) {
            outParticipantId = existing.id
            outPlayerToken = input.existingPlayerToken!
            resumed = true
            await tx.query('UPDATE participants SET last_seen_at = $1 WHERE id = $2', [
              nowMs,
              existing.id,
            ])
            return
          }

          // Check one-time device recovery code issued by Host
          const rawRecovery = input.recoveryCode ? input.recoveryCode.trim().toUpperCase() : ''
          if (rawRecovery) {
            const recHash = hashSecretToken(rawRecovery)
            const exp = toNullableNum(existing.recovery_expires_at)
            if (
              existing.recovery_code_hash &&
              recHash === existing.recovery_code_hash &&
              exp !== null &&
              nowMs < exp
            ) {
              const rotatedToken = generateOpaqueToken(24)
              await tx.query(
                `UPDATE participants
                 SET session_token_hash = $1,
                     recovery_code_hash = NULL,
                     recovery_expires_at = NULL,
                     last_seen_at = $2
                 WHERE id = $3`,
                [hashSecretToken(rotatedToken), nowMs, existing.id],
              )
              outParticipantId = existing.id
              outPlayerToken = rotatedToken
              resumed = true
              rotated = true
              return
            }
            throw new EngineError(
              'INVALID_RECOVERY_CODE',
              'Mã khôi phục thiết bị không đúng hoặc đã hết hạn.',
              403,
            )
          }

          throw new EngineError(
            'DUPLICATE_MSSV',
            'MSSV này đã tham gia phòng. Hãy mở lại tab cũ trên thiết bị ban đầu hoặc xin mã khôi phục 1 lần từ quản trị viên.',
            409,
          )
        }

        // New participant joining
        if (room.phase !== 'lobby') {
          throw new EngineError(
            'ROOM_ALREADY_STARTED',
            'Trận đấu đã bắt đầu và chốt danh sách dự thi, không nhận lượt vào mới.',
            409,
          )
        }
        if (room.lobby_locked) {
          throw new EngineError('ROOM_LOCKED', 'Sảnh phòng hiện đang khóa bởi quản trị viên.', 409)
        }

        const allRes = await tx.query<{ display_name: string; kicked: boolean; join_order: number }>(
          'SELECT display_name, kicked, join_order FROM participants WHERE room_id = $1 ORDER BY join_order ASC',
          [room.id],
        )
        const activePlayers = allRes.rows.filter((p) => !p.kicked)
        if (activePlayers.length >= Number(room.capacity)) {
          throw new EngineError(
            'ROOM_FULL',
            `Phòng đã đủ sức chứa tối đa (${room.capacity} sinh viên).`,
            409,
          )
        }

        const uniqueDisplayName = assignUniqueDisplayName(
          cleanName,
          activePlayers.map((p) => p.display_name),
        )
        const maxOrder = allRes.rows.reduce((m, r) => Math.max(m, Number(r.join_order)), 0)
        const newToken = generateOpaqueToken(24)
        const participantId = `p-${randomUUID().slice(0, 12)}`

        await tx.query(
          `INSERT INTO participants (
            id, room_id, mssv, display_name, join_order, session_token_hash,
            is_competing, kicked, joined_at, last_seen_at
          ) VALUES ($1, $2, $3, $4, $5, $6, FALSE, FALSE, $7, $7)`,
          [
            participantId,
            room.id,
            cleanMssv,
            uniqueDisplayName,
            maxOrder + 1,
            hashSecretToken(newToken),
            nowMs,
          ],
        )

        await tx.query('UPDATE rooms SET room_version = room_version + 1 WHERE id = $1', [room.id])

        outParticipantId = participantId
        outPlayerToken = newToken
        didJoinNew = true
      })
      if (rotated) this.onPlayerSessionRotated?.(targetRoom.id, outParticipantId)
    })

    const bundle = await this.emitBroadcast(
      targetRoom.id,
      didJoinNew ? ['lobby.updated'] : ['progress.updated'],
      input.publicOrigin ?? this.defaultPublicOrigin,
    )
    const playerSnapshot = bundle.buildPlayer(outParticipantId)
    if (!playerSnapshot) {
      throw new EngineError('INTERNAL_ERROR', 'Không tạo được phiên người chơi.', 500)
    }

    return {
      roomId: targetRoom.id,
      participantId: outParticipantId,
      playerToken: outPlayerToken,
      resumed,
      snapshot: playerSnapshot,
    }
  }

  async issueRecoveryCode(
    hostId: string,
    roomId: string,
    participantId: string,
  ): Promise<{ recoveryCode: string; expiresAt: number }> {
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    const room = roomRes.rows[0]
    if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    if (room.host_id !== hostId) {
      throw new EngineError('FORBIDDEN', 'Bạn không có quyền điều khiển phòng này.', 403)
    }

    const pRes = await this.db.query<ParticipantRow>(
      'SELECT * FROM participants WHERE id = $1 AND room_id = $2',
      [participantId, roomId],
    )
    if (pRes.rows.length === 0) {
      throw new EngineError('NOT_FOUND', 'Không tìm thấy sinh viên trong phòng.', 404)
    }

    const recoveryCode = generateRecoveryCode(8)
    const expiresAt = this.now() + RECOVERY_CODE_TTL_MS
    await this.db.query(
      'UPDATE participants SET recovery_code_hash = $1, recovery_expires_at = $2 WHERE id = $3',
      [hashSecretToken(recoveryCode), expiresAt, participantId],
    )

    return { recoveryCode, expiresAt }
  }

  async authenticatePlayer(
    roomId: string,
    rawPlayerToken: string | null | undefined,
  ): Promise<{ participantId: string; roomId: string; kicked: boolean } | null> {
    if (!rawPlayerToken) return null
    const tokenHash = hashSecretToken(rawPlayerToken)
    const res = await this.db.query<{ id: string; room_id: string; kicked: boolean }>(
      'SELECT id, room_id, kicked FROM participants WHERE room_id = $1 AND session_token_hash = $2',
      [roomId, tokenHash],
    )
    const row = res.rows[0]
    if (!row) return null
    return { participantId: row.id, roomId: row.room_id, kicked: Boolean(row.kicked) }
  }

  async resolveLobbyEmoteActor(
    roomId: string,
    participantId: string,
  ): Promise<{ displayName: string } | null> {
    const res = await this.db.query<{ display_name: string; phase: string; kicked: boolean }>(
      `SELECT p.display_name, r.phase, p.kicked
       FROM participants p
       JOIN rooms r ON r.id = p.room_id
       WHERE p.id = $1 AND p.room_id = $2`,
      [participantId, roomId],
    )
    const row = res.rows[0]
    if (!row || row.kicked || row.phase !== 'lobby') return null
    return { displayName: row.display_name }
  }

  async authenticateScreen(
    roomId: string,
    rawScreenToken: string | null | undefined,
  ): Promise<boolean> {
    if (!rawScreenToken) return false
    const tokenHash = hashSecretToken(rawScreenToken)
    const res = await this.db.query<{ screen_token_hash: string }>(
      'SELECT screen_token_hash FROM rooms WHERE id = $1',
      [roomId],
    )
    const row = res.rows[0]
    return Boolean(row && row.screen_token_hash === tokenHash)
  }

  // =========================================================================
  // Role-Scoped Snapshot Getters
  // =========================================================================

  async getHostSnapshot(
    hostId: string,
    roomId: string,
    originOverride?: string,
  ): Promise<HostRoomSnapshot> {
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    const room = roomRes.rows[0]
    if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    if (room.host_id !== hostId) {
      throw new EngineError('FORBIDDEN', 'Bạn không sở hữu phòng học này.', 403)
    }
    const content = await this.getRoomContent(room)
    const bundle = await buildRoomSnapshots(
      this.db,
      room,
      content,
      this.presence,
      originOverride ?? this.defaultPublicOrigin,
      this.now(),
    )
    return bundle.host
  }

  async getProjectorSnapshot(
    roomId: string,
    rawScreenToken: string | null | undefined,
    originOverride?: string,
  ): Promise<ProjectorRoomSnapshot> {
    const ok = await this.authenticateScreen(roomId, rawScreenToken)
    if (!ok) {
      throw new EngineError('FORBIDDEN', 'Liên kết màn chiếu không hợp lệ.', 403)
    }
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    const room = roomRes.rows[0]
    if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    const content = await this.getRoomContent(room)
    const bundle = await buildRoomSnapshots(
      this.db,
      room,
      content,
      this.presence,
      originOverride ?? this.defaultPublicOrigin,
      this.now(),
    )
    return bundle.screen
  }

  async getPlayerSnapshot(
    roomId: string,
    participantId: string,
    originOverride?: string,
  ): Promise<PlayerRoomSnapshot> {
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    const room = roomRes.rows[0]
    if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    const content = await this.getRoomContent(room)
    const bundle = await buildRoomSnapshots(
      this.db,
      room,
      content,
      this.presence,
      originOverride ?? this.defaultPublicOrigin,
      this.now(),
    )
    const snap = bundle.buildPlayer(participantId)
    if (!snap) throw new EngineError('NOT_FOUND', 'Không tìm thấy người chơi.', 404)
    if (snap.self.kicked) {
      throw new EngineError('KICKED', 'Bạn đã bị loại khỏi phòng trước giờ thi.', 403)
    }
    return snap
  }

  // =========================================================================
  // Host Commands & State Machine (C1, C2, C4)
  // =========================================================================

  async handleHostCommand(
    hostId: string,
    cmd: HostCommand,
    originOverride?: string,
  ): Promise<{ ack: CommandAck; snapshot: HostRoomSnapshot }> {
    if (!cmd.roomId || !cmd.commandId) {
      throw new EngineError('INVALID_PAYLOAD', 'Thiếu roomId hoặc commandId.', 400)
    }

    const roomCheck = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [
      cmd.roomId,
    ])
    const targetRoom = roomCheck.rows[0]
    if (!targetRoom) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    if (targetRoom.host_id !== hostId) {
      throw new EngineError('FORBIDDEN', 'Bạn không sở hữu phòng học này.', 403)
    }

    const actorScope = `host:${cmd.roomId}`
    let ackOut!: CommandAck
    let broadcastEvents: BroadcastEventType[] = []
    let nextTimerMs: number | null = null
    let clearTimer = false
    let kickedId: string | undefined

    await this.withRoomLock(cmd.roomId, async () => {
      const nowMs = this.now()
      await this.db.transaction(async (tx) => {
        const receiptRes = await tx.query<{ response_json: CommandAck | string }>(
          'SELECT response_json FROM command_receipts WHERE actor_scope = $1 AND command_id = $2',
          [actorScope, cmd.commandId],
        )
        if (receiptRes.rows.length > 0) {
          const raw = receiptRes.rows[0]!.response_json
          ackOut = typeof raw === 'string' ? (JSON.parse(raw) as CommandAck) : raw
          return
        }

        const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
          cmd.roomId,
        ])
        const room = rRes.rows[0]!
        const curVersion = Number(room.room_version)

        const saveReceipt = async (ack: CommandAck) => {
          ackOut = ack
          await tx.query(
            `INSERT INTO command_receipts (actor_scope, command_id, room_id, response_json, created_at)
             VALUES ($1, $2, $3, $4::jsonb, $5)`,
            [actorScope, cmd.commandId, room.id, JSON.stringify(ack), nowMs],
          )
        }

        // Immediate End Game (`finish`) from ANY phase per PLAN §9 & C4
        if (cmd.action === 'finish') {
          if (room.phase === 'finished') {
            await saveReceipt({
              ok: true,
              commandId: cmd.commandId,
              roomVersion: curVersion,
              serverTime: nowMs,
            })
            return
          }

          // Discard any open round for the entire class (even if some players submitted)
          if (room.active_round_id) {
            await tx.query(
              "UPDATE rounds SET status = 'discarded' WHERE id = $1 AND status = 'open'",
              [room.active_round_id],
            )
          }

          const newVersion = curVersion + 1
          await tx.query(
            `UPDATE rooms
             SET phase = 'finished',
                 is_active = FALSE,
                 active_round_id = NULL,
                 countdown_ends_at = NULL,
                 ended_at = $1,
                 finish_reason = 'host_early',
                 room_version = $2
             WHERE id = $3`,
            [nowMs, newVersion, room.id],
          )

          clearTimer = true
          broadcastEvents = ['game.finished', 'phase.changed']
          await saveReceipt({
            ok: true,
            commandId: cmd.commandId,
            roomVersion: newVersion,
            serverTime: nowMs,
          })
          return
        }

        // Optimistic version check for non-finish commands (two host tabs clicking simultaneously -> only 1 advances)
        if (Number(cmd.expectedVersion) !== curVersion) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'STALE_VERSION',
            message: 'Trạng thái phòng vừa thay đổi, đã tải lại bản mới nhất.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (cmd.action === 'close_question' || cmd.action === 'close_round') {
          const validPhase =
            cmd.action === 'close_question'
              ? room.phase === 'question'
              : room.phase === 'question' || room.phase === 'minigame'
          if (
            !validPhase ||
            !room.active_round_id ||
            !(await this.closeOpenRoundLocked(room.id, room.active_round_id, nowMs, tx))
          ) {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'WRONG_PHASE',
              message:
                cmd.action === 'close_question'
                  ? 'Chỉ chốt đáp án khi câu hỏi đang mở.'
                  : 'Chỉ chốt vòng khi câu hỏi hoặc minigame đang mở.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }
          clearTimer = true
          broadcastEvents = ['results.revealed', 'ranks.updated', 'phase.changed']
          await saveReceipt({
            ok: true,
            commandId: cmd.commandId,
            roomVersion: curVersion + 1,
            serverTime: nowMs,
          })
          return
        }

        if (cmd.action === 'lock_lobby' || cmd.action === 'unlock_lobby') {
          if (room.phase !== 'lobby') {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'WRONG_PHASE',
              message: 'Chỉ khóa/mở sảnh khi chưa bắt đầu trận.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }
          const locked = cmd.action === 'lock_lobby'
          const newVersion = curVersion + 1
          await tx.query(
            'UPDATE rooms SET lobby_locked = $1, room_version = $2 WHERE id = $3',
            [locked, newVersion, room.id],
          )
          broadcastEvents = ['lobby.updated']
          await saveReceipt({
            ok: true,
            commandId: cmd.commandId,
            roomVersion: newVersion,
            serverTime: nowMs,
          })
          return
        }

        if (cmd.action === 'kick') {
          if (room.phase !== 'lobby') {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'WRONG_PHASE',
              message: 'Chỉ loại người chơi khi đang ở sảnh chờ.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }
          if (!cmd.targetParticipantId) {
            throw new EngineError('INVALID_PAYLOAD', 'Thiếu targetParticipantId.', 400)
          }
          const newVersion = curVersion + 1
          await tx.query(
            'UPDATE participants SET kicked = TRUE, is_competing = FALSE WHERE id = $1 AND room_id = $2',
            [cmd.targetParticipantId, room.id],
          )
          await tx.query('UPDATE rooms SET room_version = $1 WHERE id = $2', [newVersion, room.id])
          kickedId = cmd.targetParticipantId
          broadcastEvents = ['lobby.updated']
          await saveReceipt({
            ok: true,
            commandId: cmd.commandId,
            roomVersion: newVersion,
            serverTime: nowMs,
          })
          return
        }

        if (cmd.action === 'start') {
          if (room.phase !== 'lobby') {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'WRONG_PHASE',
              message: 'Phòng đã bắt đầu.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }

          const countRes = await tx.query<{ cnt: string | number }>(
            'SELECT COUNT(*) AS cnt FROM participants WHERE room_id = $1 AND kicked = FALSE',
            [room.id],
          )
          const joinedCount = Number(countRes.rows[0]?.cnt ?? 0)
          if (joinedCount < 1) {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'WRONG_PHASE',
              message: 'Cần ít nhất 1 sinh viên trong sảnh để bắt đầu.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }

          // Lock competing roster once
          await tx.query(
            'UPDATE participants SET is_competing = TRUE WHERE room_id = $1 AND kicked = FALSE',
            [room.id],
          )
          const endsAt = nowMs + this.countdownDurationMs
          const newVersion = curVersion + 1
          await tx.query(
            `UPDATE rooms
             SET phase = 'countdown',
                 lobby_locked = TRUE,
                 started_at = $1,
                 countdown_ends_at = $2,
                 current_stage_index = 0,
                 stage_mode = NULL,
                 room_version = $3
             WHERE id = $4`,
            [nowMs, endsAt, newVersion, room.id],
          )
          nextTimerMs = endsAt
          broadcastEvents = ['phase.changed', 'lobby.updated']
          await saveReceipt({
            ok: true,
            commandId: cmd.commandId,
            roomVersion: newVersion,
            serverTime: nowMs,
          })
          return
        }

        if (cmd.action === 'next') {
          const roundsRes = await tx.query<RoundRow>(
            'SELECT * FROM rounds WHERE room_id = $1 ORDER BY round_no ASC',
            [room.id],
          )
          const allRounds = roundsRes.rows

          const openRound = async (round: RoundRow) => {
            const opensAt = nowMs
            const deadline = nowMs + Number(round.duration_ms)
            const newPhase = round.kind === 'question' ? 'question' : 'minigame'
            const newVersion = curVersion + 1

            if (round.kind === 'flight') {
              const content = await this.getRoomContent(room, tx)
              if (!content.minigames.flight) {
                throw new EngineError('INTERNAL_ERROR', 'Thiếu cấu hình minigame Chuyến bay Hòa bình.', 500)
              }
              const compRes = await tx.query<{ id: string; display_name: string }>(
                'SELECT id, display_name FROM participants WHERE room_id = $1 AND is_competing = TRUE AND kicked = FALSE ORDER BY join_order ASC',
                [room.id],
              )
              const withPresence = compRes.rows.map((p) => ({
                passengerId: p.id,
                displayName: p.display_name,
                online: this.presence.isParticipantOnline(room.id, p.id, nowMs),
              }))
              const onlineOnly = withPresence.filter((p) => p.online)
              const offlineOnly = withPresence.filter((p) => !p.online)
              // Passenger manifest follows live online players; if <5 online, top up with offline competing players then NPCs
              const manifestSource =
                onlineOnly.length >= 5
                  ? onlineOnly
                  : onlineOnly.length > 0
                    ? [...onlineOnly, ...offlineOnly]
                    : withPresence
              const flightSchedule = buildFlightRoundSchedule(
                round.id,
                manifestSource,
                content.minigames.flight,
              )
              await tx.query(
                "UPDATE rounds SET status = 'open', opens_at = $1, deadline = $2, schedule_json = $3::jsonb WHERE id = $4",
                [opensAt, deadline, JSON.stringify(flightSchedule), round.id],
              )
            } else {
              await tx.query(
                "UPDATE rounds SET status = 'open', opens_at = $1, deadline = $2 WHERE id = $3",
                [opensAt, deadline, round.id],
              )
            }
            await tx.query(
              `UPDATE rooms
               SET phase = $1,
                   current_stage_index = $2,
                   stage_mode = NULL,
                   active_round_id = $3,
                   countdown_ends_at = NULL,
                   room_version = $4
               WHERE id = $5`,
              [newPhase, Number(round.stage_index), round.id, newVersion, room.id],
            )
            nextTimerMs = deadline
            broadcastEvents = ['phase.changed']
            await saveReceipt({
              ok: true,
              commandId: cmd.commandId,
              roomVersion: newVersion,
              serverTime: nowMs,
            })
          }

          if (room.phase === 'countdown') {
            const newVersion = curVersion + 1
            await tx.query(
              `UPDATE rooms
               SET phase = 'stage',
                   current_stage_index = 0,
                   stage_mode = 'intro',
                   countdown_ends_at = NULL,
                   room_version = $1
               WHERE id = $2`,
              [newVersion, room.id],
            )
            clearTimer = true
            broadcastEvents = ['phase.changed']
            await saveReceipt({
              ok: true,
              commandId: cmd.commandId,
              roomVersion: newVersion,
              serverTime: nowMs,
            })
            return
          }

          if (room.phase === 'stage') {
            const stIdx = Number(room.current_stage_index)
            if (room.stage_mode === 'intro') {
              const firstStageQ = allRounds.find(
                (r) =>
                  r.kind === 'question' &&
                  Number(r.stage_index) === stIdx &&
                  r.status === 'pending',
              )
              if (!firstStageQ) {
                throw new EngineError('WRONG_PHASE', 'Không còn câu hỏi chờ ở chặng này.', 409)
              }
              await openRound(firstStageQ)
              return
            }

            if (room.stage_mode === 'milestone') {
              // Check if a minigame follows this stage (stage 0 -> pairs, stage 1 -> flight, stage 2 -> council, stage 4 -> bamboo)
              const pendingMinigame = allRounds.find(
                (r) =>
                  r.kind !== 'question' &&
                  Number(r.stage_index) === stIdx &&
                  r.status === 'pending',
              )
              if (pendingMinigame) {
                // Show synchronized How-To-Play briefing page BEFORE starting the timed minigame round
                const newVersion = curVersion + 1
                await tx.query(
                  `UPDATE rooms
                   SET phase = 'stage',
                       stage_mode = 'minigame_intro',
                       room_version = $1
                   WHERE id = $2`,
                  [newVersion, room.id],
                )
                broadcastEvents = ['phase.changed']
                await saveReceipt({
                  ok: true,
                  commandId: cmd.commandId,
                  roomVersion: newVersion,
                  serverTime: nowMs,
                })
                return
              }

              // Otherwise advance to next stage intro
              const nextStage = stIdx + 1
              if (nextStage < 5) {
                const newVersion = curVersion + 1
                await tx.query(
                  `UPDATE rooms
                   SET phase = 'stage',
                       current_stage_index = $1,
                       stage_mode = 'intro',
                       room_version = $2
                   WHERE id = $3`,
                  [nextStage, newVersion, room.id],
                )
                broadcastEvents = ['phase.changed']
                await saveReceipt({
                  ok: true,
                  commandId: cmd.commandId,
                  roomVersion: newVersion,
                  serverTime: nowMs,
                })
                return
              }
            }

            if (room.stage_mode === 'minigame_intro') {
              const pendingMinigame = allRounds.find(
                (r) =>
                  r.kind !== 'question' &&
                  Number(r.stage_index) === stIdx &&
                  r.status === 'pending',
              )
              if (!pendingMinigame) {
                throw new EngineError('WRONG_PHASE', 'Không tìm thấy minigame chờ mở ở chặng này.', 409)
              }
              await openRound(pendingMinigame)
              return
            }
          }

          if (room.phase === 'reveal') {
            const lastRd = allRounds.find((r) => r.id === room.last_revealed_round_id)
            if (!lastRd) {
              throw new EngineError('WRONG_PHASE', 'Không xác định được vòng vừa công bố.', 409)
            }
            const stIdx = Number(lastRd.stage_index)

            if (lastRd.kind === 'question') {
              const nextQInSameStage = allRounds.find(
                (r) =>
                  r.kind === 'question' &&
                  Number(r.stage_index) === stIdx &&
                  r.status === 'pending',
              )
              if (nextQInSameStage) {
                await openRound(nextQInSameStage)
                return
              }
              // Finished all 3 questions of this stage -> open Stage Milestone (Badge + Top 5 + Climber)
              const newVersion = curVersion + 1
              await tx.query(
                `UPDATE rooms
                 SET phase = 'stage',
                     current_stage_index = $1,
                     stage_mode = 'milestone',
                     room_version = $2
                 WHERE id = $3`,
                [stIdx, newVersion, room.id],
              )
              broadcastEvents = ['phase.changed', 'ranks.updated']
              await saveReceipt({
                ok: true,
                commandId: cmd.commandId,
                roomVersion: newVersion,
                serverTime: nowMs,
              })
              return
            }

            // Revealed a minigame: if bamboo (after stage 4), finish entire game & open Podium!
            if (lastRd.kind === 'bamboo' || stIdx >= 4) {
              const newVersion = curVersion + 1
              await tx.query(
                `UPDATE rooms
                 SET phase = 'finished',
                     is_active = FALSE,
                     active_round_id = NULL,
                     ended_at = $1,
                     finish_reason = 'completed',
                     room_version = $2
                 WHERE id = $3`,
                [nowMs, newVersion, room.id],
              )
              clearTimer = true
              broadcastEvents = ['game.finished', 'phase.changed']
              await saveReceipt({
                ok: true,
                commandId: cmd.commandId,
                roomVersion: newVersion,
                serverTime: nowMs,
              })
              return
            }

            // After pairs (stage 0) or council (stage 2) -> advance to next stage intro
            const newVersion = curVersion + 1
            await tx.query(
              `UPDATE rooms
               SET phase = 'stage',
                   current_stage_index = $1,
                   stage_mode = 'intro',
                   room_version = $2
               WHERE id = $3`,
              [stIdx + 1, newVersion, room.id],
            )
            broadcastEvents = ['phase.changed']
            await saveReceipt({
              ok: true,
              commandId: cmd.commandId,
              roomVersion: newVersion,
              serverTime: nowMs,
            })
            return
          }

          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'WRONG_PHASE',
            message: 'Chưa thể chuyển sang bước kế tiếp khi vòng hiện tại đang mở.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        throw new EngineError('INVALID_PAYLOAD', 'Lệnh điều khiển không hợp lệ.', 400)
      })
    })

    if (clearTimer) {
      this.clearRoomDeadlineTimer(cmd.roomId)
    } else if (nextTimerMs !== null) {
      this.scheduleRoomDeadlineTimer(cmd.roomId, nextTimerMs)
    }

    if (broadcastEvents.length > 0) {
      const bundle = await this.emitBroadcast(
        cmd.roomId,
        broadcastEvents,
        originOverride ?? this.defaultPublicOrigin,
        kickedId,
      )
      return { ack: ackOut, snapshot: bundle.host }
    }

    const snapshot = await this.getHostSnapshot(
      hostId,
      cmd.roomId,
      originOverride ?? this.defaultPublicOrigin,
    )
    return { ack: ackOut, snapshot }
  }

  // =========================================================================
  // Round Closing & Transaction Commit (D1, D3, E1, E2, E3)
  // =========================================================================

  /**
   * Must be called inside `this.withRoomLock(roomId)`.
   * Commits an open round atomically: scores all competing participants, awards stage badges,
   * updates ranks (1, 2, 2, 4), records rank_snapshots, and moves room to `reveal`.
   */
  private async closeOpenRoundLocked(
    roomId: string,
    roundId: string,
    nowMs: number,
    transaction?: Queryable,
  ): Promise<boolean> {
    let committed = false
    const commit = async (tx: Queryable) => {
      const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [roomId])
      const room = rRes.rows[0]
      if (!room || !room.is_active || room.phase === 'finished') return
      if (room.active_round_id !== roundId) return

      const rdRes = await tx.query<RoundRow>('SELECT * FROM rounds WHERE id = $1 FOR UPDATE', [
        roundId,
      ])
      const round = rdRes.rows[0]
      if (!round || round.status !== 'open') return

      const content = await this.getRoomContent(room, tx)
      const pRes = await tx.query<ParticipantRow>(
        'SELECT * FROM participants WHERE room_id = $1 AND is_competing = TRUE AND kicked = FALSE ORDER BY join_order ASC FOR UPDATE',
        [roomId],
      )
      const competing = pRes.rows

      const summary: Record<string, unknown> = {}
      const roundResultRows: Array<
        [string, string, string, string, number, number, number, number, number, number, number]
      > = []

      if (round.kind === 'question' && round.question_id) {
        const q = content.questionsById.get(round.question_id)!
        const attRes = await tx.query<{
          participant_id: string
          attempt_no: number
          option_index: number
          is_correct: boolean
          received_at: string | number
        }>(
          'SELECT participant_id, attempt_no, option_index, is_correct, received_at FROM attempts WHERE round_id = $1 ORDER BY attempt_no ASC',
          [roundId],
        )

        const byPlayer = new Map<
          string,
          Array<{
            attempt_no: number
            option_index: number
            is_correct: boolean
            received_at: number
          }>
        >()
        for (const a of attRes.rows) {
          const list = byPlayer.get(a.participant_id) ?? []
          list.push({
            attempt_no: Number(a.attempt_no),
            option_index: Number(a.option_index),
            is_correct: Boolean(a.is_correct),
            received_at: toNum(a.received_at),
          })
          byPlayer.set(a.participant_id, list)
        }

        const firstChoiceCounts: [number, number, number, number] = [0, 0, 0, 0]
        let unansweredCount = 0
        let retryCorrectCount = 0
        let correctCount = 0
        let timeoutCount = 0

        const deadlineMs = toNum(round.deadline)
        const durationMs = Number(round.duration_ms)
        const isLastQuestionOfStage = q.questionIndex === 2

        for (const p of competing) {
          const atts = byPlayer.get(p.id) ?? []
          if (atts.length === 0) {
            unansweredCount += 1
          } else {
            const firstIdx = atts[0]!.option_index
            if (firstIdx >= 0 && firstIdx <= 3) {
              firstChoiceCounts[firstIdx] = (firstChoiceCounts[firstIdx] ?? 0) + 1
            }
          }

          const winningAtt = atts.find((a) => a.is_correct)
          const wrongCount = atts.filter((a) => !a.is_correct).length
          const curTotal = Number(p.total_score)
          const curQuiz = Number(p.quiz_score)
          const curCombo = Number(p.combo)
          const curMaxCombo = Number(p.max_combo)

          let outcome = 'timeout'
          let basePts = 0
          let bonusPts = 0
          let penaltyPts = 0
          let awardedPts = 0
          let nextCombo = 0
          let nextTotal = curTotal

          if (winningAtt) {
            correctCount += 1
            if (wrongCount === 0) {
              const remMs = Math.max(0, deadlineMs - winningAtt.received_at)
              const sc = scoreQuizFirstTry(remMs, durationMs, curCombo, curTotal)
              outcome = 'correct_first'
              basePts = sc.basePoints
              bonusPts = sc.bonusPoints
              awardedPts = sc.awardedPoints
              nextCombo = sc.newCombo
              nextTotal = sc.newTotalScore
            } else {
              retryCorrectCount += 1
              const sc = scoreQuizRetry(curTotal)
              outcome = 'correct_retry'
              basePts = sc.basePoints
              bonusPts = 0
              awardedPts = sc.awardedPoints
              nextCombo = sc.newCombo
              nextTotal = sc.newTotalScore
            }
          } else {
            if (atts.length === 0) timeoutCount += 1
            const sc =
              atts.length > 0
                ? scoreQuizWrongAttempt(curTotal, curQuiz)
                : scoreQuizTimeout(curTotal, curQuiz)
            outcome = atts.length > 0 ? 'incorrect' : 'timeout'
            penaltyPts = sc.penaltyPoints
            awardedPts = sc.awardedPoints
            nextCombo = 0
            nextTotal = sc.newTotalScore
          }

          const nextQuiz = curQuiz + awardedPts
          const nextMaxCombo = Math.max(curMaxCombo, nextCombo)

          let badges: number[] = []
          try {
            badges = Array.isArray(p.earned_badges_json)
              ? (p.earned_badges_json as number[]).map(Number)
              : (JSON.parse(String(p.earned_badges_json ?? '[]')) as number[]).map(Number)
          } catch {
            badges = []
          }
          if (isLastQuestionOfStage && !badges.includes(q.stageIndex)) {
            badges.push(q.stageIndex)
          }

          roundResultRows.push([
            roundId,
            p.id,
            roomId,
            outcome,
            basePts,
            bonusPts,
            penaltyPts,
            awardedPts,
            0,
            nextCombo,
            nowMs,
          ])

          p.total_score = nextTotal
          p.quiz_score = nextQuiz
          p.combo = nextCombo
          p.max_combo = nextMaxCombo
          p.earned_badges_json = badges
        }

        summary.firstChoiceCounts = firstChoiceCounts
        summary.unansweredCount = unansweredCount
        summary.retryCorrectCount = retryCorrectCount
        summary.correctCount = correctCount
        summary.timeoutCount = timeoutCount
        summary.completedCount = competing.length - unansweredCount
      } else if (round.kind === 'pairs') {
        const m = content.minigames.pairs
        const subRes = await tx.query<{
          participant_id: string
          submitted: boolean
          payload_json: Record<string, unknown> | string
        }>('SELECT participant_id, submitted, payload_json FROM minigame_submissions WHERE round_id = $1', [
          roundId,
        ])
        const subMap = new Map<string, { submitted: boolean; pairs: Record<string, string> }>()
        for (const s of subRes.rows) {
          const pl =
            typeof s.payload_json === 'string'
              ? (JSON.parse(s.payload_json) as Record<string, unknown>)
              : (s.payload_json ?? {})
          subMap.set(s.participant_id, {
            submitted: Boolean(s.submitted),
            pairs: (pl.pairs as Record<string, string>) ?? {},
          })
        }

        const pairCorrectCounts: Record<string, number> = {}
        for (const cp of m.correctPairs) pairCorrectCounts[cp.leftId] = 0
        let perfectCount = 0
        let completedCount = 0

        for (const p of competing) {
          const entry = subMap.get(p.id)
          if (entry?.submitted) completedCount += 1
          const sc = scorePairsSubmission(entry?.pairs, m.correctPairs)
          for (const [leftId, ok] of Object.entries(sc.perLeftCorrect)) {
            if (ok) pairCorrectCounts[leftId] = (pairCorrectCounts[leftId] ?? 0) + 1
          }
          if (sc.correctCount === 4) perfectCount += 1

          const nextPairs = Number(p.pairs_score) + sc.awardedPoints
          const nextTotal = Number(p.total_score) + sc.awardedPoints

          roundResultRows.push([
            roundId,
            p.id,
            roomId,
            'minigame',
            sc.awardedPoints,
            0,
            0,
            sc.awardedPoints,
            0,
            Number(p.combo),
            nowMs,
          ])

          p.total_score = nextTotal
          p.pairs_score = nextPairs
        }

        summary.pairCorrectCounts = pairCorrectCounts
        summary.perfectCount = perfectCount
        summary.completedCount = completedCount
        summary.timeoutCount = competing.length - completedCount
      } else if (round.kind === 'flight') {
        const rawSched = round.schedule_json
        const sched = (
          typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? null)
        ) as FlightRoundSchedule | null
        if (!sched) {
          throw new EngineError('INTERNAL_ERROR', 'Thiếu lịch trình chuyến bay.', 500)
        }
        const subRes = await tx.query<{
          participant_id: string
          submitted: boolean
          payload_json: Record<string, unknown> | string
        }>('SELECT participant_id, submitted, payload_json FROM minigame_submissions WHERE round_id = $1', [
          roundId,
        ])
        const subMap = new Map<
          string,
          {
            submitted: boolean
            clue1Unlocked: boolean
            clue2Unlocked: boolean
            suspectIds: string[]
          }
        >()
        for (const s of subRes.rows) {
          const pl =
            typeof s.payload_json === 'string'
              ? (JSON.parse(s.payload_json) as Record<string, unknown>)
              : (s.payload_json ?? {})
          subMap.set(s.participant_id, {
            submitted: Boolean(s.submitted),
            clue1Unlocked: Boolean(pl.clue1Unlocked),
            clue2Unlocked: Boolean(pl.clue2Unlocked),
            suspectIds: Array.isArray(pl.suspectIds) ? (pl.suspectIds as unknown[]).map(String) : [],
          })
        }

        const suspectVoteCounts: Record<string, number> = {}
        for (const pass of sched.passengers) {
          suspectVoteCounts[pass.passengerId] = 0
        }
        let caughtCount = 0
        let turbulenceCount = 0
        let completedCount = 0

        for (const p of competing) {
          const entry = subMap.get(p.id)
          if (entry?.submitted) completedCount += 1
          if (entry) {
            for (const sid of Array.from(new Set(entry.suspectIds))) {
              if (sid in suspectVoteCounts) {
                suspectVoteCounts[sid] = (suspectVoteCounts[sid] ?? 0) + 1
              }
            }
          }

          const curTotal = Number(p.total_score)
          const sc = scoreFlightSubmission({
            roomId,
            roundId,
            participantId: p.id,
            submittedSuspectIds: entry?.suspectIds,
            spyIds: sched.spyIds,
            cluesCompleted: Boolean(entry?.clue1Unlocked && entry?.clue2Unlocked),
            clue1Unlocked: Boolean(entry?.clue1Unlocked),
            clue2Unlocked: Boolean(entry?.clue2Unlocked),
            currentTotalScore: curTotal,
          })

          if (sc.outcomeKind === 'flight_clear') {
            caughtCount += 1
          } else if (sc.outcomeKind === 'flight_turbulence') {
            turbulenceCount += 1
          }

          const outcome =
            sc.outcomeKind === 'flight_clear'
              ? 'flight_clear'
              : sc.outcomeKind === 'flight_partial'
                ? 'flight_partial'
                : entry?.submitted
                  ? 'flight_wrong'
                  : 'flight_timeout'

          roundResultRows.push([
            roundId,
            p.id,
            roomId,
            outcome,
            sc.awardedPoints > 0 ? sc.awardedPoints : 0,
            0,
            sc.penaltyPoints,
            sc.awardedPoints,
            0,
            Number(p.combo),
            nowMs,
          ])

          p.total_score = sc.newTotalScore
          p.flight_score = Number(p.flight_score ?? 0) + sc.awardedPoints
        }

        summary.caughtCount = caughtCount
        summary.turbulenceCount = turbulenceCount
        summary.suspectVoteCounts = suspectVoteCounts
        summary.completedCount = completedCount
        summary.timeoutCount = competing.length - completedCount
      } else if (round.kind === 'council') {
        const m = content.minigames.council
        const subRes = await tx.query<{
          participant_id: string
          submitted: boolean
          payload_json: Record<string, unknown> | string
        }>('SELECT participant_id, submitted, payload_json FROM minigame_submissions WHERE round_id = $1', [
          roundId,
        ])
        const subMap = new Map<
          string,
          { submitted: boolean; actionId: string | null; reasonId: string | null }
        >()
        for (const s of subRes.rows) {
          const pl =
            typeof s.payload_json === 'string'
              ? (JSON.parse(s.payload_json) as Record<string, unknown>)
              : (s.payload_json ?? {})
          subMap.set(s.participant_id, {
            submitted: Boolean(s.submitted),
            actionId: (pl.actionId as string) ?? null,
            reasonId: (pl.reasonId as string) ?? null,
          })
        }

        const actionCounts: Record<string, number> = {}
        const reasonCounts: Record<string, number> = {}
        for (const a of m.actions) actionCounts[a.id] = 0
        for (const r of m.reasons) reasonCounts[r.id] = 0
        let fullScoreCount = 0
        let actionOnlyCount = 0
        let completedCount = 0

        for (const p of competing) {
          const entry = subMap.get(p.id)
          if (entry?.submitted) completedCount += 1
          if (entry?.actionId && entry.actionId in actionCounts) {
            actionCounts[entry.actionId] = (actionCounts[entry.actionId] ?? 0) + 1
          }
          if (entry?.reasonId && entry.reasonId in reasonCounts) {
            reasonCounts[entry.reasonId] = (reasonCounts[entry.reasonId] ?? 0) + 1
          }

          const sc = scoreCouncilSubmission(
            entry?.actionId,
            entry?.reasonId,
            m.correctActionId,
            m.correctReasonId,
          )
          if (sc.awardedPoints === 100) fullScoreCount += 1
          else if (sc.awardedPoints === 60) actionOnlyCount += 1

          const nextCouncil = Number(p.council_score) + sc.awardedPoints
          const nextTotal = Number(p.total_score) + sc.awardedPoints

          roundResultRows.push([
            roundId,
            p.id,
            roomId,
            'minigame',
            sc.awardedPoints,
            0,
            0,
            sc.awardedPoints,
            0,
            Number(p.combo),
            nowMs,
          ])

          p.total_score = nextTotal
          p.council_score = nextCouncil
        }

        summary.actionCounts = actionCounts
        summary.reasonCounts = reasonCounts
        summary.fullScoreCount = fullScoreCount
        summary.actionOnlyCount = actionOnlyCount
        summary.completedCount = completedCount
        summary.timeoutCount = competing.length - completedCount
      } else if (round.kind === 'bamboo') {
        const dropRes = await tx.query<{
          participant_id: string
          tech_points: number
        }>('SELECT participant_id, tech_points FROM bamboo_drops WHERE round_id = $1', [roundId])

        const dropsByPlayer = new Map<string, number[]>()
        let perfectDropsCount = 0
        for (const d of dropRes.rows) {
          const pts = Number(d.tech_points)
          if (pts === 100) perfectDropsCount += 1
          const arr = dropsByPlayer.get(d.participant_id) ?? []
          arr.push(pts)
          dropsByPlayer.set(d.participant_id, arr)
        }

        let completedTreesCount = 0
        let sumTechAll = 0

        for (const p of competing) {
          const ptsArr = dropsByPlayer.get(p.id) ?? []
          if (ptsArr.length >= BAMBOO_CONSTANTS.segments) {
            completedTreesCount += 1
          }
          const techSum = ptsArr.reduce((a, b) => a + b, 0)
          sumTechAll += techSum
          // Convert ONCE per PLAN §4 & §10: round(techSum / 6) -> max 100
          const converted = room.bamboo_ranked ? convertBambooTechPoints(techSum) : 0
          const nextTotal = Number(p.total_score) + converted

          roundResultRows.push([
            roundId,
            p.id,
            roomId,
            'minigame',
            converted,
            0,
            0,
            converted,
            techSum,
            Number(p.combo),
            nowMs,
          ])

          p.total_score = nextTotal
          p.bamboo_tech_score = techSum
          p.bamboo_score = converted
        }

        summary.completedTreesCount = completedTreesCount
        summary.completedCount = completedTreesCount
        summary.timeoutCount = competing.length - completedTreesCount
        summary.averageTechPoints =
          competing.length > 0 ? Math.round(sumTechAll / competing.length) : 0
        summary.perfectDropsCount = perfectDropsCount
      }

      // Bulk insert round_results in 1 statement
      if (roundResultRows.length > 0) {
        await tx.query(
          `INSERT INTO round_results (
            round_id, participant_id, room_id, outcome, base_points,
            bonus_points, penalty_points, awarded_points, tech_points, combo_after, committed_at
          )
          SELECT (r->>0)::text, (r->>1)::text, (r->>2)::text, (r->>3)::text, (r->>4)::int,
                 (r->>5)::int, (r->>6)::int, (r->>7)::int, (r->>8)::int, (r->>9)::int, (r->>10)::bigint
          FROM jsonb_array_elements($1::jsonb) AS rows(r)`,
          [JSON.stringify(roundResultRows)],
        )
      }

      // Recompute competition leaderboard (1, 2, 2, 4) & bulk update participants + rank_snapshots!
      const pById = new Map(competing.map((p) => [p.id, p]))
      const ranked = computeCompetitionLeaderboard(
        competing.map((p) => ({
          participantId: p.id,
          displayName: p.display_name,
          joinOrder: Number(p.join_order),
          totalScore: Number(p.total_score),
          quizScore: Number(p.quiz_score),
          pairsScore: Number(p.pairs_score),
          flightScore: Number(p.flight_score ?? 0),
          councilScore: Number(p.council_score),
          bambooScore: Number(p.bamboo_score),
          bambooTechScore: Number(p.bamboo_tech_score),
          prevRank: p.current_rank !== null ? Number(p.current_rank) : null,
          maxCombo: Number(p.max_combo),
          prevMaxClimb: Number(p.max_climb),
          earnedBadges: Array.isArray(p.earned_badges_json)
            ? (p.earned_badges_json as number[])
            : [],
        })),
      )

      if (ranked.length > 0) {
        const updates = ranked.map((entry) => {
          const p = pById.get(entry.participantId)!
          return {
            id: p.id,
            total_score: Number(p.total_score),
            quiz_score: Number(p.quiz_score),
            pairs_score: Number(p.pairs_score),
            flight_score: Number(p.flight_score ?? 0),
            council_score: Number(p.council_score),
            bamboo_tech_score: Number(p.bamboo_tech_score),
            bamboo_score: Number(p.bamboo_score),
            combo: Number(p.combo),
            max_combo: Number(p.max_combo),
            earned_badges_json: Array.isArray(p.earned_badges_json) ? p.earned_badges_json : [],
            prev_rank: entry.prevRank,
            current_rank: entry.rank,
            max_climb: entry.maxClimb,
          }
        })

        await tx.query(
          `UPDATE participants AS p
           SET total_score = v.total_score,
               quiz_score = v.quiz_score,
               pairs_score = v.pairs_score,
               flight_score = v.flight_score,
               council_score = v.council_score,
               bamboo_tech_score = v.bamboo_tech_score,
               bamboo_score = v.bamboo_score,
               combo = v.combo,
               max_combo = v.max_combo,
               earned_badges_json = v.earned_badges_json,
               prev_rank = v.prev_rank,
               current_rank = v.current_rank,
               max_climb = v.max_climb
           FROM jsonb_to_recordset($1::jsonb) AS v(
             id text, total_score int, quiz_score int, pairs_score int, flight_score int,
             council_score int, bamboo_tech_score int, bamboo_score int, combo int, max_combo int,
             earned_badges_json jsonb, prev_rank int, current_rank int, max_climb int
           )
           WHERE p.id = v.id`,
          [JSON.stringify(updates)],
        )

        await tx.query(
          `INSERT INTO rank_snapshots (
            round_id, participant_id, room_id, total_score, rank, prev_rank, rank_delta, created_at
          ) SELECT $2, r."participantId", $3, r."totalScore", r.rank, r."prevRank", r."rankDelta", $4
            FROM jsonb_to_recordset($1::jsonb) AS r(
              "participantId" text, "totalScore" int, rank int, "prevRank" int, "rankDelta" int
            )`,
          [JSON.stringify(ranked), roundId, roomId, nowMs],
        )
      }

      await tx.query(
        "UPDATE rounds SET status = 'committed', committed_at = $1, summary_json = $2::jsonb WHERE id = $3",
        [nowMs, JSON.stringify(summary), roundId],
      )

      await tx.query(
        `UPDATE rooms
         SET phase = 'reveal',
             active_round_id = NULL,
             last_revealed_round_id = $1,
             last_committed_round_id = $1,
             room_version = room_version + 1
         WHERE id = $2`,
        [roundId, roomId],
      )

      committed = true
    }

    if (transaction) {
      await commit(transaction)
    } else {
      await this.db.transaction(commit)
      if (committed) this.clearRoomDeadlineTimer(roomId)
    }
    return committed
  }

  // =========================================================================
  // Player Commands (Quiz Answer, Pairs/Council Draft, Bamboo Drop)
  // =========================================================================

  async submitQuizAnswer(
    participantId: string,
    cmd: PlayerAnswerCommand,
  ): Promise<CommandAck> {
    if (!cmd.roomId || !cmd.roundId || !cmd.commandId) {
      throw new EngineError('INVALID_PAYLOAD', 'Thiếu thông tin câu trả lời.', 400)
    }
    const optIdx = Number(cmd.optionIndex)
    if (!Number.isInteger(optIdx) || optIdx < 0 || optIdx > 3) {
      throw new EngineError('INVALID_PAYLOAD', 'Phương án phải từ 0 đến 3.', 400)
    }

    const receivedAt = this.now()

    return new Promise((resolveItem, rejectItem) => {
      let batch = this.pendingAnswerBatches.get(cmd.roomId)
      if (!batch) {
        batch = []
        this.pendingAnswerBatches.set(cmd.roomId, batch)
      }
      batch.push({
        participantId,
        cmd,
        optIdx,
        receivedAt,
        resolve: resolveItem,
        reject: rejectItem,
      })

      if (!this.scheduledAnswerFlush.has(cmd.roomId)) {
        this.scheduledAnswerFlush.add(cmd.roomId)
        queueMicrotask(() => {
          void this.flushQuizAnswerBatch(cmd.roomId)
        })
      }
    })
  }

  private async flushQuizAnswerBatch(roomId: string): Promise<void> {
    let batchItems: NonNullable<ReturnType<typeof this.pendingAnswerBatches.get>> = []
    const results = new Map<number, CommandAck>()
    let closeTargetRoundId: string | null = null
    let scheduleProgress = false
    let closedSuccessfully = false

    try {
      await this.withRoomLock(roomId, async () => {
        // Let the current burst of socket callbacks arrive before sending one database batch.
        // Reserve the room lock first so a deadline timer cannot overtake received answers.
        await new Promise<void>((resolve) => setTimeout(resolve, 8))
        this.scheduledAnswerFlush.delete(roomId)
        const pulled = this.pendingAnswerBatches.get(roomId)
        if (!pulled || pulled.length === 0) return
        this.pendingAnswerBatches.delete(roomId)
        batchItems = pulled
        const items = batchItems

        await this.db.transaction(async (tx) => {
          const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
            roomId,
          ])
          const room = rRes.rows[0]
          if (!room) {
            throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
          }
          const curVersion = Number(room.room_version)

          // 1. Check command_receipts for all items in this batch in 1 query
          const cmdIds = items.map((it) => it.cmd.commandId)
          const receiptRes = await tx.query<{
            actor_scope: string
            command_id: string
            response_json: unknown
          }>(
            'SELECT actor_scope, command_id, response_json FROM command_receipts WHERE room_id = $1 AND command_id = ANY($2::text[])',
            [roomId, cmdIds],
          )
          const receiptMap = new Map<string, CommandAck>()
          for (const row of receiptRes.rows) {
            const parsed = (
              typeof row.response_json === 'string'
                ? JSON.parse(row.response_json)
                : row.response_json
            ) as CommandAck
            const { data: _legacyData, ...receipt } = parsed
            receiptMap.set(`${row.actor_scope}::${row.command_id}`, receipt)
          }

          // 2. Load participants & active round once
          const pRes = await tx.query<ParticipantRow>(
            'SELECT * FROM participants WHERE room_id = $1',
            [roomId],
          )
          const playerById = new Map(pRes.rows.map((p) => [p.id, p]))
          const competingCount = pRes.rows.filter((p) => p.is_competing && !p.kicked).length

          let activeRound: RoundRow | null = null
          let correctIdx = -1
          const submittedPlayerIds = new Set<string>()

          if (room.phase === 'question' && room.active_round_id) {
            const rdRes = await tx.query<RoundRow>(
              'SELECT * FROM rounds WHERE id = $1 FOR UPDATE',
              [room.active_round_id],
            )
            activeRound = rdRes.rows[0] ?? null
            if (activeRound && activeRound.status === 'open' && activeRound.question_id) {
              const content = await this.getRoomContent(room, tx)
              correctIdx = content.questionsById.get(activeRound.question_id)?.correctIndex ?? -1

              const attRes = await tx.query<{ participant_id: string }>(
                'SELECT DISTINCT participant_id FROM attempts WHERE round_id = $1',
                [activeRound.id],
              )
              for (const { participant_id } of attRes.rows) {
                const player = playerById.get(participant_id)
                if (player?.is_competing && !player.kicked) submittedPlayerIds.add(participant_id)
              }
            }
          }

          const newAttemptRows: Array<
            [string, string, string, string, number, number, boolean, number, string]
          > = []
          const newReceiptRows: Array<[string, string, string, CommandAck, number]> = []

          for (let idx = 0; idx < items.length; idx++) {
            const item = items[idx]!
            const scope = `player:${item.participantId}`
            const receiptKey = `${scope}::${item.cmd.commandId}`

            const cachedAck = receiptMap.get(receiptKey)
            if (cachedAck) {
              results.set(idx, cachedAck)
              continue
            }

            const player = playerById.get(item.participantId)
            if (!player || player.kicked || !player.is_competing) {
              results.set(idx, {
                ok: false,
                commandId: item.cmd.commandId,
                code: 'FORBIDDEN',
                message: 'Bạn không nằm trong danh sách dự thi của phòng này.',
                roomVersion: curVersion,
                serverTime: item.receivedAt,
              })
              continue
            }

            if (
              room.phase !== 'question' ||
              !activeRound ||
              activeRound.id !== item.cmd.roundId ||
              activeRound.status !== 'open' ||
              !activeRound.question_id
            ) {
              results.set(idx, {
                ok: false,
                commandId: item.cmd.commandId,
                code: 'ROUND_NOT_OPEN',
                message: 'Câu hỏi này hiện không mở.',
                roomVersion: curVersion,
                serverTime: item.receivedAt,
              })
              continue
            }

            const deadlineMs = toNum(activeRound.deadline)
            if (item.receivedAt >= deadlineMs) {
              closeTargetRoundId = activeRound.id
              results.set(idx, {
                ok: false,
                commandId: item.cmd.commandId,
                code: 'ROUND_EXPIRED',
                message: 'Đã hết thời gian trả lời câu hỏi.',
                roomVersion: curVersion,
                serverTime: item.receivedAt,
              })
              continue
            }

            if (submittedPlayerIds.has(item.participantId)) {
              results.set(idx, {
                ok: false,
                commandId: item.cmd.commandId,
                code: 'ALREADY_ANSWERED',
                message: 'Bạn đã nộp đáp án cho câu hỏi này.',
                roomVersion: curVersion,
                serverTime: item.receivedAt,
              })
              continue
            }

            submittedPlayerIds.add(item.participantId)

            newAttemptRows.push([
              `att-${randomUUID()}`,
              room.id,
              activeRound.id,
              item.participantId,
              1,
              item.optIdx,
              item.optIdx === correctIdx,
              item.receivedAt,
              item.cmd.commandId,
            ])

            const ack: CommandAck = {
              ok: true,
              commandId: item.cmd.commandId,
              roomVersion: curVersion,
              serverTime: item.receivedAt,
            }
            results.set(idx, ack)
            receiptMap.set(receiptKey, ack)
            newReceiptRows.push([
              scope,
              item.cmd.commandId,
              room.id,
              ack,
              item.receivedAt,
            ])
            scheduleProgress = true
          }

          if (newAttemptRows.length > 0) {
            await tx.query(
              `INSERT INTO attempts (
                id, room_id, round_id, participant_id, attempt_no, option_index, is_correct, received_at, command_id
              ) SELECT r->>0, r->>1, r->>2, r->>3, (r->>4)::int, (r->>5)::int,
                       (r->>6)::boolean, (r->>7)::bigint, r->>8
                FROM jsonb_array_elements($1::jsonb) AS rows(r)`,
              [JSON.stringify(newAttemptRows)],
            )
          }

          if (newReceiptRows.length > 0) {
            await tx.query(
              `INSERT INTO command_receipts (actor_scope, command_id, room_id, response_json, created_at)
               SELECT r->>0, r->>1, r->>2, r->3, (r->>4)::bigint
               FROM jsonb_array_elements($1::jsonb) AS rows(r)
               ON CONFLICT (actor_scope, command_id) DO NOTHING`,
              [JSON.stringify(newReceiptRows)],
            )
          }

          if (activeRound && competingCount > 0 && submittedPlayerIds.size === competingCount) {
            closeTargetRoundId = activeRound.id
          }
          if (closeTargetRoundId) {
            closedSuccessfully = await this.closeOpenRoundLocked(roomId, closeTargetRoundId, this.now(), tx)
          }
        })
        if (closedSuccessfully) this.clearRoomDeadlineTimer(roomId)
      })

      if (batchItems.length === 0) return

      // Resolve all individual student acks immediately right after DB commit!
      batchItems.forEach((item, idx) => {
        const ack = results.get(idx)
        if (ack) item.resolve(ack)
        else
          item.resolve({
            ok: false,
            commandId: item.cmd.commandId,
            code: 'INTERNAL_ERROR',
            message: 'Không xử lý được câu trả lời.',
            roomVersion: 0,
            serverTime: this.now(),
          })
      })

      if (closedSuccessfully) {
        void this.emitBroadcast(roomId, [
          'results.revealed',
          'ranks.updated',
          'phase.changed',
        ])
      } else if (scheduleProgress) {
        this.coalescer.schedule(roomId)
      }
    } catch (err) {
      for (const item of batchItems) {
        item.reject(err)
      }
    }
  }

  async submitMinigameDraft(
    participantId: string,
    cmd: PlayerMinigameDraftCommand,
  ): Promise<CommandAck<{ draftVersion: number; submitted: boolean }>> {
    if (!cmd.roomId || !cmd.roundId || !cmd.commandId) {
      throw new EngineError('INVALID_PAYLOAD', 'Thiếu thông tin minigame.', 400)
    }

    const actorScope = `player:${participantId}`
    let ackOut!: CommandAck<{ draftVersion: number; submitted: boolean }>
    let shouldCloseRound = false
    let scheduleProgress = false

    await this.withRoomLock(cmd.roomId, async () => {
      const nowMs = this.now()
      await this.db.transaction(async (tx) => {
        const receiptRes = await tx.query<{ response_json: unknown }>(
          'SELECT response_json FROM command_receipts WHERE actor_scope = $1 AND command_id = $2',
          [actorScope, cmd.commandId],
        )
        if (receiptRes.rows.length > 0) {
          const raw = receiptRes.rows[0]!.response_json
          ackOut = (typeof raw === 'string' ? JSON.parse(raw) : raw) as typeof ackOut
          return
        }

        const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
          cmd.roomId,
        ])
        const room = rRes.rows[0]
        if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
        const curVersion = Number(room.room_version)

        const pRes = await tx.query<ParticipantRow>(
          'SELECT * FROM participants WHERE id = $1 AND room_id = $2',
          [participantId, room.id],
        )
        const player = pRes.rows[0]
        if (!player || player.kicked || !player.is_competing) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'FORBIDDEN',
            message: 'Bạn không nằm trong danh sách dự thi.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (room.phase !== 'minigame' || room.active_round_id !== cmd.roundId) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng minigame hiện không mở.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const rdRes = await tx.query<RoundRow>('SELECT * FROM rounds WHERE id = $1 FOR UPDATE', [
          cmd.roundId,
        ])
        const round = rdRes.rows[0]
        if (!round || round.status !== 'open' || (round.kind !== 'pairs' && round.kind !== 'council')) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng minigame đã đóng.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (nowMs >= toNum(round.deadline)) {
          shouldCloseRound = true
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_EXPIRED',
            message: 'Đã hết thời gian làm minigame.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const existingRes = await tx.query<{
          draft_version: number
          submitted: boolean
        }>(
          'SELECT draft_version, submitted FROM minigame_submissions WHERE round_id = $1 AND participant_id = $2',
          [round.id, participantId],
        )
        const existing = existingRes.rows[0]

        if (existing?.submitted) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ALREADY_ANSWERED',
            message: 'Bạn đã nộp bài ở vòng này.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const draftVer = Number(cmd.draftVersion)
        if (!Number.isInteger(draftVer) || draftVer < 1 || (existing && draftVer <= Number(existing.draft_version))) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'STALE_DRAFT',
            message: 'Bản nháp cũ hơn bản đã lưu trên máy chủ.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const payloadJson =
          round.kind === 'pairs'
            ? { pairs: cmd.pairs ?? {} }
            : { actionId: cmd.actionId ?? null, reasonId: cmd.reasonId ?? null }

        await tx.query(
          `INSERT INTO minigame_submissions (round_id, participant_id, room_id, draft_version, submitted, payload_json, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (round_id, participant_id)
           DO UPDATE SET draft_version = EXCLUDED.draft_version,
                         submitted = EXCLUDED.submitted,
                         payload_json = EXCLUDED.payload_json,
                         updated_at = EXCLUDED.updated_at`,
          [
            round.id,
            participantId,
            room.id,
            draftVer,
            Boolean(cmd.submit),
            JSON.stringify(payloadJson),
            nowMs,
          ],
        )

        ackOut = {
          ok: true,
          commandId: cmd.commandId,
          roomVersion: curVersion,
          serverTime: nowMs,
          data: {
            draftVersion: draftVer,
            submitted: Boolean(cmd.submit),
          },
        }

        await tx.query(
          `INSERT INTO command_receipts (actor_scope, command_id, room_id, response_json, created_at)
           VALUES ($1, $2, $3, $4::jsonb, $5)`,
          [actorScope, cmd.commandId, room.id, JSON.stringify(ackOut), nowMs],
        )

        if (cmd.submit) {
          scheduleProgress = true
          const [compRes, doneRes] = await Promise.all([
            tx.query<{ cnt: string | number }>(
              'SELECT COUNT(*) AS cnt FROM participants WHERE room_id = $1 AND is_competing = TRUE AND kicked = FALSE',
              [room.id],
            ),
            tx.query<{ cnt: string | number }>(
              'SELECT COUNT(*) AS cnt FROM minigame_submissions WHERE round_id = $1 AND submitted = TRUE',
              [round.id],
            ),
          ])
          const compCnt = Number(compRes.rows[0]?.cnt ?? 0)
          const doneCnt = Number(doneRes.rows[0]?.cnt ?? 0)
          if (compCnt > 0 && doneCnt >= compCnt) {
            shouldCloseRound = true
          }
        }
      })

      if (shouldCloseRound) {
        const closed = await this.closeOpenRoundLocked(cmd.roomId, cmd.roundId, this.now())
        if (closed) {
          scheduleProgress = false
        }
      }
    })

    if (shouldCloseRound && !scheduleProgress) {
      await this.emitBroadcast(cmd.roomId, [
        'results.revealed',
        'ranks.updated',
        'phase.changed',
      ])
    } else if (scheduleProgress) {
      this.coalescer.schedule(cmd.roomId)
    }

    return ackOut
  }

  async submitFlightAction(
    participantId: string,
    cmd: PlayerFlightActionCommand,
  ): Promise<
    CommandAck<{
      step: 1 | 2 | 3
      stepSolved?: boolean
      feedback?: string
      clue1Unlocked: boolean
      unlockedClue1: string | null
      lockedWrongQuizOptions: number[]
      clue2Unlocked: boolean
      unlockedClue2: string | null
      suspectIds: string[]
      submitted: boolean
    }>
  > {
    if (!cmd.roomId || !cmd.roundId || !cmd.commandId || !cmd.action) {
      throw new EngineError('INVALID_PAYLOAD', 'Thiếu thông tin thao tác Chuyến bay Hòa bình.', 400)
    }

    const actorScope = `player:${participantId}`
    let ackOut!: CommandAck<{
      step: 1 | 2 | 3
      stepSolved?: boolean
      feedback?: string
      clue1Unlocked: boolean
      unlockedClue1: string | null
      lockedWrongQuizOptions: number[]
      clue2Unlocked: boolean
      unlockedClue2: string | null
      suspectIds: string[]
      submitted: boolean
    }>
    let shouldCloseRound = false
    let scheduleProgress = false

    await this.withRoomLock(cmd.roomId, async () => {
      const nowMs = this.now()
      await this.db.transaction(async (tx) => {
        const receiptRes = await tx.query<{ response_json: unknown }>(
          'SELECT response_json FROM command_receipts WHERE actor_scope = $1 AND command_id = $2',
          [actorScope, cmd.commandId],
        )
        if (receiptRes.rows.length > 0) {
          const raw = receiptRes.rows[0]!.response_json
          ackOut = (typeof raw === 'string' ? JSON.parse(raw) : raw) as typeof ackOut
          return
        }

        const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
          cmd.roomId,
        ])
        const room = rRes.rows[0]
        if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
        const curVersion = Number(room.room_version)

        const pRes = await tx.query<ParticipantRow>(
          'SELECT * FROM participants WHERE id = $1 AND room_id = $2',
          [participantId, room.id],
        )
        const player = pRes.rows[0]
        if (!player || player.kicked || !player.is_competing) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'FORBIDDEN',
            message: 'Bạn không nằm trong danh sách dự thi.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (room.phase !== 'minigame' || room.active_round_id !== cmd.roundId) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng Chuyến bay Hòa bình hiện không mở.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const rdRes = await tx.query<RoundRow>('SELECT * FROM rounds WHERE id = $1 FOR UPDATE', [
          cmd.roundId,
        ])
        const round = rdRes.rows[0]
        if (!round || round.status !== 'open' || round.kind !== 'flight') {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng Chuyến bay Hòa bình đã đóng.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (nowMs >= toNum(round.deadline)) {
          shouldCloseRound = true
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_EXPIRED',
            message: 'Máy bay đã hạ cánh, hết thời gian điều tra.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const rawSched = round.schedule_json
        const sched = (
          typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? null)
        ) as FlightRoundSchedule | null
        if (!sched) {
          throw new EngineError('INTERNAL_ERROR', 'Thiếu hồ sơ chuyến bay.', 500)
        }

        const existingRes = await tx.query<{
          draft_version: number
          submitted: boolean
          payload_json: Record<string, unknown> | string
        }>(
          'SELECT draft_version, submitted, payload_json FROM minigame_submissions WHERE round_id = $1 AND participant_id = $2',
          [round.id, participantId],
        )
        const existing = existingRes.rows[0]
        if (existing?.submitted) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ALREADY_ANSWERED',
            message: 'Bạn đã chốt danh tính 2 gián điệp cho chuyến bay này.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const prevPayload =
          existing && typeof existing.payload_json === 'string'
            ? (JSON.parse(existing.payload_json) as Record<string, unknown>)
            : ((existing?.payload_json as Record<string, unknown> | undefined) ?? {})

        let clue1Unlocked = Boolean(prevPayload.clue1Unlocked)
        let clue2Unlocked = Boolean(prevPayload.clue2Unlocked)
        let unscrambleOrder: string[] = Array.isArray(prevPayload.unscrambleOrder)
          ? (prevPayload.unscrambleOrder as unknown[]).map(String)
          : []
        let lockedWrongQuizOptions: number[] = Array.isArray(prevPayload.lockedWrongQuizOptions)
          ? (prevPayload.lockedWrongQuizOptions as unknown[]).map(Number)
          : []
        let suspectIds: string[] = Array.isArray(prevPayload.suspectIds)
          ? (prevPayload.suspectIds as unknown[]).map(String)
          : []
        let submitted = false
        let stepSolved: boolean | undefined
        let feedback: string | undefined

        if (cmd.action === 'solve_unscramble') {
          const submittedWords = Array.isArray(cmd.wordIds) ? cmd.wordIds.map(String) : []
          const okSentence = verifyFlightUnscramble(
            submittedWords,
            sched.unscrambleTokens,
            sched.targetSentence,
          )
          unscrambleOrder = submittedWords
          if (okSentence) {
            if (!clue1Unlocked) scheduleProgress = true
            clue1Unlocked = true
            stepSolved = true
            feedback = 'Giải mã thành công! Đã mở khóa Manh mối #1.'
          } else {
            stepSolved = false
            feedback = 'Thứ tự các cụm từ chưa tạo thành câu hoàn chỉnh, hãy thử sắp xếp lại.'
          }
        } else if (cmd.action === 'solve_quiz') {
          if (!clue1Unlocked) {
            ackOut = {
              ok: false,
              commandId: cmd.commandId,
              code: 'PUZZLE_LOCKED',
              message: 'Hãy hoàn thành Thử thách 1 (Ghép câu) trước khi giải mật báo thứ 2.',
              roomVersion: curVersion,
              serverTime: nowMs,
            }
            return
          }
          const optIdx = Number(cmd.optionIndex)
          if (!Number.isInteger(optIdx) || optIdx < 0 || optIdx > 3) {
            throw new EngineError('INVALID_PAYLOAD', 'Phương án phải từ 0 đến 3.', 400)
          }
          if (optIdx === sched.correctQuizIndex) {
            clue2Unlocked = true
            stepSolved = true
            feedback = 'Chính xác! Đã mở khóa Manh mối #2 — hãy đối chiếu sơ đồ ghế để khoanh vùng 2 gián điệp.'
            scheduleProgress = true
          } else {
            if (!lockedWrongQuizOptions.includes(optIdx)) {
              lockedWrongQuizOptions = [...lockedWrongQuizOptions, optIdx]
            }
            stepSolved = false
            feedback = 'Chưa chính xác! Phương án vừa chọn đã được gạch loại trừ, hãy thử đáp án khác.'
          }
        } else if (cmd.action === 'save_suspects') {
          const validIds = new Set(sched.passengers.map((p) => p.passengerId))
          const cleaned = Array.from(
            new Set(
              (Array.isArray(cmd.suspectIds) ? cmd.suspectIds : [])
                .map(String)
                .filter((id) => validIds.has(id)),
            ),
          ).slice(0, 2)
          suspectIds = cleaned

          if (cmd.submit) {
            if (!clue1Unlocked || !clue2Unlocked) {
              ackOut = {
                ok: false,
                commandId: cmd.commandId,
                code: 'PUZZLE_LOCKED',
                message: 'Cần mở khóa đủ cả 2 manh mối trước khi chốt danh tính gián điệp.',
                roomVersion: curVersion,
                serverTime: nowMs,
              }
              return
            }
            if (suspectIds.length !== 2) {
              ackOut = {
                ok: false,
                commandId: cmd.commandId,
                code: 'INVALID_PAYLOAD',
                message: 'Vui lòng chọn đúng 2 hành khách nghi vấn trên sơ đồ ghế.',
                roomVersion: curVersion,
                serverTime: nowMs,
              }
              return
            }
            submitted = true
            stepSolved = true
            feedback = 'Đã chốt hồ sơ điều tra! Đang chờ các Sứ giả khác hoàn tất.'
          }
        } else {
          throw new EngineError('INVALID_PAYLOAD', 'Hành động Chuyến bay Hòa bình không hợp lệ.', 400)
        }

        const nextDraftVer = (existing ? Number(existing.draft_version) : 0) + 1
        const nextPayload = {
          clue1Unlocked,
          clue2Unlocked,
          unscrambleOrder,
          lockedWrongQuizOptions,
          suspectIds,
        }

        await tx.query(
          `INSERT INTO minigame_submissions (round_id, participant_id, room_id, draft_version, submitted, payload_json, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (round_id, participant_id)
           DO UPDATE SET draft_version = EXCLUDED.draft_version,
                         submitted = EXCLUDED.submitted,
                         payload_json = EXCLUDED.payload_json,
                         updated_at = EXCLUDED.updated_at`,
          [
            round.id,
            participantId,
            room.id,
            nextDraftVer,
            submitted,
            JSON.stringify(nextPayload),
            nowMs,
          ],
        )

        const step: 1 | 2 | 3 = clue1Unlocked ? (clue2Unlocked ? 3 : 2) : 1
        ackOut = {
          ok: true,
          commandId: cmd.commandId,
          roomVersion: curVersion,
          serverTime: nowMs,
          data: {
            step,
            stepSolved,
            feedback,
            clue1Unlocked,
            unlockedClue1: clue1Unlocked ? sched.clue1 : null,
            lockedWrongQuizOptions,
            clue2Unlocked,
            unlockedClue2: clue2Unlocked ? sched.clue2 : null,
            suspectIds,
            submitted,
          },
        }

        await tx.query(
          `INSERT INTO command_receipts (actor_scope, command_id, room_id, response_json, created_at)
           VALUES ($1, $2, $3, $4::jsonb, $5)`,
          [actorScope, cmd.commandId, room.id, JSON.stringify(ackOut), nowMs],
        )

        if (submitted) {
          scheduleProgress = true
          const [compRes, doneRes] = await Promise.all([
            tx.query<{ cnt: string | number }>(
              'SELECT COUNT(*) AS cnt FROM participants WHERE room_id = $1 AND is_competing = TRUE AND kicked = FALSE',
              [room.id],
            ),
            tx.query<{ cnt: string | number }>(
              'SELECT COUNT(*) AS cnt FROM minigame_submissions WHERE round_id = $1 AND submitted = TRUE',
              [round.id],
            ),
          ])
          const compCnt = Number(compRes.rows[0]?.cnt ?? 0)
          const doneCnt = Number(doneRes.rows[0]?.cnt ?? 0)
          if (compCnt > 0 && doneCnt >= compCnt) {
            shouldCloseRound = true
          }
        }
      })

      if (shouldCloseRound) {
        const closed = await this.closeOpenRoundLocked(cmd.roomId, cmd.roundId, this.now())
        if (closed) {
          scheduleProgress = false
        }
      }
    })

    if (shouldCloseRound && !scheduleProgress) {
      await this.emitBroadcast(cmd.roomId, [
        'results.revealed',
        'ranks.updated',
        'phase.changed',
      ])
    } else if (scheduleProgress) {
      this.coalescer.schedule(cmd.roomId)
    }

    return ackOut
  }

  async submitBambooDrop(
    participantId: string,
    cmd: PlayerBambooDropCommand,
  ): Promise<
    CommandAck<{
      segmentNo: number
      x: number
      deviationPx: number
      techPoints: number
      totalTechPoints: number
      completed: boolean
      nextAllowedDropAt: number
    }>
  > {
    if (!cmd.roomId || !cmd.roundId || !cmd.commandId) {
      throw new EngineError('INVALID_PAYLOAD', 'Thiếu thông tin thả đốt tre.', 400)
    }

    const actorScope = `player:${participantId}`
    let ackOut!: CommandAck<{
      segmentNo: number
      x: number
      deviationPx: number
      techPoints: number
      totalTechPoints: number
      completed: boolean
      nextAllowedDropAt: number
    }>
    let shouldCloseRound = false
    let scheduleProgress = false

    await this.withRoomLock(cmd.roomId, async () => {
      const nowMs = this.now()
      await this.db.transaction(async (tx) => {
        const receiptRes = await tx.query<{ response_json: unknown }>(
          'SELECT response_json FROM command_receipts WHERE actor_scope = $1 AND command_id = $2',
          [actorScope, cmd.commandId],
        )
        if (receiptRes.rows.length > 0) {
          const raw = receiptRes.rows[0]!.response_json
          ackOut = (typeof raw === 'string' ? JSON.parse(raw) : raw) as typeof ackOut
          return
        }

        const rRes = await tx.query<RoomRow>('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [
          cmd.roomId,
        ])
        const room = rRes.rows[0]
        if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
        const curVersion = Number(room.room_version)

        const pRes = await tx.query<ParticipantRow>(
          'SELECT * FROM participants WHERE id = $1 AND room_id = $2',
          [participantId, room.id],
        )
        const player = pRes.rows[0]
        if (!player || player.kicked || !player.is_competing) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'FORBIDDEN',
            message: 'Bạn không nằm trong danh sách dự thi.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (room.phase !== 'minigame' || room.active_round_id !== cmd.roundId) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng trồng tre hiện không mở.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const rdRes = await tx.query<RoundRow>('SELECT * FROM rounds WHERE id = $1 FOR UPDATE', [
          cmd.roundId,
        ])
        const round = rdRes.rows[0]
        if (!round || round.status !== 'open' || round.kind !== 'bamboo') {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_NOT_OPEN',
            message: 'Vòng trồng tre đã đóng.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        if (nowMs >= toNum(round.deadline)) {
          shouldCloseRound = true
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ROUND_EXPIRED',
            message: 'Đã hết thời gian trồng tre.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const dropsRes = await tx.query<{
          segment_no: number
          tech_points: number
          dropped_at: string | number
        }>(
          'SELECT segment_no, tech_points, dropped_at FROM bamboo_drops WHERE round_id = $1 AND participant_id = $2 ORDER BY segment_no ASC',
          [round.id, participantId],
        )
        const prevDrops = dropsRes.rows

        if (prevDrops.length >= BAMBOO_CONSTANTS.segments) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'ALREADY_ANSWERED',
            message: 'Bạn đã thả đủ 6 đốt tre.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const expectedSegNo = prevDrops.length + 1
        if (Number(cmd.segmentNo) !== expectedSegNo) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'INVALID_SEGMENT_ORDER',
            message: `Thứ tự đốt tre không hợp lệ (đang ở đốt ${expectedSegNo}/6).`,
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const lastDrop = prevDrops[prevDrops.length - 1]
        if (lastDrop && nowMs - toNum(lastDrop.dropped_at) < BAMBOO_CONSTANTS.fallCooldownMs) {
          ackOut = {
            ok: false,
            commandId: cmd.commandId,
            code: 'DROP_COOLDOWN',
            message: 'Đốt tre trước đang rơi, vui lòng chờ chạm gốc.',
            roomVersion: curVersion,
            serverTime: nowMs,
          }
          return
        }

        const rawSched = round.schedule_json
        const schedule = (
          typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? [])
        ) as Array<{
          segmentNo: number
          speedPxPerSec: number
          initialDir: 1 | -1
          phaseOffsetMs: number
        }>
        const segSpec = schedule[expectedSegNo - 1]
        if (!segSpec) {
          throw new EngineError('INTERNAL_ERROR', 'Thiếu lịch chuyển động đốt tre.', 500)
        }

        const elapsedMs = Math.max(0, nowMs - toNum(round.opens_at))
        const scored = scoreBambooDropAtTime(segSpec, elapsedMs)

        await tx.query(
          `INSERT INTO bamboo_drops (
            round_id, participant_id, segment_no, room_id,
            x_coord, deviation_px, tech_points, dropped_at, command_id
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            round.id,
            participantId,
            expectedSegNo,
            room.id,
            scored.x,
            scored.deviationPx,
            scored.techPoints,
            nowMs,
            cmd.commandId,
          ],
        )

        const prevTech = prevDrops.reduce((acc, d) => acc + Number(d.tech_points), 0)
        const totalTechPoints = prevTech + scored.techPoints
        const completed = expectedSegNo >= BAMBOO_CONSTANTS.segments
        const nextAllowedDropAt = nowMs + BAMBOO_CONSTANTS.fallCooldownMs

        ackOut = {
          ok: true,
          commandId: cmd.commandId,
          roomVersion: curVersion,
          serverTime: nowMs,
          data: {
            segmentNo: expectedSegNo,
            x: scored.x,
            deviationPx: scored.deviationPx,
            techPoints: scored.techPoints,
            totalTechPoints,
            completed,
            nextAllowedDropAt,
          },
        }

        await tx.query(
          `INSERT INTO command_receipts (actor_scope, command_id, room_id, response_json, created_at)
           VALUES ($1, $2, $3, $4::jsonb, $5)`,
          [actorScope, cmd.commandId, room.id, JSON.stringify(ackOut), nowMs],
        )

        if (completed) {
          scheduleProgress = true
          const [compRes, doneRes] = await Promise.all([
            tx.query<{ cnt: string | number }>(
              'SELECT COUNT(*) AS cnt FROM participants WHERE room_id = $1 AND is_competing = TRUE AND kicked = FALSE',
              [room.id],
            ),
            tx.query<{ cnt: string | number }>(
              `SELECT COUNT(*) AS cnt FROM (
                 SELECT participant_id FROM bamboo_drops WHERE round_id = $1 GROUP BY participant_id HAVING COUNT(*) >= 6
               ) sub`,
              [round.id],
            ),
          ])
          const compCnt = Number(compRes.rows[0]?.cnt ?? 0)
          const doneCnt = Number(doneRes.rows[0]?.cnt ?? 0)
          if (compCnt > 0 && doneCnt >= compCnt) {
            shouldCloseRound = true
          }
        }
      })

      if (shouldCloseRound) {
        const closed = await this.closeOpenRoundLocked(cmd.roomId, cmd.roundId, this.now())
        if (closed) {
          scheduleProgress = false
        }
      }
    })

    if (shouldCloseRound && !scheduleProgress) {
      await this.emitBroadcast(cmd.roomId, [
        'results.revealed',
        'ranks.updated',
        'phase.changed',
      ])
    } else if (scheduleProgress) {
      this.coalescer.schedule(cmd.roomId)
    }

    return ackOut
  }

  // =========================================================================
  // Host CSV Export (F1)
  // =========================================================================

  async exportRoomCsv(
    hostId: string,
    roomId: string,
  ): Promise<{ filename: string; csv: string }> {
    const roomRes = await this.db.query<RoomRow>('SELECT * FROM rooms WHERE id = $1', [roomId])
    const room = roomRes.rows[0]
    if (!room) throw new EngineError('NOT_FOUND', 'Không tìm thấy phòng học.', 404)
    if (room.host_id !== hostId) {
      throw new EngineError('FORBIDDEN', 'Chỉ quản trị viên sở hữu phòng mới được xuất CSV.', 403)
    }

    const [pRes, rdRes] = await Promise.all([
      this.db.query<ParticipantRow>(
        'SELECT * FROM participants WHERE room_id = $1 ORDER BY kicked ASC, is_competing DESC, total_score DESC, join_order ASC',
        [roomId],
      ),
      this.db.query<{ cnt: string | number }>(
        "SELECT COUNT(*) AS cnt FROM rounds WHERE room_id = $1 AND status = 'committed'",
        [roomId],
      ),
    ])

    const committedRoundCount = Number(rdRes.rows[0]?.cnt ?? 0)
    const competingRows = pRes.rows.filter((p) => p.is_competing && !p.kicked)
    const ranked =
      committedRoundCount > 0
        ? computeCompetitionLeaderboard(
            competingRows.map((p) => ({
              participantId: p.id,
              displayName: p.display_name,
              joinOrder: Number(p.join_order),
              totalScore: Number(p.total_score),
              quizScore: Number(p.quiz_score),
              pairsScore: Number(p.pairs_score),
              flightScore: Number(p.flight_score ?? 0),
              councilScore: Number(p.council_score),
              bambooScore: Number(p.bamboo_score),
              bambooTechScore: Number(p.bamboo_tech_score),
              prevRank: null,
              maxCombo: Number(p.max_combo),
              prevMaxClimb: Number(p.max_climb),
              earnedBadges: [],
            })),
          )
        : []
    const rankMap = new Map(ranked.map((r) => [r.participantId, r.rank]))

    const csv = generateRoomResultsCsv(
      {
        roomId: room.id,
        pin: room.pin,
        title: room.title,
        createdAtIso: new Date(toNum(room.created_at)).toISOString(),
        startedAtIso:
          room.started_at !== null ? new Date(toNum(room.started_at)).toISOString() : null,
        endedAtIso: room.ended_at !== null ? new Date(toNum(room.ended_at)).toISOString() : null,
        finishReason: room.finish_reason,
        committedRoundCount,
        bambooRanked: room.bamboo_ranked,
      },
      pRes.rows.map((p) => ({
        rank: rankMap.get(p.id) ?? null,
        mssv: p.mssv,
        displayName: p.display_name,
        quizScore: Number(p.quiz_score),
        pairsScore: Number(p.pairs_score),
        flightScore: Number(p.flight_score ?? 0),
        councilScore: Number(p.council_score),
        bambooTechScore: Number(p.bamboo_tech_score),
        bambooScore: Number(p.bamboo_score),
        totalScore: Number(p.total_score),
        maxCombo: Number(p.max_combo),
        isCompeting: Boolean(p.is_competing),
        kicked: Boolean(p.kicked),
      })),
    )

    return {
      filename: `hcm202-ket-qua-${room.pin}.csv`,
      csv,
    }
  }
}
