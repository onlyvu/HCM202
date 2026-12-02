export const HEARTBEAT_INTERVAL_MS = 10_000
export const PRESENCE_TTL_MS = 30_000
export const PROGRESS_COALESCE_MS = 200

interface SocketBinding {
  socketId: string
  roomId: string
  participantId: string
  lastSeenAt: number
}

/**
 * Tracks live student socket connections per (roomId, participantId).
 * Host and projector sockets are excluded so they never inflate student online counts,
 * and duplicate student tabs only count once.
 */
export class PresenceTracker {
  private readonly bindings = new Map<string, SocketBinding>()
  private readonly byRoomParticipant = new Map<string, Set<string>>()
  private readonly lastDisconnectedAt = new Map<string, number>()

  private key(roomId: string, participantId: string): string {
    return `${roomId}:${participantId}`
  }

  connectStudent(
    socketId: string,
    roomId: string,
    participantId: string,
    nowMs: number,
  ): boolean {
    const wasOnline = this.isParticipantOnline(roomId, participantId, nowMs)
    this.bindings.set(socketId, { socketId, roomId, participantId, lastSeenAt: nowMs })
    const rpKey = this.key(roomId, participantId)
    let set = this.byRoomParticipant.get(rpKey)
    if (!set) {
      set = new Set()
      this.byRoomParticipant.set(rpKey, set)
    }
    set.add(socketId)
    this.lastDisconnectedAt.delete(rpKey)
    return !wasOnline
  }

  heartbeat(socketId: string, nowMs: number): { roomId: string; participantId: string } | null {
    const binding = this.bindings.get(socketId)
    if (!binding) return null
    binding.lastSeenAt = nowMs
    return { roomId: binding.roomId, participantId: binding.participantId }
  }

  disconnectSocket(
    socketId: string,
    nowMs: number,
  ): { roomId: string; participantId: string; becameOffline: boolean } | null {
    const binding = this.bindings.get(socketId)
    if (!binding) return null
    this.bindings.delete(socketId)
    const rpKey = this.key(binding.roomId, binding.participantId)
    const set = this.byRoomParticipant.get(rpKey)
    if (set) {
      set.delete(socketId)
      if (set.size === 0) {
        this.byRoomParticipant.delete(rpKey)
      }
    }
    const stillOnline = this.isParticipantOnline(binding.roomId, binding.participantId, nowMs)
    if (!stillOnline) {
      this.lastDisconnectedAt.set(rpKey, nowMs)
    }
    return {
      roomId: binding.roomId,
      participantId: binding.participantId,
      becameOffline: !stillOnline,
    }
  }

  /**
   * Sweeps stale sockets exceeding PRESENCE_TTL_MS (30s) without heartbeat.
   * Returns roomIds whose online counts changed.
   */
  sweepExpired(nowMs: number): Set<string> {
    const affectedRooms = new Set<string>()
    for (const [socketId, binding] of this.bindings.entries()) {
      if (nowMs - binding.lastSeenAt > PRESENCE_TTL_MS) {
        const res = this.disconnectSocket(socketId, nowMs)
        if (res?.becameOffline) {
          affectedRooms.add(res.roomId)
        }
      }
    }
    return affectedRooms
  }

  isParticipantOnline(roomId: string, participantId: string, nowMs: number): boolean {
    const rpKey = this.key(roomId, participantId)
    const set = this.byRoomParticipant.get(rpKey)
    if (!set || set.size === 0) return false
    for (const socketId of set) {
      const b = this.bindings.get(socketId)
      if (b && nowMs - b.lastSeenAt <= PRESENCE_TTL_MS) {
        return true
      }
    }
    return false
  }

  getDisconnectedSeconds(
    roomId: string,
    participantId: string,
    fallbackLastSeenAt: number,
    nowMs: number,
  ): number | null {
    if (this.isParticipantOnline(roomId, participantId, nowMs)) return null
    const rpKey = this.key(roomId, participantId)
    const discAt = this.lastDisconnectedAt.get(rpKey) ?? fallbackLastSeenAt
    return Math.max(0, Math.round((nowMs - discAt) / 1000))
  }

  countOnlineInRoom(
    roomId: string,
    validParticipantIds: ReadonlyArray<string>,
    nowMs: number,
  ): number {
    let count = 0
    for (const pid of validParticipantIds) {
      if (this.isParticipantOnline(roomId, pid, nowMs)) {
        count += 1
      }
    }
    return count
  }
}

/**
 * Coalesces high-frequency progress updates per room into 200ms batches per PLAN §5 & C3.
 */
export class ProgressCoalescer {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly flushFn: (roomId: string) => void
  private readonly intervalMs: number

  constructor(flushFn: (roomId: string) => void, intervalMs = PROGRESS_COALESCE_MS) {
    this.flushFn = flushFn
    this.intervalMs = intervalMs
  }

  schedule(roomId: string): void {
    if (this.timers.has(roomId)) return
    const timer = setTimeout(() => {
      this.timers.delete(roomId)
      this.flushFn(roomId)
    }, this.intervalMs)
    timer.unref?.()
    this.timers.set(roomId, timer)
  }

  cancel(roomId: string): void {
    const timer = this.timers.get(roomId)
    if (timer) {
      clearTimeout(timer)
      this.timers.delete(roomId)
    }
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer)
    }
    this.timers.clear()
  }
}
