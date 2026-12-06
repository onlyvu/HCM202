import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  BAMBOO_CONSTANTS,
  computeBambooX,
  type BambooPublicView,
  type CommandAck,
  type CouncilPublicView,
  type FlightPublicView,
  type PairsPublicView,
  type PlayerBambooRoundState,
  type PlayerCouncilRoundState,
  type PlayerFlightActionCommand,
  type PlayerFlightRoundState,
  type PlayerPairsRoundState,
} from '../../../../../packages/contracts/index.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { createCommandId } from '../../realtime/client.ts'
import { TimerBar } from '../../ui/TimerBar.tsx'
import type { AudioController } from '../../ui/AudioController.ts'
import { FlightCabinMap } from '../../ui/FlightCabinMap.tsx'
import { GameIcon } from '../../ui/GameIcons.tsx'
import { PeaceFlightCanvas, type PeaceFlightVisualMode } from '../../ui/PeaceFlightCanvas.tsx'
import { prefersReducedMotion, triggerElementShake, triggerFloatingPoints } from '../../ui/effects.ts'

// =============================================================================
// E1 · Ghép nhịp đoàn kết (Pairs Matching with Animated SVG Signal Wires, 30s)
// =============================================================================

export interface PairsGameViewProps {
  round: PairsPublicView
  initialState: PlayerPairsRoundState | null
  audio?: AudioController
  muted?: boolean
  onToggleAudio?: () => void
  onSendDraft: (payload: {
    roundId: string
    commandId: string
    draftVersion: number
    submit: boolean
    pairs: Record<string, string>
  }) => Promise<CommandAck<{ draftVersion: number; submitted: boolean }>>
}

const PAIR_BADGE_COLORS = ['#a91f2b', '#267653', '#b98236', '#2b4d8a'] as const

interface WireLine {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
}

export function PairsGameView({
  round,
  initialState,
  audio,
  muted,
  onToggleAudio,
  onSendDraft,
}: PairsGameViewProps) {
  const [pairs, setPairs] = useState<Record<string, string>>(() => initialState?.pairs ?? {})
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<boolean>(initialState?.submitted ?? false)
  const [saving, setSaving] = useState<boolean>(false)
  const [wires, setWires] = useState<WireLine[]>([])
  const draftVerRef = useRef<number>(initialState?.draftVersion ?? 0)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const leftBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const rightBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    if (initialState && initialState.draftVersion > draftVerRef.current) {
      draftVerRef.current = initialState.draftVersion
      setPairs(initialState.pairs)
      setSubmitted(initialState.submitted)
    } else if (initialState?.submitted) {
      setSubmitted(true)
    }
  }, [initialState])

  const computeWires = useCallback(() => {
    const board = boardRef.current
    if (!board) return
    const boardRect = board.getBoundingClientRect()
    const nextWires: WireLine[] = []
    round.leftItems.forEach((left, idx) => {
      const rightId = pairs[left.id]
      if (!rightId) return
      const lEl = leftBtnRefs.current[left.id]
      const rEl = rightBtnRefs.current[rightId]
      if (!lEl || !rEl) return
      const lRect = lEl.getBoundingClientRect()
      const rRect = rEl.getBoundingClientRect()
      // Only draw Bézier wires when columns are side-by-side
      if (rRect.left <= lRect.right - 6) return
      nextWires.push({
        id: `${left.id}-${rightId}`,
        x1: lRect.right - boardRect.left,
        y1: lRect.top - boardRect.top + lRect.height / 2,
        x2: rRect.left - boardRect.left,
        y2: rRect.top - boardRect.top + rRect.height / 2,
        color: PAIR_BADGE_COLORS[idx % PAIR_BADGE_COLORS.length]!,
      })
    })
    setWires(nextWires)
  }, [pairs, round.leftItems])

  useEffect(() => {
    computeWires()
    const onResize = () => computeWires()
    window.addEventListener('resize', onResize)
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && boardRef.current) {
      ro = new ResizeObserver(() => computeWires())
      ro.observe(boardRef.current)
    }
    return () => {
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
  }, [computeWires])

  const syncDraft = async (nextPairs: Record<string, string>, submitNow: boolean) => {
    draftVerRef.current += 1
    const ver = draftVerRef.current
    setSaving(true)
    try {
      const ack = await onSendDraft({
        roundId: round.roundId,
        commandId: createCommandId('pairs'),
        draftVersion: ver,
        submit: submitNow,
        pairs: nextPairs,
      })
      if (ack.ok && submitNow) {
        setSubmitted(true)
        audio?.playSfx('council_seal')
      } else if (ack.ok) {
        audio?.playSfx('tile_tap')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleLeftClick = (leftId: string) => {
    if (submitted) return
    if (pairs[leftId]) {
      const next = { ...pairs }
      delete next[leftId]
      setPairs(next)
      setSelectedLeft(leftId)
      void syncDraft(next, false)
      return
    }
    setSelectedLeft((prev) => (prev === leftId ? null : leftId))
  }

  const handleRightClick = (rightId: string) => {
    if (submitted) return
    const existingLeftForRight = Object.entries(pairs).find(([, rId]) => rId === rightId)?.[0]

    if (!selectedLeft) {
      if (existingLeftForRight) {
        const next = { ...pairs }
        delete next[existingLeftForRight]
        setPairs(next)
        void syncDraft(next, false)
      }
      return
    }

    const next = { ...pairs }
    if (existingLeftForRight) {
      delete next[existingLeftForRight]
    }
    next[selectedLeft] = rightId
    setPairs(next)
    setSelectedLeft(null)
    audio?.playSfx('wire_snap')
    void syncDraft(next, false)
  }

  const matchedCount = Object.keys(pairs).length
  const selectedLeftIndex = selectedLeft
    ? round.leftItems.findIndex((item) => item.id === selectedLeft)
    : -1

  return (
    <section className="screen" style={{ paddingTop: 20 }}>
      <div className="question-panel" style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div className="ui-row-between" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/assets/pairs.svg" alt="" style={{ width: 48, height: 48 }} />
            <div>
              <span className="eyebrow">MINIGAME TRANH TOP · SAU CHẶNG 1</span>
              <h2 style={{ margin: '4px 0 0' }}>{round.title}</h2>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {onToggleAudio && (
              <button
                type="button"
                className="sfx-quick-pill"
                aria-label="Chuyển đổi âm hiệu 2D"
                aria-pressed={!muted}
                onClick={onToggleAudio}
              >
                <GameIcon name={muted ? 'volume-off' : 'volume-on'} size={14} />
                <span>{muted ? 'Âm hiệu 2D: Tắt' : 'Âm hiệu 2D: Bật'}</span>
              </button>
            )}
            <span className={`ui-pill ${matchedCount === 4 ? 'ui-pill-green' : 'ui-pill-gold'}`}>
              Đã ghép {matchedCount}/4 cặp
            </span>
          </div>
        </div>

        <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />

        {!submitted && selectedLeftIndex >= 0 && (
          <div className="pairs-sticky-hint" role="status" aria-live="polite">
            <span>
              Đang chọn Tình huống #{selectedLeftIndex + 1} — hãy chạm vào đáp án tương ứng bên cột phải
            </span>
            <button
              type="button"
              onClick={() => setSelectedLeft(null)}
              style={{
                border: '1px solid rgba(255,248,233,0.4)',
                background: 'transparent',
                color: '#fff8e9',
                borderRadius: 6,
                padding: '3px 8px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Hủy
            </button>
          </div>
        )}

        <div className="pairs-board-wrap" ref={boardRef}>
          {wires.length > 0 && (
            <svg className="pairs-wires-svg" aria-hidden="true">
              {wires.map((w) => {
                const dx = Math.max(24, (w.x2 - w.x1) * 0.5)
                const d = `M ${w.x1} ${w.y1} C ${w.x1 + dx} ${w.y1}, ${w.x2 - dx} ${w.y2}, ${w.x2} ${w.y2}`
                return (
                  <g key={w.id}>
                    <path d={d} fill="none" stroke="#fffdf8" strokeWidth="6" strokeLinecap="round" />
                    <path d={d} fill="none" stroke={w.color} strokeWidth="3" strokeLinecap="round" />
                    <path
                      d={d}
                      fill="none"
                      stroke="#fff8d6"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      className="pairs-wire-pulse"
                    />
                    <circle cx={w.x1} cy={w.y1} r="4.5" fill={w.color} stroke="#fffdf8" strokeWidth="1.5" />
                    <circle cx={w.x2} cy={w.y2} r="4.5" fill={w.color} stroke="#fffdf8" strokeWidth="1.5" />
                  </g>
                )
              })}
            </svg>
          )}

          <div className="pairs-columns">
            <div className="pairs-col">
              <small className="pairs-col-label">1. CHỌN TÌNH HUỐNG (CỘT TRÁI)</small>
              {round.leftItems.map((left, idx) => {
                const matchedRight = pairs[left.id]
                const isSelected = selectedLeft === left.id
                const badgeColor = PAIR_BADGE_COLORS[idx % PAIR_BADGE_COLORS.length]!
                return (
                  <button
                    key={left.id}
                    ref={(el) => {
                      leftBtnRefs.current[left.id] = el
                    }}
                    type="button"
                    data-testid={`pair-left-${left.id}`}
                    className="answer"
                    disabled={submitted}
                    aria-pressed={isSelected}
                    onClick={() => handleLeftClick(left.id)}
                    style={{
                      borderColor: isSelected ? '#a91f2b' : matchedRight ? badgeColor : undefined,
                      background: isSelected ? '#fff3d6' : matchedRight ? '#faf6ed' : undefined,
                    }}
                  >
                    <span
                      className="letter"
                      style={{
                        background: isSelected ? '#a91f2b' : matchedRight ? badgeColor : undefined,
                        color: isSelected || matchedRight ? '#fff' : undefined,
                        borderColor: isSelected ? '#a91f2b' : matchedRight ? badgeColor : undefined,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', lineHeight: 1.45 }}>{left.text}</span>
                      {matchedRight && (
                        <span className={`pairs-chip pairs-chip-${idx % 4}`}>
                          ✓ Đã nối với mục {matchedRight} (chạm để đổi)
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="pairs-col">
              <small className="pairs-col-label">2. CHỌN ĐÁP ÁN TƯƠNG ỨNG (CỘT PHẢI)</small>
              {round.rightItems.map((right) => {
                const ownerEntry = Object.entries(pairs).find(([, rId]) => rId === right.id)
                const ownerLeftIdx = ownerEntry
                  ? round.leftItems.findIndex((l) => l.id === ownerEntry[0])
                  : -1
                const badgeColor =
                  ownerLeftIdx >= 0
                    ? PAIR_BADGE_COLORS[ownerLeftIdx % PAIR_BADGE_COLORS.length]!
                    : '#8a6330'
                return (
                  <button
                    key={right.id}
                    ref={(el) => {
                      rightBtnRefs.current[right.id] = el
                    }}
                    type="button"
                    data-testid={`pair-right-${right.id}`}
                    className="answer"
                    disabled={submitted}
                    onClick={() => handleRightClick(right.id)}
                    style={{
                      borderColor:
                        ownerLeftIdx >= 0 ? badgeColor : selectedLeft ? '#d6a83f' : undefined,
                      background: ownerLeftIdx >= 0 ? '#faf6ed' : undefined,
                    }}
                  >
                    <span
                      className="letter"
                      style={{
                        background: ownerLeftIdx >= 0 ? badgeColor : undefined,
                        color: ownerLeftIdx >= 0 ? '#fff' : undefined,
                        borderColor: ownerLeftIdx >= 0 ? badgeColor : undefined,
                      }}
                    >
                      {right.id}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', lineHeight: 1.45 }}>{right.text}</span>
                      {ownerLeftIdx >= 0 && (
                        <span className={`pairs-chip pairs-chip-${ownerLeftIdx % 4}`}>
                          Đang ghép với Tình huống #{ownerLeftIdx + 1}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          {submitted ? (
            <div className="feedback wait" style={{ marginTop: 0, flex: 1 }}>
              <strong>✓ Đã nộp bài Ghép nhịp đoàn kết!</strong>
              Đang chờ cả lớp hoàn tất để công bố đáp án và bảng hạng...
            </div>
          ) : (
            <>
              <button
                type="button"
                className="primary-btn"
                disabled={matchedCount === 0 || saving}
                onClick={() => void syncDraft(pairs, true)}
              >
                {saving ? 'ĐANG LƯU...' : `NỘP BÀI GHÉP CẶP (${matchedCount}/4) →`}
              </button>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                Bản nháp được đồng bộ tự động — nếu hết giờ hệ thống vẫn chấm các cặp đã ghép.
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

// =============================================================================
// E2 · Bàn tròn sứ giả (Diplomatic Council Scroll + Justification, 35s)
// =============================================================================

export interface CouncilGameViewProps {
  round: CouncilPublicView
  initialState: PlayerCouncilRoundState | null
  audio?: AudioController
  muted?: boolean
  onToggleAudio?: () => void
  onSendDraft: (payload: {
    roundId: string
    commandId: string
    draftVersion: number
    submit: boolean
    actionId: string | null
    reasonId: string | null
  }) => Promise<CommandAck<{ draftVersion: number; submitted: boolean }>>
}

export function CouncilGameView({
  round,
  initialState,
  audio,
  muted,
  onToggleAudio,
  onSendDraft,
}: CouncilGameViewProps) {
  const [actionId, setActionId] = useState<string | null>(initialState?.actionId ?? null)
  const [reasonId, setReasonId] = useState<string | null>(initialState?.reasonId ?? null)
  const [submitted, setSubmitted] = useState<boolean>(initialState?.submitted ?? false)
  const [saving, setSaving] = useState<boolean>(false)
  const draftVerRef = useRef<number>(initialState?.draftVersion ?? 0)

  useEffect(() => {
    if (initialState && initialState.draftVersion > draftVerRef.current) {
      draftVerRef.current = initialState.draftVersion
      setActionId(initialState.actionId)
      setReasonId(initialState.reasonId)
      setSubmitted(initialState.submitted)
    } else if (initialState?.submitted) {
      setSubmitted(true)
    }
  }, [initialState])

  const syncCouncil = async (
    nextAction: string | null,
    nextReason: string | null,
    submitNow: boolean,
  ) => {
    draftVerRef.current += 1
    const ver = draftVerRef.current
    setSaving(true)
    try {
      const ack = await onSendDraft({
        roundId: round.roundId,
        commandId: createCommandId('council'),
        draftVersion: ver,
        submit: submitNow,
        actionId: nextAction,
        reasonId: nextReason,
      })
      if (ack.ok && submitNow) {
        setSubmitted(true)
        audio?.playSfx('council_seal')
      } else if (ack.ok) {
        audio?.playSfx('tile_tap')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="screen" style={{ paddingTop: 20 }}>
      <div className="question-panel" style={{ maxWidth: 980, margin: '0 auto' }}>
        <div className="ui-row-between" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/assets/council.svg" alt="" style={{ width: 48, height: 48 }} />
            <div>
              <span className="eyebrow">MINIGAME TRANH TOP · SAU CHẶNG 3</span>
              <h2 style={{ margin: '4px 0 0' }}>{round.title}</h2>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {onToggleAudio && (
              <button
                type="button"
                className="sfx-quick-pill"
                aria-label="Chuyển đổi âm hiệu 2D"
                aria-pressed={!muted}
                onClick={onToggleAudio}
              >
                <GameIcon name={muted ? 'volume-off' : 'volume-on'} size={14} />
                <span>{muted ? 'Âm hiệu 2D: Tắt' : 'Âm hiệu 2D: Bật'}</span>
              </button>
            )}
            <span className={`ui-pill ${actionId ? 'ui-pill-green' : 'ui-pill-neutral'}`}>
              {actionId ? `✓ Bước 1: ${actionId}` : 'Bước 1: Chưa chọn'}
            </span>
            <span className={`ui-pill ${reasonId ? 'ui-pill-green' : 'ui-pill-neutral'}`}>
              {reasonId ? `✓ Bước 2: ${reasonId}` : 'Bước 2: Chưa chọn'}
            </span>
          </div>
        </div>

        <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />

        <div className="council-scroll-card">
          <div className="council-scroll-head">
            <GameIcon name="scroll" size={15} />
            <span>Hồ sơ tình huống hợp tác quốc tế</span>
          </div>
          <p>{round.scenario}</p>
        </div>

        <div className="prep-grid">
          <div className="pairs-col">
            <small className="pairs-col-label">BƯỚC 1 · CHỌN HÀNH ĐỘNG CỦA SỨ GIẢ (+60 ĐIỂM)</small>
            {round.actions.map((act) => {
              const active = actionId === act.id
              return (
                <button
                  key={act.id}
                  type="button"
                  data-testid={`council-action-${act.id}`}
                  className={`answer${active ? ' submitted' : ''}`}
                  disabled={submitted}
                  aria-pressed={active}
                  onClick={() => {
                    setActionId(act.id)
                    void syncCouncil(act.id, reasonId, false)
                  }}
                >
                  <span className="letter">{act.id}</span>
                  <span style={{ flex: 1, minWidth: 0, lineHeight: 1.45 }}>{act.text}</span>
                </button>
              )
            })}
          </div>

          <div className="pairs-col">
            <small className="pairs-col-label">BƯỚC 2 · CHỌN LÝ GIẢI NGUYÊN TẮC (+40 ĐIỂM)</small>
            {round.reasons.map((rsn) => {
              const active = reasonId === rsn.id
              return (
                <button
                  key={rsn.id}
                  type="button"
                  data-testid={`council-reason-${rsn.id}`}
                  className={`answer${active ? ' council-reason-active' : ''}`}
                  disabled={submitted}
                  aria-pressed={active}
                  onClick={() => {
                    setReasonId(rsn.id)
                    void syncCouncil(actionId, rsn.id, false)
                  }}
                >
                  <span className="letter">{rsn.id}</span>
                  <span style={{ flex: 1, minWidth: 0, lineHeight: 1.45 }}>{rsn.text}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          {submitted ? (
            <div className="feedback wait" style={{ marginTop: 0 }}>
              <strong>✓ Đã gửi quyết định lên Bàn tròn sứ giả!</strong>
              Chờ cả lớp nộp bài để xem kết quả biểu quyết và công bố cách xử lý.
            </div>
          ) : (
            <button
              type="button"
              className="primary-btn"
              disabled={!actionId || saving}
              onClick={() => void syncCouncil(actionId, reasonId, true)}
            >
              {saving ? 'ĐANG GỬI...' : 'NỘP QUYẾT ĐỊNH & LÝ GIẢI →'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

// =============================================================================
// E3 · Trồng tre hòa bình (Enhanced 2D Illustrated 6-Segment Bamboo Canvas, 60s)
// =============================================================================

export interface BambooGameViewProps {
  round: BambooPublicView
  ranked: boolean
  initialState: PlayerBambooRoundState | null
  competingCount: number
  audio?: AudioController
  onDropSegment: (payload: {
    roundId: string
    segmentNo: number
    commandId: string
  }) => Promise<
    CommandAck<{
      segmentNo: number
      x: number
      deviationPx: number
      techPoints: number
      totalTechPoints: number
      completed: boolean
      nextAllowedDropAt: number
    }>
  >
}

interface ImpactParticle {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  life: number
  size: number
}

interface ShockwaveRing {
  x: number
  y: number
  radius: number
  alpha: number
  color: string
}

export function BambooGameView({
  round,
  ranked,
  initialState,
  competingCount,
  audio,
  onDropSegment,
}: BambooGameViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [drops, setDrops] = useState<
    Array<{ segmentNo: number; x: number; techPoints: number; droppedAt: number }>
  >(() => initialState?.drops ?? [])
  const [statusMsg, setStatusMsg] = useState<string>('Canh cho thẳng gốc (vạch đứt) rồi thả!')
  const [dropping, setDropping] = useState<boolean>(false)
  const [calibration, setCalibration] = useState<string | null>(null)
  const lastFrame = useRef<{ segmentNo: number; x: number } | null>(null)
  const particlesRef = useRef<ImpactParticle[]>([])
  const shockwavesRef = useRef<ShockwaveRing[]>([])

  const fallingAnimRef = useRef<{
    active: boolean
    x: number
    y: number
    vy: number
    targetY: number
  }>({ active: false, x: 180, y: BAMBOO_CONSTANTS.top, vy: 0, targetY: 396 })

  useEffect(() => {
    if (initialState && initialState.drops.length > drops.length) {
      setDrops(initialState.drops)
    }
  }, [initialState, drops.length])

  const totalTech = drops.reduce((acc, d) => acc + d.techPoints, 0)
  const convertedPreview = Math.round(totalTech / 6)
  const isCompleted = drops.length >= BAMBOO_CONSTANTS.segments

  const spawnBurst = (cx: number, cy: number, perfect: boolean) => {
    if (prefersReducedMotion()) return
    shockwavesRef.current.push({
      x: cx,
      y: cy,
      radius: 10,
      alpha: 0.9,
      color: perfect ? '#f5c95d' : '#4cb372',
    })
    const count = perfect ? 14 : 7
    const palette = perfect ? ['#f3c65e', '#4cb372', '#ffe69c'] : ['#6fc08a', '#9c6e4b']
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * Math.random()
      const speed = 1.6 + Math.random() * 2.8
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 34,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        color: palette[i % palette.length]!,
        life: 28 + Math.random() * 16,
        size: 3 + Math.random() * 3.5,
      })
    }
  }

  const triggerDrop = useCallback(async () => {
    if (isCompleted || dropping || fallingAnimRef.current.active) return
    const nextSegNo = drops.length + 1
    const segSpec = round.schedule[nextSegNo - 1]
    if (!segSpec) return

    const elapsedNow = Math.max(0, globalServerClock.now() - round.opensAt)
    const visualX =
      lastFrame.current?.segmentNo === nextSegNo
        ? lastFrame.current.x
        : computeBambooX(segSpec, elapsedNow)
    const targetY = BAMBOO_CONSTANTS.ground - nextSegNo * BAMBOO_CONSTANTS.segHeight
    fallingAnimRef.current = {
      active: true,
      x: visualX,
      y: BAMBOO_CONSTANTS.top,
      vy: 4,
      targetY,
    }
    setDropping(true)

    try {
      const sentAt = performance.now()
      const ack = await onDropSegment({
        roundId: round.roundId,
        segmentNo: nextSegNo,
        commandId: createCommandId(`bam-${nextSegNo}`),
      })
      if (ack.ok && ack.data) {
        const d = ack.data
        if (!ranked) {
          const delta = Math.abs(visualX - d.x).toFixed(1)
          const latency = Math.round(performance.now() - sentAt)
          setCalibration(
            `Đốt ${d.segmentNo} · Lệch hình và server ${delta} px · Xác nhận ${latency} ms`,
          )
        }
        audio?.play('bamboo')
        audio?.playSfx('bamboo_note', { step: d.segmentNo })
        if (d.techPoints === 100) {
          audio?.playSfx('bamboo_perfect')
        }
        spawnBurst(d.x, BAMBOO_CONSTANTS.ground - (d.segmentNo - 1) * BAMBOO_CONSTANTS.segHeight, d.techPoints >= 90)
        setDrops((prev) => {
          if (prev.some((item) => item.segmentNo === d.segmentNo)) return prev
          return [
            ...prev,
            {
              segmentNo: d.segmentNo,
              x: d.x,
              techPoints: d.techPoints,
              droppedAt: ack.serverTime,
            },
          ]
        })
        const msg =
          d.techPoints === 100
            ? 'Hoàn hảo! +100 điểm kỹ thuật'
            : d.techPoints > 0
              ? `Lệch ${Math.round(d.deviationPx)}px · +${d.techPoints} điểm kỹ thuật`
              : 'Lệch quá xa tâm! +0 điểm'
        setStatusMsg(d.completed ? `${msg} · Cây tre của bạn đã mọc cao!` : msg)
        triggerFloatingPoints(d.techPoints > 0 ? `+${d.techPoints}` : '+0', d.techPoints === 0)
      } else if (ack.message) {
        setStatusMsg(ack.message)
      }
    } finally {
      window.setTimeout(() => {
        fallingAnimRef.current.active = false
        setDropping(false)
      }, BAMBOO_CONSTANTS.fallCooldownMs)
    }
  }, [isCompleted, dropping, drops.length, round, onDropSegment, audio, ranked])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isCompleted) {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA') return
        e.preventDefault()
        void triggerDrop()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isCompleted, triggerDrop])

  useEffect(() => {
    let rafId = 0
    const reduced = prefersReducedMotion()

    const draw = (nowMs: number) => {
      const canvas = canvasRef.current
      const g = canvas?.getContext('2d')
      if (g) {
        const { canvasWidth: W, canvasHeight: H, cx, ground, segWidth, segHeight, top } =
          BAMBOO_CONSTANTS
        const t = reduced ? 0 : nowMs / 1000

        // Illustrated sky & warm sun
        const sky = g.createLinearGradient(0, 0, 0, H)
        sky.addColorStop(0, '#e3f3e6')
        sky.addColorStop(0.65, '#fff9eb')
        sky.addColorStop(1, '#f5ebd6')
        g.fillStyle = sky
        g.fillRect(0, 0, W, H)

        // Subtle drifting clouds
        const cloudX = ((70 + t * 11) % (W + 100)) - 50
        g.fillStyle = 'rgba(255, 253, 248, 0.85)'
        g.beginPath()
        g.arc(cloudX, 74, 15, 0, Math.PI * 2)
        g.arc(cloudX + 18, 70, 18, 0, Math.PI * 2)
        g.arc(cloudX + 36, 74, 14, 0, Math.PI * 2)
        g.fill()

        // Distant soft hill
        g.fillStyle = '#cbe0ca'
        g.beginPath()
        g.moveTo(0, ground - 26)
        g.quadraticCurveTo(110, ground - 78, 220, ground - 40)
        g.quadraticCurveTo(300, ground - 64, W, ground - 28)
        g.lineTo(W, ground)
        g.lineTo(0, ground)
        g.closePath()
        g.fill()

        // Compute live moving X early so center guide can react to perfect alignment
        let liveX: number | null = null
        if (!isCompleted && !fallingAnimRef.current.active) {
          const nextSpec = round.schedule[drops.length]
          if (nextSpec) {
            const elapsed = Math.max(0, globalServerClock.now() - round.opensAt)
            liveX = computeBambooX(nextSpec, elapsed)
            lastFrame.current = { segmentNo: drops.length + 1, x: liveX }
          }
        }

        const inSweetSpot = liveX !== null && Math.abs(liveX - cx) <= 6
        if (inSweetSpot) {
          g.fillStyle = 'rgba(243, 198, 94, 0.24)'
          g.fillRect(cx - 12, 0, 24, ground)
        }

        // Center alignment dashed guide
        g.strokeStyle = inSweetSpot ? '#267653' : '#a91f2b88'
        g.lineWidth = inSweetSpot ? 2.5 : 1.5
        g.setLineDash([6, 6])
        g.beginPath()
        g.moveTo(cx, 0)
        g.lineTo(cx, ground)
        g.stroke()
        g.setLineDash([])
        g.lineWidth = 1

        // Rich soil & grass tufts
        g.fillStyle = '#8a5a3b'
        g.fillRect(0, ground, W, 40)
        g.fillStyle = '#5f8f43'
        g.fillRect(0, ground, W, 9)
        g.fillStyle = '#7bb055'
        g.fillRect(0, ground, W, 3)

        const drawSeg = (x: number, y: number, idx: number, highlight = false) => {
          const left = x - segWidth / 2
          const bodyH = segHeight - 2
          const grad = g.createLinearGradient(left, y, left + segWidth, y)
          grad.addColorStop(0, '#276b43')
          grad.addColorStop(0.28, '#46a868')
          grad.addColorStop(0.55, '#6ec58a')
          grad.addColorStop(1, '#266941')
          g.fillStyle = grad
          g.fillRect(left, y, segWidth, bodyH)

          // Crisp highlight specular line
          g.fillStyle = highlight ? 'rgba(255, 246, 194, 0.72)' : 'rgba(255, 255, 255, 0.26)'
          g.fillRect(left + 10, y + 2, 7, bodyH - 8)

          // Bamboo node collar
          g.fillStyle = '#1e5435'
          g.fillRect(left - 3, y + segHeight - 9, segWidth + 6, 7)
          g.fillStyle = '#89d4a0'
          g.fillRect(left - 2, y + segHeight - 9, segWidth + 4, 2)

          // Small decorative side leaf on placed segments
          if (idx >= 2) {
            const dir = idx % 2 === 0 ? 1 : -1
            g.save()
            g.translate(x + dir * (segWidth / 2), y + 8)
            g.rotate(dir * 0.45)
            g.fillStyle = '#48aa69'
            g.beginPath()
            g.ellipse(dir * 10, 0, 11, 4, 0, 0, Math.PI * 2)
            g.fill()
            g.restore()
          }
        }

        for (const d of drops) {
          drawSeg(d.x, ground - d.segmentNo * segHeight, d.segmentNo)
        }

        if (!isCompleted) {
          const anim = fallingAnimRef.current
          if (anim.active) {
            anim.vy += 1.4
            anim.y = Math.min(anim.targetY, anim.y + anim.vy)
            drawSeg(anim.x, anim.y, drops.length + 1)
          } else if (liveX !== null) {
            drawSeg(liveX, top, drops.length + 1, inSweetSpot)
          }
        } else if (drops.length > 0) {
          const topDrop = drops[drops.length - 1]!
          const topY = ground - drops.length * segHeight
          g.fillStyle = '#4aa96a'
          const leaves: ReadonlyArray<[number, number, number]> = [
            [-30, -8, -0.5],
            [30, -10, 0.5],
            [0, -26, 0],
          ]
          for (const [dx, dy, rot] of leaves) {
            g.save()
            g.translate(topDrop.x + dx, topY + dy)
            g.rotate(rot)
            g.beginPath()
            g.ellipse(0, 0, 10, 28, 0, 0, Math.PI * 2)
            g.fill()
            g.restore()
          }
        }

        // Expanding golden shockwave rings on bamboo impact
        const nextWaves: ShockwaveRing[] = []
        for (const w of shockwavesRef.current) {
          w.radius += 2.8
          w.alpha -= 0.045
          if (w.alpha > 0) {
            nextWaves.push(w)
            g.save()
            g.globalAlpha = w.alpha
            g.strokeStyle = w.color
            g.lineWidth = 3
            g.beginPath()
            g.ellipse(w.x, w.y, w.radius, w.radius * 0.42, 0, 0, Math.PI * 2)
            g.stroke()
            g.restore()
          }
        }
        shockwavesRef.current = nextWaves

        // Impact burst particles
        const nextParticles: ImpactParticle[] = []
        for (const p of particlesRef.current) {
          p.life -= 1
          if (p.life <= 0) continue
          p.x += p.vx
          p.y += p.vy
          p.vy += 0.14
          g.save()
          g.globalAlpha = Math.min(1, p.life / 20)
          g.fillStyle = p.color
          g.beginPath()
          g.ellipse(p.x, p.y, p.size, p.size * 0.55, p.vx, 0, Math.PI * 2)
          g.fill()
          g.restore()
          nextParticles.push(p)
        }
        particlesRef.current = nextParticles
      }
      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [drops, isCompleted, round])

  return (
    <section id="bambooScreen" className="screen bamboo-screen" style={{ paddingTop: 20 }}>
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            TRỒNG TRE HÒA BÌNH{ranked ? ' · CHUNG KẾT TRANH TOP' : ' · LUYỆN TẬP'}
          </span>
          <h2>Cây tre Việt Nam</h2>
        </div>
        <p>{round.instructions}</p>
      </div>

      <div style={{ maxWidth: 680, margin: '0 auto 14px' }}>
        <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />
      </div>

      <div className="bamboo-wrap" id="bambooGame">
        <canvas
          id="bambooCanvas"
          ref={canvasRef}
          width={360}
          height={480}
          onPointerDown={() => void triggerDrop()}
        />
        <div className="bamboo-side">
          {!isCompleted ? (
            <>
              <button
                id="bambooDrop"
                type="button"
                className="primary-btn"
                disabled={dropping}
                onClick={() => void triggerDrop()}
                style={{ width: '100%', padding: '15px 20px', fontSize: 13 }}
              >
                {dropping ? 'ĐỐT TRE ĐANG RƠI...' : 'THẢ ĐỐT TRE ↓'}
              </button>
              <div className="desktop-kbd-hint" aria-hidden="true">
                Mẹo máy tính: nhấn phím <kbd>Space</kbd> hoặc bấm vào khung tre để thả nhanh
              </div>
            </>
          ) : (
            <div className="feedback ok" style={{ marginTop: 0 }}>
              <strong className="ui-inline-icon-text">
                <GameIcon name="bamboo" size={16} />
                <span>Bạn đã hoàn thành cây tre!</span>
              </strong>
              Đang chờ rừng tre của cả lớp hoàn tất để mở bục vinh danh...
            </div>
          )}

          <div id="bambooMsg" className="b-msg" aria-live="polite">
            {statusMsg}
          </div>

          <div className="bamboo-stats-grid">
            <div className="b-stat">
              <small>ĐỐT TRE ĐÃ XẾP</small>
              <b id="bambooCount">{drops.length}/6</b>
            </div>
            <div className="b-stat">
              <small>ĐIỂM KỸ THUẬT (600)</small>
              <b id="bambooScore">{totalTech}</b>
            </div>
            {ranked ? (
              <div className="b-stat">
                <small>QUY ĐỔI (TỐI ĐA 100)</small>
                <b>+{convertedPreview}</b>
              </div>
            ) : (
              <div className="b-stat" style={{ gridColumn: '1 / -1' }}>
                <small>VÒNG LUYỆN TẬP</small>
                <span style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginTop: 4 }}>
                  Điểm kỹ thuật dùng để kiểm tra độ trễ. Tổng điểm thi đấu giữ nguyên.
                </span>
                {calibration && (
                  <span
                    data-testid="bamboo-calibration"
                    style={{
                      display: 'block',
                      marginTop: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--deep)',
                    }}
                  >
                    {calibration}
                  </span>
                )}
              </div>
            )}
            <div className="b-stat">
              <small>RỪNG TRE CỦA LỚP</small>
              <b style={{ color: 'var(--green)' }}>
                {round.completedTreesCount}/{competingCount} cây
              </b>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// =============================================================================
// E4 · Chuyến bay Hòa bình · Truy tìm Gián điệp (Stage 2 Minigame, 75s)
// =============================================================================

export type FlightActionAckData = {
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
}

export interface FlightGameViewProps {
  round: FlightPublicView
  initialState: PlayerFlightRoundState | null
  audio: AudioController
  muted?: boolean
  onToggleAudio?: () => void
  onSendAction: (
    payload: Omit<PlayerFlightActionCommand, 'roomId'>,
  ) => Promise<CommandAck<FlightActionAckData>>
}

export function FlightGameView({
  round,
  initialState,
  audio,
  muted,
  onToggleAudio,
  onSendAction,
}: FlightGameViewProps) {
  const [unscrambleOrder, setUnscrambleOrder] = useState<string[]>(
    () => initialState?.unscrambleOrder ?? [],
  )
  const [clue1Unlocked, setClue1Unlocked] = useState<boolean>(
    () => initialState?.clue1Unlocked ?? false,
  )
  const [unlockedClue1, setUnlockedClue1] = useState<string | null>(
    () => initialState?.unlockedClue1 ?? null,
  )
  const [lockedWrongQuiz, setLockedWrongQuiz] = useState<number[]>(
    () => initialState?.lockedWrongQuizOptions ?? [],
  )
  const [clue2Unlocked, setClue2Unlocked] = useState<boolean>(
    () => initialState?.clue2Unlocked ?? false,
  )
  const [unlockedClue2, setUnlockedClue2] = useState<string | null>(
    () => initialState?.unlockedClue2 ?? null,
  )
  const [suspectIds, setSuspectIds] = useState<string[]>(() => initialState?.suspectIds ?? [])
  const [submitted, setSubmitted] = useState<boolean>(() => initialState?.submitted ?? false)
  const [busy, setBusy] = useState<boolean>(false)
  const [statusMsg, setStatusMsg] = useState<string>('')
  const [statusTone, setStatusTone] = useState<'info' | 'ok' | 'err'>('info')
  const [highlightedClueIdx, setHighlightedClueIdx] = useState<1 | 2 | null>(null)
  const [flightAlert, setFlightAlert] = useState<boolean>(false)
  const puzzleBoxRef = useRef<HTMLDivElement | null>(null)
  const cabinWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    audio.playSfx('cabin_chime', { eventId: `open-${round.roundId}` })
  }, [audio, round.roundId])

  useEffect(() => {
    if (!initialState) return
    if (initialState.clue1Unlocked) {
      setClue1Unlocked(true)
      setUnlockedClue1(initialState.unlockedClue1)
    }
    if (initialState.clue2Unlocked) {
      setClue2Unlocked(true)
      setUnlockedClue2(initialState.unlockedClue2)
    }
    if (initialState.lockedWrongQuizOptions.length > 0) {
      setLockedWrongQuiz((prev) =>
        Array.from(new Set([...prev, ...initialState.lockedWrongQuizOptions])),
      )
    }
    if (initialState.submitted) {
      setSubmitted(true)
      setSuspectIds(initialState.suspectIds)
    } else if (initialState.suspectIds.length > 0 && suspectIds.length === 0) {
      setSuspectIds(initialState.suspectIds)
    }
  }, [initialState, suspectIds.length])

  const tokenById = new Map(round.unscrambleTokens.map((t) => [t.id, t.text]))
  const currentStep: 1 | 2 | 3 = clue1Unlocked ? (clue2Unlocked ? 3 : 2) : 1

  const skyMode: PeaceFlightVisualMode = flightAlert
    ? 'turbulence'
    : clue2Unlocked
      ? 'radar_2'
      : clue1Unlocked
        ? 'radar_1'
        : 'cruise'

  const applyAck = (ack: CommandAck<FlightActionAckData>) => {
    if (!ack.ok) {
      setStatusTone('err')
      setStatusMsg(ack.message ?? 'Không thể thực hiện thao tác lúc này.')
      audio.playSfx('wrong_thud')
      triggerElementShake(puzzleBoxRef.current)
      return
    }
    const d = ack.data
    if (!d) return
    setClue1Unlocked(d.clue1Unlocked)
    setUnlockedClue1(d.unlockedClue1)
    setLockedWrongQuiz(d.lockedWrongQuizOptions)
    setClue2Unlocked(d.clue2Unlocked)
    setUnlockedClue2(d.unlockedClue2)
    setSuspectIds(d.suspectIds)
    setSubmitted(d.submitted)
    if (d.feedback) {
      setStatusMsg(d.feedback)
      setStatusTone(d.stepSolved === false ? 'err' : 'ok')
    }
    if (d.stepSolved === true) {
      setFlightAlert(false)
      if (d.submitted) {
        audio.playSfx('mission_clear')
      } else {
        audio.playSfx('clue_unlock')
      }
      audio.play('correct')
    } else if (d.stepSolved === false) {
      setFlightAlert(true)
      audio.playSfx('turbulence')
      audio.play('wrong')
      triggerElementShake(puzzleBoxRef.current)
      window.setTimeout(() => setFlightAlert(false), 1400)
    }
  }

  const handleToggleWord = (id: string) => {
    if (clue1Unlocked || submitted || busy) return
    const removing = unscrambleOrder.includes(id)
    audio.playSfx(removing ? 'tile_pop' : 'tile_tap')
    setUnscrambleOrder((prev) => (removing ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleCheckUnscramble = async () => {
    if (busy || clue1Unlocked || unscrambleOrder.length !== round.unscrambleTokens.length) return
    setBusy(true)
    try {
      const ack = await onSendAction({
        roundId: round.roundId,
        commandId: createCommandId('flight-u'),
        action: 'solve_unscramble',
        wordIds: unscrambleOrder,
      })
      applyAck(ack)
    } catch {
      setStatusTone('err')
      setStatusMsg('Mạng đang chập chờn, vui lòng bấm kiểm tra lại.')
    } finally {
      setBusy(false)
    }
  }

  const handleAnswerQuiz = async (optionIndex: number) => {
    if (busy || !clue1Unlocked || clue2Unlocked || lockedWrongQuiz.includes(optionIndex)) return
    setBusy(true)
    try {
      const ack = await onSendAction({
        roundId: round.roundId,
        commandId: createCommandId('flight-q'),
        action: 'solve_quiz',
        optionIndex,
      })
      applyAck(ack)
    } catch {
      setStatusTone('err')
      setStatusMsg('Không gửi được câu trả lời, vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleSuspect = async (passengerId: string) => {
    if (busy || submitted) return
    const removing = suspectIds.includes(passengerId)
    audio.playSfx(removing ? 'tile_pop' : 'suspect_lock')
    const next = removing
      ? suspectIds.filter((id) => id !== passengerId)
      : suspectIds.length >= 2
        ? [suspectIds[1]!, passengerId]
        : [...suspectIds, passengerId]
    setSuspectIds(next)
    try {
      const ack = await onSendAction({
        roundId: round.roundId,
        commandId: createCommandId('flight-s'),
        action: 'save_suspects',
        suspectIds: next,
        submit: false,
      })
      if (ack.ok && ack.data) {
        setSuspectIds(ack.data.suspectIds)
      }
    } catch {
      // Keep local selection; final submit syncs again
    }
  }

  const handleSubmitAccusation = async () => {
    if (busy || submitted || !clue1Unlocked || !clue2Unlocked || suspectIds.length !== 2) return
    setBusy(true)
    try {
      const ack = await onSendAction({
        roundId: round.roundId,
        commandId: createCommandId('flight-accuse'),
        action: 'save_suspects',
        suspectIds,
        submit: true,
      })
      applyAck(ack)
    } catch {
      setStatusTone('err')
      setStatusMsg('Không thể gửi hồ sơ chốt gián điệp, hãy thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const handleScanClue = (idx: 1 | 2) => {
    audio.playSfx('radar_ping')
    setHighlightedClueIdx((cur) => (cur === idx ? null : idx))
    cabinWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const activeHighlightText =
    highlightedClueIdx === 1
      ? unlockedClue1
      : highlightedClueIdx === 2
        ? unlockedClue2
        : null

  const selectedNames = suspectIds
    .map((id) => {
      const p = round.passengers.find((x) => x.passengerId === id)
      return p ? `${p.seatCode} · ${p.displayName}` : id
    })
    .join(' và ')

  return (
    <section className="screen quiz-screen">
      <div className="flight-shell">
        <div className="question-panel flight-clean-panel">
          <div className="flight-mission-head">
            <div>
              <h2 className="display-section-title" style={{ margin: 0 }}>
                {round.title}
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {onToggleAudio && (
                <button
                  type="button"
                  className="sfx-quick-pill"
                  aria-label="Chuyển đổi âm hiệu 2D"
                  aria-pressed={!muted}
                  onClick={onToggleAudio}
                >
                  <GameIcon name={muted ? 'volume-off' : 'volume-on'} size={14} />
                  <span>{muted ? 'Âm hiệu 2D: Tắt' : 'Âm hiệu 2D: Bật'}</span>
                </button>
              )}
              <span className="ui-pill ui-pill-red">Bước {currentStep}/3</span>
            </div>
          </div>

          <PeaceFlightCanvas
            mode={skyMode}
            passengerCount={round.passengers.length}
            compact
          />

          <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />

          {/* Clean 3-Step Progress Strip */}
          <div className="flight-stepper" aria-label="Tiến độ điều tra">
            <div
              className={`flight-step-pill${clue1Unlocked ? ' is-done' : currentStep === 1 ? ' is-active' : ''}`}
            >
              <span className="flight-step-num">{clue1Unlocked ? '✓' : '1'}</span>
              <span>Ghép câu</span>
            </div>
            <div
              className={`flight-step-pill${clue2Unlocked ? ' is-done' : currentStep === 2 ? ' is-active' : ''}`}
            >
              <span className="flight-step-num">{clue2Unlocked ? '✓' : '2'}</span>
              <span>Hỏi đáp</span>
            </div>
            <div
              className={`flight-step-pill${submitted ? ' is-done' : currentStep === 3 ? ' is-active' : ''}`}
            >
              <span className="flight-step-num">{submitted ? '✓' : '3'}</span>
              <span>Chọn 2 gián điệp ({suspectIds.length}/2)</span>
            </div>
          </div>

          {/* Unlocked Clues (Progressive: show unlocked clues cleanly, minimal chrome) */}
          {(clue1Unlocked || clue2Unlocked) && (
            <div className="flight-clues-dock" aria-label="Hồ sơ manh mối đã thu thập">
              {clue1Unlocked && unlockedClue1 && (
                <div
                  className={`flight-clue-card is-unlocked${highlightedClueIdx === 1 ? ' is-scanning' : ''}`}
                  data-testid="flight-clue-1"
                >
                  <div className="flight-clue-head-row">
                    <span className="flight-clue-title">MẬT BÁO #1</span>
                    {clue2Unlocked && !submitted && (
                      <button
                        type="button"
                        className="flight-scan-btn"
                        aria-pressed={highlightedClueIdx === 1}
                        onClick={() => handleScanClue(1)}
                      >
                        <GameIcon name="radar" size={12} />
                        {highlightedClueIdx === 1 ? 'Đang soi' : 'Soi khoang'}
                      </button>
                    )}
                  </div>
                  <div>{unlockedClue1}</div>
                </div>
              )}

              {clue2Unlocked && unlockedClue2 && (
                <div
                  className={`flight-clue-card is-unlocked${highlightedClueIdx === 2 ? ' is-scanning' : ''}`}
                  data-testid="flight-clue-2"
                >
                  <div className="flight-clue-head-row">
                    <span className="flight-clue-title">MẬT BÁO #2</span>
                    {!submitted && (
                      <button
                        type="button"
                        className="flight-scan-btn"
                        aria-pressed={highlightedClueIdx === 2}
                        onClick={() => handleScanClue(2)}
                      >
                        <GameIcon name="radar" size={12} />
                        {highlightedClueIdx === 2 ? 'Đang soi' : 'Soi khoang'}
                      </button>
                    )}
                  </div>
                  <div>{unlockedClue2}</div>
                </div>
              )}
            </div>
          )}

          {/* Atomic live feedback region */}
          {statusMsg && (
            <div
              role="status"
              aria-atomic="true"
              className={`feedback ${statusTone === 'err' ? 'err' : statusTone === 'ok' ? 'ok' : ''}`}
              style={{ marginTop: 0, marginBottom: 14 }}
            >
              {statusMsg}
            </div>
          )}

          {/* STEP 1 -> Clean Duolingo-style Word-Tile Unscrambler */}
          {!clue1Unlocked && !submitted && (
            <div className="flight-puzzle-box" ref={puzzleBoxRef} data-testid="flight-challenge-1">
              <h3 className="display-card-heading">GHÉP CÂU MỞ MẬT BÁO #1</h3>

              <div
                className="flight-word-tray"
                data-testid="flight-word-tray"
                aria-label="Khay câu đang ghép"
              >
                {unscrambleOrder.length === 0 ? (
                  <span style={{ fontSize: 13.5, color: 'var(--muted)' }}>
                    Chạm {round.unscrambleTokens.length} thẻ bên dưới theo đúng thứ tự câu...
                  </span>
                ) : (
                  unscrambleOrder.map((id, idx) => (
                    <button
                      key={`placed-${id}`}
                      type="button"
                      className="flight-word-tile is-placed"
                      onClick={() => handleToggleWord(id)}
                    >
                      <span style={{ fontSize: 11, opacity: 0.65 }}>{idx + 1}.</span>
                      <span>{tokenById.get(id) ?? id}</span>
                    </button>
                  ))
                )}
              </div>

              <div className="flight-word-bank" aria-label="Kho cụm từ bị xáo trộn">
                {round.unscrambleTokens.map((tok) => {
                  const used = unscrambleOrder.includes(tok.id)
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      data-testid={`flight-word-${tok.id}`}
                      className={`flight-word-tile${used ? ' is-used' : ''}`}
                      disabled={used || busy}
                      onClick={() => handleToggleWord(tok.id)}
                    >
                      {tok.text}
                    </button>
                  )
                })}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  data-testid="flight-check-unscramble-btn"
                  className="crimson-cta-btn"
                  style={{ width: 'auto', padding: '11px 22px' }}
                  disabled={busy || unscrambleOrder.length !== round.unscrambleTokens.length}
                  onClick={() => void handleCheckUnscramble()}
                >
                  GIẢI MÃ MẬT BÁO #1 →
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={busy || unscrambleOrder.length === 0}
                  onClick={() => {
                    audio.playSfx('tile_pop')
                    setUnscrambleOrder((prev) => prev.slice(0, -1))
                  }}
                >
                  Xóa từ cuối
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={busy || unscrambleOrder.length === 0}
                  onClick={() => {
                    audio.playSfx('tile_pop')
                    setUnscrambleOrder([])
                  }}
                >
                  Xếp lại
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 -> Clean HCM International Solidarity Quiz */}
          {clue1Unlocked && !clue2Unlocked && !submitted && (
            <div className="flight-puzzle-box" ref={puzzleBoxRef} data-testid="flight-challenge-2">
              <span className="flight-step-tag">MỞ MẬT BÁO #2</span>
              <h3 style={{ margin: '6px 0 12px', color: 'var(--deep)', fontSize: 18, lineHeight: 1.45 }}>
                {round.quizPrompt}
              </h3>
              <div className="flight-quiz-options">
                {round.quizOptions.map((opt, idx) => {
                  const isWrong = lockedWrongQuiz.includes(idx)
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`flight-quiz-opt-${idx}`}
                      className={`flight-quiz-opt${isWrong ? ' is-wrong' : ''}`}
                      disabled={busy || isWrong}
                      onClick={() => void handleAnswerQuiz(idx)}
                    >
                      <span className="letter" style={{ flexShrink: 0, marginRight: 0 }}>
                        {'ABCD'[idx]}
                      </span>
                      <span>{opt}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* STEP 3 -> Clean 2D Aircraft Cutaway Cabin Map (Only shown once both clues unlocked!) */}
          {submitted ? (
            <div className="feedback ok" data-testid="flight-submitted-banner">
              <strong>✓ Đã khóa hồ sơ truy bắt 2 gián điệp!</strong>
              Bạn đã chọn: <b>{selectedNames}</b>. Chờ máy bay hạ cánh để công bố danh tính thật!
            </div>
          ) : (
            clue1Unlocked &&
            clue2Unlocked && (
              <div ref={cabinWrapRef} style={{ marginTop: 12 }}>
                <div className="ui-row-between" style={{ marginBottom: 10 }}>
                  <h3 className="display-card-heading" style={{ margin: 0 }}>
                    CHỌN ĐÚNG 2 GIÁN ĐIỆP TRÊN KHOANG
                  </h3>
                  <span
                    role="status"
                    aria-atomic="true"
                    className="ui-pill ui-pill-red"
                    style={{ fontSize: 12 }}
                  >
                    Đã chọn {suspectIds.length}/2
                  </span>
                </div>

                <FlightCabinMap
                  passengers={round.passengers}
                  mode="detective"
                  selectedSuspectIds={suspectIds}
                  highlightedClueText={activeHighlightText}
                  disabled={submitted}
                  onToggleSuspect={(pid) => void handleToggleSuspect(pid)}
                  onFilterInteraction={() => audio.playSfx('radar_ping')}
                />

                <div className="flight-accuse-bar">
                  <div style={{ fontSize: 13.5, color: 'var(--deep)', fontWeight: 700 }}>
                    {suspectIds.length === 2 ? (
                      <span>
                        Đang chọn: <b>{selectedNames}</b>
                      </span>
                    ) : (
                      <span>Chạm vào 2 ghế khớp Mật báo #1 &amp; #2 để khóa mục tiêu.</span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="flight-submit-btn"
                    className="crimson-cta-btn"
                    style={{ width: 'auto', padding: '12px 22px' }}
                    disabled={busy || suspectIds.length !== 2}
                    onClick={() => void handleSubmitAccusation()}
                  >
                    CHỐT DANH TÍNH 2 GIÁN ĐIỆP →
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </section>
  )
}
