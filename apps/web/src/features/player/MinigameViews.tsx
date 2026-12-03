import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  BAMBOO_CONSTANTS,
  computeBambooX,
  type BambooPublicView,
  type CommandAck,
  type CouncilPublicView,
  type PairsPublicView,
  type PlayerBambooRoundState,
  type PlayerCouncilRoundState,
  type PlayerPairsRoundState,
} from '../../../../../packages/contracts/index.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { createCommandId } from '../../realtime/client.ts'
import { TimerBar } from '../../ui/TimerBar.tsx'
import type { AudioController } from '../../ui/AudioController.ts'
import { triggerFloatingPoints } from '../../ui/effects.ts'

// =============================================================================
// E1 · Ghép nhịp đoàn kết (Pairs Matching, 30s)
// =============================================================================

export interface PairsGameViewProps {
  round: PairsPublicView
  initialState: PlayerPairsRoundState | null
  onSendDraft: (payload: {
    roundId: string
    commandId: string
    draftVersion: number
    submit: boolean
    pairs: Record<string, string>
  }) => Promise<CommandAck<{ draftVersion: number; submitted: boolean }>>
}

const PAIR_BADGE_COLORS = ['#a91f2b', '#267653', '#b98236', '#2b4d8a'] as const

export function PairsGameView({ round, initialState, onSendDraft }: PairsGameViewProps) {
  const [pairs, setPairs] = useState<Record<string, string>>(() => initialState?.pairs ?? {})
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<boolean>(initialState?.submitted ?? false)
  const [saving, setSaving] = useState<boolean>(false)
  const draftVerRef = useRef<number>(initialState?.draftVersion ?? 0)

  useEffect(() => {
    if (initialState && initialState.draftVersion > draftVerRef.current) {
      draftVerRef.current = initialState.draftVersion
      setPairs(initialState.pairs)
      setSubmitted(initialState.submitted)
    } else if (initialState?.submitted) {
      setSubmitted(true)
    }
  }, [initialState])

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
    void syncDraft(next, false)
  }

  const matchedCount = Object.keys(pairs).length
  const selectedLeftIndex = selectedLeft
    ? round.leftItems.findIndex((item) => item.id === selectedLeft)
    : -1

  return (
    <section className="screen" style={{ paddingTop: 20 }}>
      <div className="question-panel" style={{ maxWidth: 980, margin: '0 auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/assets/pairs.svg" alt="" style={{ width: 48, height: 48 }} />
            <div>
              <span className="eyebrow">MINIGAME TRANH TOP · SAU CHẶNG 1</span>
              <h2 style={{ margin: '4px 0 0' }}>{round.title}</h2>
            </div>
          </div>
          <span className={`ui-pill ${matchedCount === 4 ? 'ui-pill-green' : 'ui-pill-gold'}`}>
            Đã ghép {matchedCount}/4 cặp
          </span>
        </div>

        <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />
        <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: '0 0 14px', lineHeight: 1.6 }}>
          {round.instructions} <b>(Chạm lại cặp đã nối để tháo/sửa)</b>
        </p>

        {!submitted && selectedLeftIndex >= 0 && (
          <div className="pairs-sticky-hint" role="status" aria-live="polite">
            <span>
              Đang chọn Nguyên tắc #{selectedLeftIndex + 1} — hãy chạm vào tình huống tương ứng bên
              dưới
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

        <div className="prep-grid" style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <small style={{ fontWeight: 800, letterSpacing: 1.4, color: 'var(--deep)' }}>
              1. CHỌN NGUYÊN TẮC (CỘT TRÁI)
            </small>
            {round.leftItems.map((left, idx) => {
              const matchedRight = pairs[left.id]
              const isSelected = selectedLeft === left.id
              const badgeColor = PAIR_BADGE_COLORS[idx % PAIR_BADGE_COLORS.length]!
              return (
                <button
                  key={left.id}
                  type="button"
                  data-testid={`pair-left-${left.id}`}
                  className="answer"
                  disabled={submitted}
                  aria-pressed={isSelected}
                  onClick={() => handleLeftClick(left.id)}
                  style={{
                    borderColor: isSelected ? '#a91f2b' : matchedRight ? badgeColor : undefined,
                    borderWidth: isSelected || matchedRight ? 2 : 1.5,
                    background: isSelected ? '#fff3d6' : matchedRight ? '#faf6ed' : '#fff',
                  }}
                >
                  <span
                    className="letter"
                    style={{
                      background: isSelected ? '#a91f2b' : matchedRight ? badgeColor : undefined,
                      color: isSelected || matchedRight ? '#fff' : undefined,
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

          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <small style={{ fontWeight: 800, letterSpacing: 1.4, color: 'var(--deep)' }}>
              2. CHỌN TÌNH HUỐNG TƯƠNG ỨNG (CỘT PHẢI)
            </small>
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
                  type="button"
                  data-testid={`pair-right-${right.id}`}
                  className="answer"
                  disabled={submitted}
                  onClick={() => handleRightClick(right.id)}
                  style={{
                    borderColor:
                      ownerLeftIdx >= 0 ? badgeColor : selectedLeft ? '#d6a83f' : undefined,
                    borderWidth: ownerLeftIdx >= 0 || selectedLeft ? 2 : 1.5,
                    background: ownerLeftIdx >= 0 ? '#faf6ed' : '#fff',
                  }}
                >
                  <span
                    className="letter"
                    style={{
                      background: ownerLeftIdx >= 0 ? badgeColor : undefined,
                      color: ownerLeftIdx >= 0 ? '#fff' : undefined,
                    }}
                  >
                    {right.id}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', lineHeight: 1.45 }}>{right.text}</span>
                    {ownerLeftIdx >= 0 && (
                      <span className={`pairs-chip pairs-chip-${ownerLeftIdx % 4}`}>
                        ↔ Đang ghép với Nguyên tắc #{ownerLeftIdx + 1}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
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
// E2 · Bàn tròn sứ giả (Council Scenario + Justification, 35s)
// =============================================================================

export interface CouncilGameViewProps {
  round: CouncilPublicView
  initialState: PlayerCouncilRoundState | null
  onSendDraft: (payload: {
    roundId: string
    commandId: string
    draftVersion: number
    submit: boolean
    actionId: string | null
    reasonId: string | null
  }) => Promise<CommandAck<{ draftVersion: number; submitted: boolean }>>
}

export function CouncilGameView({ round, initialState, onSendDraft }: CouncilGameViewProps) {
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
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="screen" style={{ paddingTop: 20 }}>
      <div className="question-panel" style={{ maxWidth: 980, margin: '0 auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/assets/council.svg" alt="" style={{ width: 48, height: 48 }} />
            <div>
              <span className="eyebrow">MINIGAME TRANH TOP · SAU CHẶNG 3</span>
              <h2 style={{ margin: '4px 0 0' }}>{round.title}</h2>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className={`ui-pill ${actionId ? 'ui-pill-green' : 'ui-pill-neutral'}`}>
              {actionId ? `✓ Bước 1: ${actionId}` : 'Bước 1: Chưa chọn'}
            </span>
            <span className={`ui-pill ${reasonId ? 'ui-pill-green' : 'ui-pill-neutral'}`}>
              {reasonId ? `✓ Bước 2: ${reasonId}` : 'Bước 2: Chưa chọn'}
            </span>
          </div>
        </div>

        <TimerBar deadlineMs={round.deadline} durationMs={round.durationMs} />

        <div className="mission-card" style={{ marginTop: 8, marginBottom: 18 }}>
          <span className="eyebrow">🕊️ TÌNH HUỐNG HỢP TÁC QUỐC TẾ</span>
          <p>{round.scenario}</p>
        </div>

        <div className="prep-grid">
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <small style={{ fontWeight: 800, letterSpacing: 1.4, color: 'var(--deep)' }}>
              BƯỚC 1 · CHỌN HÀNH ĐỘNG CỦA SỨ GIẢ (+60 ĐIỂM)
            </small>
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

          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <small style={{ fontWeight: 800, letterSpacing: 1.4, color: 'var(--deep)' }}>
              BƯỚC 2 · CHỌN LÝ GIẢI NGUYÊN TẮC (+40 ĐIỂM)
            </small>
            {round.reasons.map((rsn) => {
              const active = reasonId === rsn.id
              return (
                <button
                  key={rsn.id}
                  type="button"
                  data-testid={`council-reason-${rsn.id}`}
                  className="answer"
                  disabled={submitted}
                  aria-pressed={active}
                  onClick={() => {
                    setReasonId(rsn.id)
                    void syncCouncil(actionId, rsn.id, false)
                  }}
                  style={{
                    borderColor: active ? '#267653' : undefined,
                    borderWidth: active ? 2 : 1.5,
                    background: active ? 'var(--green-soft)' : '#fff',
                  }}
                >
                  <span
                    className="letter"
                    style={{
                      background: active ? '#267653' : undefined,
                      color: active ? '#fff' : undefined,
                    }}
                  >
                    {rsn.id}
                  </span>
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
// E3 · Trồng tre hòa bình (Time-Based 6-Segment Bamboo Canvas, 60s)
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
    fallingAnimRef.current = {
      active: true,
      x: visualX,
      y: BAMBOO_CONSTANTS.top,
      vy: 4,
      targetY: BAMBOO_CONSTANTS.ground - nextSegNo * BAMBOO_CONSTANTS.segHeight,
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
    const draw = () => {
      const canvas = canvasRef.current
      const g = canvas?.getContext('2d')
      if (g) {
        const { canvasWidth: W, canvasHeight: H, cx, ground, segWidth, segHeight, top } =
          BAMBOO_CONSTANTS

        const sky = g.createLinearGradient(0, 0, 0, H)
        sky.addColorStop(0, '#e9f5e1')
        sky.addColorStop(1, '#fff8e9')
        g.fillStyle = sky
        g.fillRect(0, 0, W, H)

        // Center alignment dashed guide
        g.strokeStyle = '#a91f2b88'
        g.setLineDash([6, 6])
        g.beginPath()
        g.moveTo(cx, 0)
        g.lineTo(cx, ground)
        g.stroke()
        g.setLineDash([])

        // Soil & grass
        g.fillStyle = '#8a5a3b'
        g.fillRect(0, ground, W, 40)
        g.fillStyle = '#6b8f3a'
        g.fillRect(0, ground, W, 8)

        const drawSeg = (x: number, y: number) => {
          g.fillStyle = '#3f9a5d'
          g.fillRect(x - segWidth / 2, y, segWidth, segHeight - 2)
          g.fillStyle = '#6fc08a'
          g.fillRect(x - segWidth / 2 + 8, y, 8, segHeight - 2)
          g.fillStyle = '#245f3b'
          g.fillRect(x - segWidth / 2 - 3, y + segHeight - 9, segWidth + 6, 7)
        }

        for (const d of drops) {
          drawSeg(d.x, ground - d.segmentNo * segHeight)
        }

        if (!isCompleted) {
          const anim = fallingAnimRef.current
          if (anim.active) {
            anim.vy += 1.4
            anim.y = Math.min(anim.targetY, anim.y + anim.vy)
            drawSeg(anim.x, anim.y)
          } else {
            const nextSpec = round.schedule[drops.length]
            if (nextSpec) {
              const elapsed = Math.max(0, globalServerClock.now() - round.opensAt)
              const liveX = computeBambooX(nextSpec, elapsed)
              lastFrame.current = { segmentNo: drops.length + 1, x: liveX }
              drawSeg(liveX, top)
            }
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
              <strong>🎋 Bạn đã hoàn thành cây tre!</strong>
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
