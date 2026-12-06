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

export type SfxName =
  | 'tile_tap'
  | 'tile_pop'
  | 'wire_snap'
  | 'cabin_chime'
  | 'radar_ping'
  | 'clue_unlock'
  | 'suspect_lock'
  | 'turbulence'
  | 'mission_clear'
  | 'council_seal'
  | 'bamboo_note'
  | 'bamboo_perfect'
  | 'lobby_emote'
  | 'quiz_lock'
  | 'combo_up'
  | 'wrong_thud'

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

// Shared Web Audio synthesizer context (lazy-created on user gesture)
let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor()
    } catch {
      return null
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.16,
  endFreq?: number,
): void {
  const now = ctx.currentTime + startOffsetSec
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec)
  }
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.014, durationSec * 0.25))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + durationSec + 0.02)
}

function playNoiseBurst(
  ctx: AudioContext,
  durationSec: number,
  filterFreq: number,
  peakGain = 0.12,
): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount)
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(filterFreq, ctx.currentTime)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(peakGain, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start()
}

const BAMBOO_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5] as const

export function synth2dSfx(sfx: SfxName, options?: { step?: number }): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    switch (sfx) {
      case 'tile_tap':
        playTone(ctx, 640, 0, 0.055, 'triangle', 0.13, 880)
        break
      case 'tile_pop':
        playTone(ctx, 520, 0, 0.06, 'sine', 0.11, 360)
        break
      case 'quiz_lock':
        playTone(ctx, 587.33, 0, 0.07, 'triangle', 0.14, 783.99)
        playTone(ctx, 880, 0.045, 0.08, 'sine', 0.1)
        break
      case 'wire_snap':
        playTone(ctx, 523.25, 0, 0.09, 'triangle', 0.15)
        playTone(ctx, 783.99, 0.055, 0.14, 'sine', 0.14)
        break
      case 'cabin_chime':
        // Authentic warm airline cabin Ding-Dong (E5 -> C5)
        playTone(ctx, 659.25, 0, 0.34, 'sine', 0.18)
        playTone(ctx, 1318.5, 0, 0.18, 'sine', 0.05)
        playTone(ctx, 523.25, 0.24, 0.48, 'sine', 0.19)
        playTone(ctx, 1046.5, 0.24, 0.22, 'sine', 0.05)
        break
      case 'radar_ping':
        playTone(ctx, 1280, 0, 0.26, 'sine', 0.12, 1240)
        playTone(ctx, 1280, 0.18, 0.22, 'sine', 0.045, 1220)
        break
      case 'clue_unlock':
        playTone(ctx, 587.33, 0, 0.09, 'triangle', 0.14)
        playTone(ctx, 739.99, 0.07, 0.09, 'triangle', 0.14)
        playTone(ctx, 880, 0.14, 0.12, 'triangle', 0.15)
        playTone(ctx, 1174.66, 0.21, 0.24, 'sine', 0.16)
        break
      case 'suspect_lock':
        playTone(ctx, 880, 0, 0.06, 'square', 0.07)
        playTone(ctx, 1174.66, 0.065, 0.09, 'triangle', 0.12)
        break
      case 'turbulence':
        playNoiseBurst(ctx, 0.38, 220, 0.15)
        playTone(ctx, 330, 0, 0.12, 'sawtooth', 0.07, 240)
        playTone(ctx, 293.66, 0.14, 0.16, 'sawtooth', 0.065, 196)
        break
      case 'mission_clear':
        playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.16)
        playTone(ctx, 659.25, 0.09, 0.15, 'triangle', 0.16)
        playTone(ctx, 783.99, 0.18, 0.18, 'triangle', 0.17)
        playTone(ctx, 1046.5, 0.28, 0.36, 'sine', 0.19)
        break
      case 'council_seal':
        playTone(ctx, 392, 0, 0.1, 'triangle', 0.16, 293.66)
        playTone(ctx, 587.33, 0.08, 0.22, 'sine', 0.14)
        break
      case 'bamboo_note': {
        const idx = Math.max(0, Math.min(BAMBOO_SCALE.length - 1, (options?.step ?? 1) - 1))
        const baseFreq = BAMBOO_SCALE[idx]!
        playTone(ctx, baseFreq, 0, 0.18, 'triangle', 0.17)
        playTone(ctx, baseFreq * 2, 0, 0.09, 'sine', 0.05)
        break
      }
      case 'bamboo_perfect':
        playTone(ctx, 880, 0, 0.14, 'sine', 0.15)
        playTone(ctx, 1318.5, 0.06, 0.24, 'sine', 0.14)
        break
      case 'lobby_emote':
        playTone(ctx, 698.46, 0, 0.08, 'sine', 0.11, 932.33)
        playTone(ctx, 1046.5, 0.06, 0.12, 'sine', 0.09)
        break
      case 'combo_up':
        playTone(ctx, 659.25, 0, 0.08, 'triangle', 0.13)
        playTone(ctx, 987.77, 0.06, 0.14, 'triangle', 0.14)
        playTone(ctx, 1318.5, 0.12, 0.2, 'sine', 0.14)
        break
      case 'wrong_thud':
        playTone(ctx, 240, 0, 0.16, 'triangle', 0.14, 155)
        break
    }
  } catch {
    // Graceful no-op in headless / restricted audio environments
  }
}

export function playPreviewSfx(sfx: SfxName, enabled: boolean, options?: { step?: number }): void {
  if (!enabled) return
  synth2dSfx(sfx, options)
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
    return this.muted || !this.unlocked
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
    getAudioContext()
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
    synth2dSfx('tile_tap')
  }

  playSfx(sfx: SfxName, options?: { step?: number; eventId?: string }): void {
    if (this.isMuted() || typeof window === 'undefined') return
    if (this.role === 'host') return
    if (options?.eventId) {
      const key = `sfx:${sfx}:${options.eventId}`
      if (this.playedEventIds.has(key)) return
      this.playedEventIds.add(key)
    }
    synth2dSfx(sfx, options)
  }

  play(cue: CueName, eventId?: string): void {
    if (this.isMuted() || typeof window === 'undefined') return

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
