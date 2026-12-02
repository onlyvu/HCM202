import type { Role } from '../../../../packages/contracts/index.ts'

export type CueName =
  | 'join'
  | 'countdown'
  | 'start'
  | 'correct'
  | 'wrong'
  | 'rank'
  | 'bamboo'
  | 'finish'

const CUE_PATHS: Record<CueName, string> = {
  join: '/assets/audio/join.wav',
  countdown: '/assets/audio/countdown.wav',
  start: '/assets/audio/start.wav',
  correct: '/assets/audio/correct.wav',
  wrong: '/assets/audio/wrong.wav',
  rank: '/assets/audio/rank.wav',
  bamboo: '/assets/audio/bamboo.wav',
  finish: '/assets/audio/finish.wav',
}

export class AudioController {
  private readonly role: Role
  private readonly storageKey: string
  private muted: boolean
  private unlocked = false
  private lastJoinAt = 0
  private readonly playedEventIds = new Set<string>()
  private readonly cache = new Map<CueName, HTMLAudioElement>()

  constructor(role: Role) {
    this.role = role
    this.storageKey = `hcm202.audio.muted.${role}`
    // PLAN §6: Phone audio defaults to muted so 50 phones don't echo in class; projector defaults unmuted once unlocked.
    const defaultMuted = role === 'player' || role === 'host'
    try {
      const saved = window.localStorage.getItem(this.storageKey)
      this.muted = saved !== null ? saved === '1' : defaultMuted
    } catch {
      this.muted = defaultMuted
    }
  }

  preload(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return
    for (const [cue, url] of Object.entries(CUE_PATHS) as Array<[CueName, string]>) {
      if (!this.cache.has(cue)) {
        const el = new Audio(url)
        el.preload = 'auto'
        this.cache.set(cue, el)
      }
    }
  }

  isMuted(): boolean {
    return this.muted
  }

  isUnlocked(): boolean {
    return this.unlocked
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted
    try {
      window.localStorage.setItem(this.storageKey, nextMuted ? '1' : '0')
    } catch {
      // Ignore storage quota errors
    }
  }

  async unlock(): Promise<void> {
    this.preload()
    this.unlocked = true
    this.setMuted(false)
    const sample = this.cache.get('join')
    if (sample) {
      try {
        sample.volume = 0.01
        await sample.play()
        sample.pause()
        sample.currentTime = 0
        sample.volume = 0.85
      } catch {
        // Autoplay restriction handled gracefully
      }
    }
  }

  play(cue: CueName, eventId?: string): void {
    if (this.muted || typeof window === 'undefined') return

    // Role filtering per PLAN §6
    if (this.role === 'host') return
    if (this.role === 'player' && (cue === 'join' || cue === 'rank')) return
    if (this.role === 'screen' && (cue === 'correct' || cue === 'wrong')) return

    if (eventId) {
      const key = `${cue}:${eventId}`
      if (this.playedEventIds.has(key)) return
      this.playedEventIds.add(key)
      if (this.playedEventIds.size > 400) {
        const first = this.playedEventIds.values().next().value
        if (first) this.playedEventIds.delete(first)
      }
    }

    if (cue === 'join') {
      const now = Date.now()
      if (now - this.lastJoinAt < 1200) return
      this.lastJoinAt = now
    }

    this.preload()
    const base = this.cache.get(cue)
    if (!base) return
    try {
      const clone = base.cloneNode(true) as HTMLAudioElement
      clone.volume = 0.85
      void clone.play().catch(() => {})
    } catch {
      // Ignore playback failure when tab has not received gesture yet
    }
  }
}
