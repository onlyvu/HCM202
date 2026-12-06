import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type {
  AnyRoomSnapshot,
  LobbyEmoteBroadcast,
  Role,
  RoomProgress,
} from '../../../../packages/contracts/index.ts'
import { globalServerClock } from './clock.ts'
import type { AudioController } from '../ui/AudioController.ts'
import type { ConnectionState } from '../ui/ConnectionBanner.tsx'

export function createCommandId(prefix = 'cmd'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export class HttpApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'HttpApiError'
    this.status = status
    this.code = code
  }
}

const TAB_PLAYER_TOKEN_PREFIX = 'hcm202.playerToken.'
const PLAYER_ROOM_API_RE = /^\/api\/rooms\/([^/?#]+)\/(?:player|answer|minigame|bamboo|flight|emote)(?:[?#]|$)/

export function saveTabPlayerToken(roomId: string, token: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && roomId && token) {
      window.sessionStorage.setItem(`${TAB_PLAYER_TOKEN_PREFIX}${roomId}`, token)
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function loadTabPlayerToken(roomId: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && roomId) {
      return window.sessionStorage.getItem(`${TAB_PLAYER_TOKEN_PREFIX}${roomId}`)
    }
  } catch {
    // Ignore storage restrictions
  }
  return null
}

export function clearTabPlayerToken(roomId: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && roomId) {
      window.sessionStorage.removeItem(`${TAB_PLAYER_TOKEN_PREFIX}${roomId}`)
    }
  } catch {
    // Ignore storage restrictions
  }
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const started = Date.now()
  const mergedHeaders: Record<string, string> = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
  }
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((v, k) => {
        mergedHeaders[k] = v
      })
    } else if (Array.isArray(init.headers)) {
      for (const [k, v] of init.headers) mergedHeaders[k] = v
    } else {
      Object.assign(mergedHeaders, init.headers)
    }
  }
  const hasAuthHeader = Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'authorization')
  if (!hasAuthHeader) {
    const m = path.match(PLAYER_ROOM_API_RE)
    if (m?.[1]) {
      const tabToken = loadTabPlayerToken(decodeURIComponent(m[1]))
      if (tabToken) {
        mergedHeaders.Authorization = `Bearer ${tabToken}`
      }
    }
  }
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: mergedHeaders,
  })
  const rtt = Date.now() - started
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (typeof data.serverTime === 'number') {
    globalServerClock.sync(data.serverTime, rtt)
  }
  if (!res.ok || data.ok === false) {
    throw new HttpApiError(
      res.status,
      String(data.code ?? 'HTTP_ERROR'),
      String(data.message ?? 'Yêu cầu không thành công.'),
    )
  }
  return data as T
}

export interface UseRoomRealtimeOptions<TSnap extends AnyRoomSnapshot> {
  role: Role
  roomId: string
  screenToken?: string | null
  playerToken?: string | null
  audio?: AudioController
  onKicked?: (message: string) => void
  initialSnapshot?: TSnap | null
}

export function useRoomRealtime<TSnap extends AnyRoomSnapshot>({
  role,
  roomId,
  screenToken,
  playerToken,
  audio,
  onKicked,
  initialSnapshot = null,
}: UseRoomRealtimeOptions<TSnap>) {
  const [snapshot, setSnapshot] = useState<TSnap | null>(initialSnapshot)
  const [recentEmotes, setRecentEmotes] = useState<LobbyEmoteBroadcast[]>([])
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const versionRef = useRef<number>(initialSnapshot?.roomVersion ?? 0)
  const onKickedRef = useRef(onKicked)
  onKickedRef.current = onKicked

  const snapshotEndpoint =
    role === 'host'
      ? `/api/rooms/${encodeURIComponent(roomId)}/host`
      : role === 'screen'
        ? `/api/rooms/${encodeURIComponent(roomId)}/screen?token=${encodeURIComponent(screenToken ?? '')}`
        : `/api/rooms/${encodeURIComponent(roomId)}/player`

  const fetchLatestSnapshot = useCallback(async () => {
    try {
      const res = await apiFetch<{ ok: true; snapshot: TSnap; serverTime: number }>(
        snapshotEndpoint,
      )
      if (res.snapshot.roomVersion < versionRef.current) return null
      versionRef.current = res.snapshot.roomVersion
      setSnapshot((prev) =>
        prev && prev.roomVersion === res.snapshot.roomVersion && prev.serverTime > res.snapshot.serverTime
          ? prev
          : res.snapshot,
      )
      setErrorMessage(null)
      return res.snapshot
    } catch (err) {
      if (err instanceof HttpApiError) {
        if (role === 'player' && err.status === 401) {
          clearTabPlayerToken(roomId)
        }
        if (err.code === 'KICKED') {
          onKickedRef.current?.(err.message)
        }
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể tải dữ liệu phòng học.')
      }
      return null
    }
  }, [role, roomId, snapshotEndpoint])

  useEffect(() => {
    let active = true
    audio?.preload()
    void fetchLatestSnapshot()

    const effectivePlayerToken =
      role === 'player' ? (playerToken ?? loadTabPlayerToken(roomId) ?? undefined) : undefined

    const sock = io({
      path: '/socket.io',
      withCredentials: true,
      transports: ['websocket', 'polling'],
      auth: {
        role,
        roomId,
        screenToken: screenToken ?? undefined,
        playerToken: effectivePlayerToken,
      },
    })
    socketRef.current = sock

    const syncClockPing = () => {
      const t0 = Date.now()
      sock.emit('clock.ping', t0, (res?: { serverTime?: number }) => {
        if (res && typeof res.serverTime === 'number') {
          globalServerClock.sync(res.serverTime, Date.now() - t0)
        }
      })
    }

    sock.on('connect', () => {
      if (!active) return
      setConnectionState('connected')
      setErrorMessage(null)
      syncClockPing()
      void fetchLatestSnapshot()
    })

    sock.on('clock.sync', (payload: { serverTime?: number }) => {
      if (typeof payload?.serverTime === 'number') {
        globalServerClock.sync(payload.serverTime, 0)
      }
    })

    sock.on('disconnect', () => {
      if (!active) return
      setConnectionState(navigator.onLine ? 'reconnecting' : 'offline')
    })

    sock.io.on('reconnect_attempt', () => {
      if (!active) return
      setConnectionState('reconnecting')
    })

    sock.on(
      'room.snapshot',
      (envelope: { events?: string[]; snapshot?: TSnap }) => {
        if (!active || !envelope?.snapshot) return
        const nextSnap = envelope.snapshot
        if (typeof nextSnap.serverTime === 'number') {
          globalServerClock.sync(nextSnap.serverTime, 0)
        }
        if (nextSnap.roomVersion < versionRef.current) return
        versionRef.current = nextSnap.roomVersion
        setSnapshot((prev) =>
          prev && prev.roomVersion === nextSnap.roomVersion && prev.serverTime > nextSnap.serverTime
            ? prev
            : nextSnap,
        )

        const evts = envelope.events ?? []
        if (audio) {
          if (evts.includes('game.finished')) {
            audio.play('finish', nextSnap.eventId)
          } else if (evts.includes('results.revealed')) {
            audio.play('rank', nextSnap.eventId)
          } else if (evts.includes('phase.changed')) {
            if (nextSnap.phase === 'countdown' && role !== 'screen') {
              audio.play('countdown', nextSnap.eventId)
            } else if (nextSnap.phase === 'question' || nextSnap.phase === 'minigame') {
              audio.play('start', nextSnap.eventId)
            }
          } else if (evts.includes('lobby.updated') && nextSnap.phase === 'lobby') {
            audio.play('join', nextSnap.eventId)
          }
        }
      },
    )

    sock.on(
      'progress.updated',
      (delta: {
        roomId: string
        roomVersion: number
        serverTime: number
        progress: RoomProgress
      }) => {
        if (!active || delta.roomId !== roomId) return
        if (delta.roomVersion < versionRef.current) return
        if (delta.roomVersion > versionRef.current) {
          void fetchLatestSnapshot()
          return
        }
        if (typeof delta.serverTime === 'number') {
          globalServerClock.sync(delta.serverTime, 0)
        }
        setSnapshot((prev) => {
          if (!prev || prev.roomVersion !== delta.roomVersion || prev.serverTime > delta.serverTime) return prev
          return {
            ...prev,
            progress: delta.progress,
            serverTime: delta.serverTime,
          }
        })
      },
    )

    sock.on('lobby.emote', (payload: LobbyEmoteBroadcast) => {
      if (!active || payload?.roomId !== roomId) return
      const now = Date.now()
      setRecentEmotes((prev) => [
        ...prev.filter((e) => now - e.sentAt < 6500).slice(-19),
        { ...payload, sentAt: now },
      ])
      if (role === 'screen') {
        audio?.playSfx('lobby_emote')
      }
    })

    sock.on('player.kicked', (payload: { message?: string }) => {
      if (!active) return
      const msg = payload?.message ?? 'Bạn đã bị loại khỏi phòng.'
      setErrorMessage(msg)
      onKickedRef.current?.(msg)
    })

    sock.on('room.error', (payload: { code?: string; message?: string }) => {
      if (!active) return
      setErrorMessage(payload?.message ?? 'Lỗi kết nối phòng.')
    })

    // 10-second heartbeat & clock sync per PLAN §9 & C3
    const hbInterval = window.setInterval(() => {
      if (sock.connected) {
        const t0 = Date.now()
        sock.emit('presence.heartbeat', {}, (res?: { serverTime?: number }) => {
          if (res && typeof res.serverTime === 'number') {
            globalServerClock.sync(res.serverTime, Date.now() - t0)
          }
        })
      }
    }, 10_000)

    const handleOnline = () => {
      if (!sock.connected) sock.connect()
      void fetchLatestSnapshot()
    }
    const handleOffline = () => setConnectionState('offline')

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      active = false
      window.clearInterval(hbInterval)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      sock.disconnect()
      socketRef.current = null
    }
  }, [role, roomId, screenToken, playerToken, audio, fetchLatestSnapshot])

  const emitSocketWithFallback = useCallback(
    async <TRes>(
      socketEvent: string,
      httpSubRoute: string,
      payload: Record<string, unknown>,
    ): Promise<TRes> => {
      const sock = socketRef.current
      if (sock && sock.connected) {
        return new Promise<TRes>((resolveAck, rejectAck) => {
          let settled = false
          const timeout = window.setTimeout(() => {
            if (settled) return
            settled = true
            apiFetch<TRes>(`/api/rooms/${encodeURIComponent(roomId)}/${httpSubRoute}`, {
              method: 'POST',
              body: JSON.stringify(payload),
            }).then(resolveAck, rejectAck)
          }, 2500)

          sock.emit(socketEvent, { ...payload, roomId }, (ack: TRes & { serverTime?: number }) => {
            if (settled) return
            settled = true
            window.clearTimeout(timeout)
            if (ack && typeof ack.serverTime === 'number') {
              globalServerClock.sync(ack.serverTime, 0)
            }
            resolveAck(ack)
          })
        })
      }

      return apiFetch<TRes>(`/api/rooms/${encodeURIComponent(roomId)}/${httpSubRoute}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    },
    [roomId],
  )

  return {
    snapshot,
    setSnapshot,
    recentEmotes,
    connectionState,
    errorMessage,
    refreshSnapshot: fetchLatestSnapshot,
    emitSocketWithFallback,
  }
}
