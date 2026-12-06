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
  | 'briefing_sting'
  | 'stage_intro'
  | 'start_whistle'
  | 'tension_tick'
  | 'time_up_gong'
  | 'drumroll'
  | 'flight_takeoff'
  | 'storm_thunder'
  | 'gavel_gong'
  | 'podium_bronze'
  | 'podium_silver'
  | 'podium_gold'
  | 'crowd_cheer'

export type TensionGroove = 'briefing' | 'quiz' | 'pairs' | 'flight' | 'council' | 'bamboo'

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

function playFilteredNoise(
  ctx: AudioContext,
  startOffsetSec: number,
  durationSec: number,
  filterType: BiquadFilterType,
  filterFreq: number,
  peakGain = 0.1,
): void {
  const now = ctx.currentTime + startOffsetSec
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - (i / sampleCount) * 0.7)
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(filterFreq, now)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.03, durationSec * 0.25))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start(now)
  src.stop(now + durationSec + 0.02)
}

function playNoiseBurst(
  ctx: AudioContext,
  durationSec: number,
  filterFreq: number,
  peakGain = 0.12,
): void {
  playFilteredNoise(ctx, 0, durationSec, 'lowpass', filterFreq, peakGain)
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
      case 'briefing_sting':
        // Dramatic incoming minigame fanfare: timpani thump + bright brassy fifth + shimmer
        playTone(ctx, 110, 0, 0.22, 'sine', 0.2, 62)
        playTone(ctx, 293.66, 0.02, 0.16, 'triangle', 0.15)
        playTone(ctx, 440, 0.11, 0.18, 'triangle', 0.16)
        playTone(ctx, 587.33, 0.2, 0.22, 'sawtooth', 0.065)
        playTone(ctx, 587.33, 0.2, 0.28, 'triangle', 0.17)
        playTone(ctx, 880, 0.31, 0.42, 'sine', 0.16)
        playTone(ctx, 1174.66, 0.33, 0.34, 'sine', 0.08)
        break
      case 'stage_intro':
        // Warm heroic brass call across continents
        playTone(ctx, 261.63, 0, 0.18, 'triangle', 0.14)
        playTone(ctx, 392.0, 0.12, 0.22, 'triangle', 0.16)
        playTone(ctx, 523.25, 0.24, 0.38, 'sine', 0.17)
        playTone(ctx, 659.25, 0.24, 0.36, 'triangle', 0.09)
        break
      case 'start_whistle':
        // Energetic gameshow start blast
        playTone(ctx, 392.0, 0, 0.09, 'triangle', 0.16)
        playTone(ctx, 587.33, 0.07, 0.11, 'triangle', 0.17)
        playTone(ctx, 783.99, 0.15, 0.28, 'sine', 0.19, 815)
        playTone(ctx, 1567.98, 0.15, 0.16, 'sine', 0.06)
        break
      case 'tension_tick': {
        const sec = Math.max(1, Math.min(10, options?.step ?? 5))
        const urgent = sec <= 5
        // Heartbeat sub-thump when <= 5s
        if (urgent) {
          playTone(ctx, 78, 0, 0.13, 'sine', 0.2, 44)
          playTone(ctx, 68, 0.13, 0.1, 'sine', 0.11, 40)
        }
        const clickFreq = urgent ? 720 + (6 - sec) * 95 : 540
        playTone(ctx, clickFreq, 0, 0.055, 'triangle', urgent ? 0.15 : 0.09, clickFreq * 0.72)
        break
      }
      case 'time_up_gong':
        // Resonant dramatic bronze gong / time-up chord
        playTone(ctx, 130.81, 0, 0.65, 'sine', 0.22, 92)
        playTone(ctx, 196.0, 0, 0.58, 'triangle', 0.14)
        playTone(ctx, 311.13, 0.02, 0.52, 'sawtooth', 0.055)
        playTone(ctx, 523.25, 0.02, 0.35, 'sine', 0.09, 493.88)
        playFilteredNoise(ctx, 0, 0.26, 'bandpass', 920, 0.09)
        break
      case 'drumroll':
        // Rapid timpani + snare crescendo roll over 0.68s
        for (let i = 0; i < 12; i++) {
          const offset = i * 0.052
          const swell = 0.045 + (i / 11) * 0.12
          playTone(ctx, 128 + (i % 2) * 16 + i * 2.5, offset, 0.075, 'triangle', swell, 88)
          playFilteredNoise(ctx, offset, 0.055, 'bandpass', 1750 + i * 70, swell * 0.6)
        }
        playTone(ctx, 196, 0.64, 0.22, 'sine', 0.18, 98)
        break
      case 'flight_takeoff':
        // Sweeping jet/propeller climb + warm airline cabin Ding-Dong
        playFilteredNoise(ctx, 0, 0.55, 'bandpass', 420, 0.11)
        playTone(ctx, 140, 0, 0.45, 'sawtooth', 0.045, 290)
        playTone(ctx, 659.25, 0.22, 0.34, 'sine', 0.18)
        playTone(ctx, 523.25, 0.46, 0.48, 'sine', 0.19)
        break
      case 'storm_thunder':
        // Dramatic thunder rumble + cockpit caution alert
        playFilteredNoise(ctx, 0, 0.72, 'lowpass', 240, 0.2)
        playTone(ctx, 98, 0, 0.55, 'sawtooth', 0.08, 52)
        playTone(ctx, 440, 0.08, 0.11, 'square', 0.055, 349.23)
        playTone(ctx, 440, 0.26, 0.13, 'square', 0.055, 349.23)
        break
      case 'gavel_gong':
        // Diplomatic wooden gavel double-knock + warm chime
        playTone(ctx, 210, 0, 0.07, 'triangle', 0.18, 110)
        playTone(ctx, 225, 0.12, 0.08, 'triangle', 0.18, 115)
        playTone(ctx, 523.25, 0.2, 0.38, 'sine', 0.15)
        playTone(ctx, 783.99, 0.22, 0.35, 'sine', 0.1)
        break
      case 'podium_bronze':
        playTone(ctx, 392.0, 0, 0.16, 'triangle', 0.16)
        playTone(ctx, 493.88, 0.11, 0.2, 'triangle', 0.16)
        playTone(ctx, 587.33, 0.22, 0.36, 'sine', 0.18)
        break
      case 'podium_silver':
        playTone(ctx, 440.0, 0, 0.15, 'triangle', 0.16)
        playTone(ctx, 554.37, 0.1, 0.18, 'triangle', 0.17)
        playTone(ctx, 659.25, 0.2, 0.22, 'triangle', 0.17)
        playTone(ctx, 880.0, 0.31, 0.42, 'sine', 0.19)
        break
      case 'podium_gold':
        // Grand triumphant brass victory fanfare!
        playTone(ctx, 130.81, 0, 0.4, 'sine', 0.18, 98)
        playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.17)
        playTone(ctx, 659.25, 0.11, 0.14, 'triangle', 0.17)
        playTone(ctx, 783.99, 0.22, 0.16, 'triangle', 0.18)
        playTone(ctx, 1046.5, 0.34, 0.62, 'triangle', 0.2)
        playTone(ctx, 783.99, 0.34, 0.58, 'sine', 0.13)
        playTone(ctx, 523.25, 0.34, 0.58, 'sawtooth', 0.055)
        playTone(ctx, 1318.5, 0.46, 0.52, 'sine', 0.14)
        break
      case 'crowd_cheer':
        // Warm celebratory shimmer & applause wash
        playFilteredNoise(ctx, 0, 0.95, 'bandpass', 1450, 0.11)
        playFilteredNoise(ctx, 0.12, 0.85, 'bandpass', 2400, 0.075)
        playTone(ctx, 523.25, 0.05, 0.55, 'sine', 0.08)
        playTone(ctx, 659.25, 0.1, 0.55, 'sine', 0.08)
        playTone(ctx, 1046.5, 0.16, 0.6, 'sine', 0.09)
        break
    }
  } catch {
    // Graceful no-op in headless / restricted audio environments
  }
}

const GROOVE_PATTERNS: Record<
  TensionGroove,
  { stepMs: number; bass: ReadonlyArray<number>; pluck: ReadonlyArray<number | null> }
> = {
  briefing: {
    stepMs: 280,
    bass: [146.83, 0, 220.0, 0, 174.61, 0, 220.0, 0],
    pluck: [587.33, null, 659.25, null, 880.0, null, 659.25, null],
  },
  quiz: {
    stepMs: 250,
    bass: [110.0, 0, 164.81, 0, 130.81, 0, 146.83, 0],
    pluck: [440.0, 523.25, 659.25, 523.25, 440.0, 587.33, 659.25, null],
  },
  pairs: {
    stepMs: 260,
    bass: [130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0],
    pluck: [523.25, null, 659.25, 783.99, 587.33, null, 783.99, null],
  },
  flight: {
    // Classic spy-investigation rhythmic pulse (neutral, sleek)
    stepMs: 225,
    bass: [82.41, 82.41, 0, 98.0, 110.0, 0, 116.54, 110.0],
    pluck: [329.63, null, 392.0, null, 466.16, 440.0, 392.0, null],
  },
  council: {
    stepMs: 270,
    bass: [130.81, 0, 164.81, 0, 196.0, 0, 164.81, 0],
    pluck: [392.0, null, 523.25, null, 587.33, null, 523.25, null],
  },
  bamboo: {
    // Vietnamese pentatonic festival groove (C - D - E - G - A)
    stepMs: 220,
    bass: [130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0],
    pluck: [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33],
  },
}

function playGrooveStep(groove: TensionGroove, stepIndex: number, urgent: boolean): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const pat = GROOVE_PATTERNS[groove]
    const i = stepIndex % pat.bass.length
    const shift = urgent ? 1.05946 : 1 // subtle +1 semitone tension lift in final seconds
    const bassFreq = pat.bass[i] ?? 0
    if (bassFreq > 0) {
      playTone(ctx, bassFreq * shift, 0, 0.16, 'triangle', urgent ? 0.075 : 0.055)
    }
    const pluckFreq = pat.pluck[i]
    if (pluckFreq) {
      playTone(ctx, pluckFreq * shift, 0, 0.1, 'sine', urgent ? 0.052 : 0.036)
    }
    // Crisp soft tick on off-beats
    if (i % 2 === 1) {
      playFilteredNoise(ctx, 0, 0.032, 'highpass', 3200, urgent ? 0.028 : 0.016)
    }
  } catch {
    // Graceful no-op
  }
}

let previewLoopTimer: number | null = null
let previewLoopStep = 0

export function startPreviewTensionLoop(groove: TensionGroove, enabled: boolean): void {
  stopPreviewTensionLoop()
  if (!enabled || typeof window === 'undefined') return
  const pat = GROOVE_PATTERNS[groove]
  previewLoopStep = 0
  playGrooveStep(groove, previewLoopStep++, false)
  previewLoopTimer = window.setInterval(() => {
    playGrooveStep(groove, previewLoopStep++, false)
  }, pat.stepMs)
}

export function stopPreviewTensionLoop(): void {
  if (previewLoopTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(previewLoopTimer)
  }
  previewLoopTimer = null
}

export function playPreviewSfx(sfx: SfxName, enabled: boolean, options?: { step?: number }): void {
  if (!enabled) return
  synth2dSfx(sfx, options)
}

export class AudioController {
  private readonly role: Role
  private readonly storageKey: string
  private readonly tensionStorageKey: string
  private muted: boolean
  private tensionEnabled: boolean
  private unlocked = false
  private lastJoinAt = 0
  private readonly playedEventIds = new Set<string>()
  private readonly cache = new Map<CueName, HTMLAudioElement>()
  private tensionTimer: number | null = null
  private tensionGroove: TensionGroove | null = null
  private tensionUrgent = false
  private tensionStep = 0

  constructor(role: Role) {
    this.role = role
    this.storageKey = `hcm202.audio.muted.${role}`
    this.tensionStorageKey = `hcm202.audio.tension.${role}`
    // PLAN §6: Phone audio defaults to muted so 50 phones don't echo in class; projector defaults unmuted once unlocked.
    const defaultMuted = role === 'player' || role === 'host'
    const defaultTension = role === 'screen'
    try {
      const saved = window.localStorage.getItem(this.storageKey)
      this.muted = saved !== null ? saved === '1' : defaultMuted
      const savedTension = window.localStorage.getItem(this.tensionStorageKey)
      this.tensionEnabled = savedTension !== null ? savedTension === '1' : defaultTension
    } catch {
      this.muted = defaultMuted
      this.tensionEnabled = defaultTension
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

  isTensionEnabled(): boolean {
    return this.tensionEnabled
  }

  setTensionEnabled(enabled: boolean): void {
    this.tensionEnabled = enabled
    try {
      window.localStorage.setItem(this.tensionStorageKey, enabled ? '1' : '0')
    } catch {
      // Ignore storage quota errors
    }
    if (!enabled) {
      this.stopTensionLoop()
    }
  }

  startTensionLoop(groove: TensionGroove, urgent = false): void {
    if (this.isMuted() || !this.tensionEnabled || this.role !== 'screen' || typeof window === 'undefined') {
      this.stopTensionLoop()
      return
    }
    if (this.tensionTimer !== null && this.tensionGroove === groove && this.tensionUrgent === urgent) {
      return
    }
    this.stopTensionLoop()
    this.tensionGroove = groove
    this.tensionUrgent = urgent
    this.tensionStep = 0
    const baseMs = GROOVE_PATTERNS[groove].stepMs
    const intervalMs = urgent ? Math.max(175, Math.round(baseMs * 0.84)) : baseMs
    playGrooveStep(groove, this.tensionStep++, urgent)
    this.tensionTimer = window.setInterval(() => {
      if (this.isMuted() || !this.tensionEnabled) {
        this.stopTensionLoop()
        return
      }
      playGrooveStep(groove, this.tensionStep++, urgent)
    }, intervalMs)
  }

  stopTensionLoop(): void {
    if (this.tensionTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.tensionTimer)
    }
    this.tensionTimer = null
    this.tensionGroove = null
    this.tensionUrgent = false
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted
    if (nextMuted) {
      this.stopTensionLoop()
    }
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
