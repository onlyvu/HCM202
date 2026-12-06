import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectorRoomSnapshot } from '../../../../../packages/contracts/index.ts'
import { useRoomRealtime } from '../../realtime/client.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { AudioController, type SfxName, type TensionGroove } from '../../ui/AudioController.ts'
import { HeaderStats } from '../../ui/HeaderStats.tsx'
import { MinigameBriefingCard } from '../../ui/MinigameBriefingCard.tsx'
import { QrCodeCard } from '../../ui/QrCodeCard.tsx'
import { StageMap } from '../../ui/StageMap.tsx'
import { AnswerGrid } from '../../ui/AnswerGrid.tsx'
import { TimerBar } from '../../ui/TimerBar.tsx'
import { RankList } from '../../ui/RankList.tsx'
import { ConnectionBanner } from '../../ui/ConnectionBanner.tsx'
import { BambooForestCanvas } from '../../ui/BambooForestCanvas.tsx'
import { CouncilTableStage } from '../../ui/CouncilTableStage.tsx'
import { FlightCabinMap } from '../../ui/FlightCabinMap.tsx'
import { LobbyPlazaCanvas } from '../../ui/LobbyPlazaCanvas.tsx'
import { PeaceFlightCanvas } from '../../ui/PeaceFlightCanvas.tsx'
import { ExplorerAvatar, GameIcon, StageBadge } from '../../ui/GameIcons.tsx'
import { prefersReducedMotion, triggerConfetti } from '../../ui/effects.ts'

export interface ProjectorScreenProps {
  roomId: string
  screenToken: string | null
}

export function ProjectorScreen({ roomId, screenToken }: ProjectorScreenProps) {
  const audio = useMemo(() => new AudioController('screen'), [])
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted())
  const [tensionOn, setTensionOn] = useState<boolean>(() => audio.isTensionEnabled())
  const [urgentTimer, setUrgentTimer] = useState<boolean>(false)
  const [lastSoundLabel, setLastSoundLabel] = useState<string | null>(null)
  const [countdownSec, setCountdownSec] = useState<number>(3)
  const [podiumStep, setPodiumStep] = useState<number>(0)
  const celebratedRef = useRef<boolean>(false)
  const prevPhaseKeyRef = useRef<string | null>(null)
  const prevCluesRef = useRef<number>(0)
  const prevTreesRef = useRef<number>(0)
  const prevFullClassRoundRef = useRef<string | null>(null)
  const prevPodiumStepRef = useRef<number>(0)

  const { snapshot, recentEmotes, connectionState, errorMessage, refreshSnapshot } =
    useRoomRealtime<ProjectorRoomSnapshot>({
      role: 'screen',
      roomId,
      screenToken,
      audio,
    })

  // Cleanup procedural tension bed on unmount
  useEffect(() => () => audio.stopTensionLoop(), [audio])

  useEffect(() => {
    const endsAt = snapshot?.countdownEndsAt
    if (snapshot?.phase !== 'countdown' || !endsAt) return
    const update = () => {
      const left = Math.ceil((endsAt - globalServerClock.now()) / 1000)
      setCountdownSec(Math.max(1, left))
      if (left > 0 && left <= 3) {
        audio.play('countdown', `${endsAt}:${left}`)
        audio.playSfx('tension_tick', { step: left, eventId: `cd:${endsAt}:${left}` })
      }
    }
    update()
    const id = window.setInterval(update, 100)
    return () => window.clearInterval(id)
  }, [audio, snapshot?.phase, snapshot?.countdownEndsAt])

  const activeRoundId = snapshot?.activeRound?.roundId
  const activeRoundKind = snapshot?.activeRound?.kind
  const playRoundTick = useCallback(
    (second: number) => {
      if (second <= 5) setUrgentTimer(true)
      audio.playSfx('tension_tick', { step: second, eventId: `rt:${activeRoundId}:${second}` })
      if (second <= 3) {
        audio.play('countdown', `${activeRoundId}:${second}`)
      }
    },
    [audio, activeRoundId],
  )

  const handleRoundTimeUp = useCallback(() => {
    setUrgentTimer(false)
    audio.stopTensionLoop()
    audio.playSfx('time_up_gong', { eventId: `tu:${activeRoundId}` })
  }, [audio, activeRoundId])

  // Reactive dramatic phase stingers on Classroom Projector
  useEffect(() => {
    if (!snapshot) return
    const key = `${snapshot.phase}:${snapshot.stageMode ?? ''}:${snapshot.currentStageIndex}:${snapshot.activeRound?.roundId ?? ''}:${snapshot.revealedRound?.roundId ?? ''}`
    if (prevPhaseKeyRef.current === key) return
    const hadPrev = prevPhaseKeyRef.current !== null
    prevPhaseKeyRef.current = key
    setUrgentTimer(false)

    if (!hadPrev) return

    if (snapshot.phase === 'stage') {
      if (snapshot.stageMode === 'minigame_intro') {
        audio.playSfx('briefing_sting', { eventId: key })
      } else if (snapshot.stageMode === 'milestone') {
        audio.playSfx('mission_clear', { eventId: key })
      } else {
        audio.playSfx('stage_intro', { eventId: key })
      }
    } else if (snapshot.phase === 'question') {
      audio.playSfx('start_whistle', { eventId: key })
    } else if (snapshot.phase === 'minigame' && snapshot.activeRound) {
      if (snapshot.activeRound.kind === 'flight') {
        audio.playSfx('flight_takeoff', { eventId: key })
      } else if (snapshot.activeRound.kind === 'council') {
        audio.playSfx('gavel_gong', { eventId: key })
      } else {
        audio.playSfx('start_whistle', { eventId: key })
      }
    } else if (snapshot.phase === 'reveal' && snapshot.revealedRound) {
      audio.stopTensionLoop()
      audio.playSfx('drumroll', { eventId: `dr:${key}` })
      const revealed = snapshot.revealedRound
      const t = window.setTimeout(() => {
        if (revealed.kind === 'flight' && revealed.turbulenceCount > revealed.caughtCount) {
          audio.playSfx('storm_thunder', { eventId: `rv:${key}` })
        } else if (revealed.kind === 'council') {
          audio.playSfx('gavel_gong', { eventId: `rv:${key}` })
        } else {
          audio.playSfx('mission_clear', { eventId: `rv:${key}` })
        }
      }, 280)
      return () => window.clearTimeout(t)
    }
  }, [audio, snapshot])

  // Dynamic tension music bed loop during active questions, minigames, and minigame briefings
  useEffect(() => {
    if (!snapshot || muted || !tensionOn) {
      audio.stopTensionLoop()
      return
    }
    let groove: TensionGroove | null = null
    if (snapshot.phase === 'stage' && snapshot.stageMode === 'minigame_intro') {
      groove = 'briefing'
    } else if (snapshot.phase === 'question') {
      groove = 'quiz'
    } else if (snapshot.phase === 'minigame' && activeRoundKind && activeRoundKind !== 'question') {
      groove = activeRoundKind
    }
    if (groove) {
      audio.startTensionLoop(groove, urgentTimer)
    } else {
      audio.stopTensionLoop()
    }
  }, [activeRoundKind, audio, muted, snapshot?.phase, snapshot?.stageMode, tensionOn, urgentTimer])

  // Live class progress chimes (Flight radar decode, Bamboo completed trees, 100% class submitted)
  useEffect(() => {
    if (!snapshot) return
    if (snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'flight') {
      const clues = snapshot.activeRound.cluesUnlockedCount
      if (clues > prevCluesRef.current) {
        audio.playSfx('radar_ping', { eventId: `fclue:${snapshot.activeRound.roundId}:${clues}` })
      }
      prevCluesRef.current = clues
    } else {
      prevCluesRef.current = 0
    }

    if (snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'bamboo') {
      const trees = snapshot.progress.completedBambooTrees
      if (trees > prevTreesRef.current) {
        audio.playSfx('bamboo_note', { step: ((trees - 1) % 6) + 1 })
        audio.playSfx('bamboo_perfect')
      }
      prevTreesRef.current = trees
    } else {
      prevTreesRef.current = 0
    }

    if (
      (snapshot.phase === 'question' || snapshot.phase === 'minigame') &&
      snapshot.activeRound &&
      snapshot.progress.competing > 0 &&
      snapshot.progress.completedRound >= snapshot.progress.competing &&
      prevFullClassRoundRef.current !== snapshot.activeRound.roundId
    ) {
      prevFullClassRoundRef.current = snapshot.activeRound.roundId
      audio.playSfx('combo_up', { eventId: `allin:${snapshot.activeRound.roundId}` })
    }
  }, [audio, snapshot])

  // 3-2-1 Podium Reveal Drumroll & Brass Fanfare
  useEffect(() => {
    if (podiumStep === prevPodiumStepRef.current) return
    prevPodiumStepRef.current = podiumStep
    if (podiumStep === 1) {
      audio.playSfx('podium_bronze')
    } else if (podiumStep === 2) {
      audio.playSfx('podium_silver')
    } else if (podiumStep === 3) {
      audio.playSfx('podium_gold')
      audio.playSfx('crowd_cheer')
    }
  }, [audio, podiumStep])

  useEffect(() => {
    if (snapshot?.phase !== 'finished' || snapshot.committedRoundCount === 0) {
      setPodiumStep(0)
      return
    }
    if (prefersReducedMotion()) {
      setPodiumStep(3)
      return
    }
    setPodiumStep(1)
    const t1 = window.setTimeout(() => setPodiumStep(2), 700)
    const t2 = window.setTimeout(() => {
      setPodiumStep(3)
      if (!celebratedRef.current) {
        celebratedRef.current = true
        triggerConfetti(56)
      }
    }, 1400)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [snapshot?.phase, snapshot?.committedRoundCount])

  const handleToggleAudio = () => {
    if (muted) {
      void audio.unlock().then(() => setMuted(audio.isMuted()))
    } else {
      audio.setMuted(true)
      setMuted(true)
    }
  }

  const handleToggleTension = () => {
    if (muted) {
      audio.setTensionEnabled(true)
      setTensionOn(true)
      void audio.unlock().then(() => {
        setMuted(audio.isMuted())
        audio.playSfx('briefing_sting')
      })
      return
    }
    const next = !tensionOn
    audio.setTensionEnabled(next)
    setTensionOn(next)
    if (next) audio.playSfx('tile_tap')
  }

  const triggerStageCue = (cue: SfxName, label: string, secondCue?: SfxName) => {
    const fire = () => {
      audio.playSfx(cue)
      if (secondCue) audio.playSfx(secondCue)
      setLastSoundLabel(label)
      window.setTimeout(() => {
        setLastSoundLabel((cur) => (cur === label ? null : cur))
      }, 1600)
    }
    if (muted) {
      void audio.unlock().then(() => {
        setMuted(audio.isMuted())
        fire()
      })
    } else {
      fire()
    }
  }

  if (!snapshot) {
    return (
      <div className="app-shell projector-shell">
        <HeaderStats subtitle="MÀN CHIẾU LỚP HỌC (CHỈ XEM)" stats={[]} />
        <ConnectionBanner
          state={connectionState}
          errorMessage={errorMessage}
          onRetry={() => void refreshSnapshot()}
        />
        <main>
          <section className="screen complete-screen">
            <h2 style={{ color: 'var(--deep)' }}>
              {errorMessage ?? 'Đang kết nối màn chiếu lớp học...'}
            </h2>
          </section>
        </main>
      </div>
    )
  }

  const currentStage = snapshot.stages[snapshot.currentStageIndex] ?? snapshot.stages[0]!
  const earnedStageIndices = Array.from(
    { length: Math.floor(snapshot.committedQuizCount / 3) },
    (_, idx) => idx,
  )
  const coopRatio =
    snapshot.progress.competing > 0
      ? Math.min(100, Math.round((snapshot.progress.completedRound / snapshot.progress.competing) * 100))
      : 0

  return (
    <div className="app-shell projector-shell" data-testid="projector-root">
      <HeaderStats
        subtitle={`MÀN CHIẾU LỚP HỌC · ${snapshot.title.toUpperCase()}`}
        stats={[
          { label: 'MÃ PIN', value: snapshot.pin },
          {
            label: 'SĨ SỐ',
            value:
              snapshot.phase === 'lobby'
                ? `${snapshot.progress.joined}/${snapshot.capacity}`
                : `${snapshot.progress.completedRound}/${snapshot.progress.competing}`,
          },
          { label: 'TIẾN ĐỘ', value: `${snapshot.committedQuizCount}/15` },
        ]}
        muted={muted}
        onToggleAudio={handleToggleAudio}
      />

      <ConnectionBanner
        state={connectionState}
        errorMessage={errorMessage}
        onRetry={() => void refreshSnapshot()}
      />

      {/* Dramatic Stage Audio Deck on Presentation UI (Zero collision with HeaderStats audio button) */}
      <div className="projector-sound-deck" data-testid="projector-sound-deck" aria-label="Bảng âm hiệu sân khấu kịch tính">
        <div className="sound-deck-status">
          <span className={`sound-eq-bars${!muted && tensionOn ? ' is-live' : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="sound-deck-title">
            {lastSoundLabel
              ? `Đang phát: ${lastSoundLabel}`
              : muted
                ? 'Sân khấu đang tắt loa — chạm nút bên phải để kích hoạt âm hiệu kịch tính'
                : tensionOn
                  ? 'Âm hiệu sân khấu & Nhạc kịch tính đang mở'
                  : 'Âm hiệu sân khấu đang mở (Nhạc nền tắt)'}
          </span>
        </div>

        <div className="sound-deck-controls">
          <button
            type="button"
            className="sound-deck-btn is-primary"
            data-testid="projector-tension-toggle"
            aria-pressed={!muted && tensionOn}
            aria-label="Chuyển đổi nhạc nền kịch tính"
            onClick={handleToggleTension}
          >
            <GameIcon name={!muted && tensionOn ? 'volume-on' : 'spark'} size={14} />
            <span>
              {muted ? 'Mở nhạc kịch tính' : tensionOn ? 'Nhạc kịch tính: Bật' : 'Nhạc kịch tính: Tắt'}
            </span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            data-testid="projector-sfx-drumroll"
            aria-label="Phát trống dồn kịch tính"
            onClick={() => triggerStageCue('drumroll', 'Trống dồn hồi hộp')}
          >
            <GameIcon name="flame" size={14} />
            <span>Trống dồn</span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            data-testid="projector-sfx-whistle"
            aria-label="Phát còi hiệu lệnh"
            onClick={() => triggerStageCue('start_whistle', 'Còi hiệu lệnh xuất phát')}
          >
            <GameIcon name="gamepad" size={14} />
            <span>Còi hiệu lệnh</span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            data-testid="projector-sfx-fanfare"
            aria-label="Phát kèn vinh danh"
            onClick={() => triggerStageCue('podium_gold', 'Kèn vinh danh & vỗ tay', 'crowd_cheer')}
          >
            <GameIcon name="trophy" size={14} />
            <span>Kèn vinh danh</span>
          </button>
        </div>
      </div>

      <main>
        {/* 1. PROJECTOR LOBBY — 2D AMBASSADOR GATHERING PLAZA */}
        {snapshot.phase === 'lobby' && (
          <section className="screen" style={{ paddingTop: 22, width: '100%' }}>
            <div className="projector-lobby-grid">
              <div className="host-card projector-card-center">
                <span className="eyebrow" style={{ fontSize: 13 }}>
                  QUÉT QR HOẶC NHẬP MÃ PIN ĐỂ VÀO LỚP
                </span>
                <div data-testid="projector-pin" className="projector-pin-box">
                  {snapshot.pin}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                  <QrCodeCard url={snapshot.joinUrl} pin={snapshot.pin} size={264} />
                </div>
                <div className="projector-join-url">{snapshot.joinUrl}</div>
                {snapshot.lobbyLocked && (
                  <div className="ui-pill ui-pill-red" style={{ marginTop: 14, padding: '8px 16px', fontSize: 14 }}>
                    <GameIcon name="lock" size={15} />
                    Sảnh đang tạm khóa
                  </div>
                )}
              </div>

              <div className="host-card" style={{ padding: 28, display: 'flex', flexDirection: 'column' }}>
                <div
                  className="ui-row-between"
                  style={{
                    paddingBottom: 14,
                    borderBottom: '1.5px solid var(--border-warm)',
                    marginBottom: 16,
                  }}
                >
                  <h2 style={{ margin: 0, color: 'var(--deep)', fontSize: 27 }}>
                    Quảng trường Sứ giả ({snapshot.lobbyParticipants.length}/{snapshot.capacity})
                  </h2>
                  <span className="ui-pill ui-pill-green" style={{ fontSize: 13.5, padding: '6px 12px' }}>
                    <span className="status-dot online" aria-hidden="true" />
                    {snapshot.progress.online} đang online
                  </span>
                </div>

                {snapshot.lobbyParticipants.length === 0 ? (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <div className="projector-empty-guide">
                      <img src="/assets/ambassador.svg" alt="Sứ giả hòa bình" />
                      <div>
                        <span className="eyebrow" style={{ fontSize: 12 }}>
                          HƯỚNG DẪN THAM GIA NHANH TRÊN ĐIỆN THOẠI
                        </span>
                        <h3 style={{ margin: '6px 0 0', fontSize: 22, color: 'var(--deep)' }}>
                          Chào đón những Sứ giả đầu tiên bước vào hành trình
                        </h3>
                        <ol className="projector-steps">
                          <li>
                            <span className="projector-step-num">1</span>
                            <span>Mở camera điện thoại quét mã QR bên trái hoặc vào đường dẫn phía dưới</span>
                          </li>
                          <li>
                            <span className="projector-step-num">2</span>
                            <span>
                              Nhập <b>Họ và tên</b> cùng <b>MSSV</b> để nhận vai Sứ giả Hòa bình
                            </span>
                          </li>
                          <li>
                            <span className="projector-step-num">3</span>
                            <span>
                              Theo dõi màn chiếu lớp học — khi quản trị viên bắt đầu, cả lớp xuất phát cùng lúc
                            </span>
                          </li>
                        </ol>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 14 }}>
                    <LobbyPlazaCanvas
                      participants={snapshot.lobbyParticipants}
                      recentEmotes={recentEmotes}
                    />
                    <div className="plaza-grid" style={{ maxHeight: 196 }}>
                      {snapshot.lobbyParticipants.map((p) => (
                        <div
                          key={p.participantId}
                          className={`explorer-chip${p.online ? ' is-online' : ''}`}
                        >
                          <ExplorerAvatar
                            name={p.displayName}
                            seed={p.participantId}
                            online={p.online}
                            size="sm"
                          />
                          <span className="explorer-chip-name">{p.displayName}</span>
                          <span
                            className={`status-dot ${p.online ? 'online' : 'waiting'}`}
                            aria-hidden="true"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 2. COUNTDOWN */}
        {snapshot.phase === 'countdown' && (
          <section className="screen complete-screen">
            <span className="eyebrow" style={{ fontSize: 16 }}>
              CẢ LỚP SẴN SÀNG XUẤT PHÁT
            </span>
            <div className="countdown-stage">
              <div className="countdown-ring" aria-hidden="true" />
              <div className="countdown-ring-inner" aria-hidden="true" />
              <h1 className="countdown-num">{countdownSec}</h1>
            </div>
            <p className="final-quote" style={{ fontSize: 26 }}>
              Hành trình kết nối năm châu bắt đầu!
            </p>
          </section>
        )}

        {/* 3. STAGE INTRO, MILESTONE, OR MINIGAME BRIEFING */}
        {snapshot.phase === 'stage' && (
          <section className="screen map-screen" style={{ paddingTop: 22, width: '100%' }}>
            {snapshot.stageMode === 'minigame_intro' && snapshot.upcomingMinigame ? (
              <MinigameBriefingCard briefing={snapshot.upcomingMinigame} mode="projector" />
            ) : snapshot.stageMode === 'milestone' ? (
              <div className="projector-lobby-grid" style={{ alignItems: 'start' }}>
                <div className="prep-card" style={{ padding: 28, alignSelf: 'start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
                    <div className="badge-ring" style={{ margin: 0, width: 84, height: 84 }}>
                      <StageBadge index={currentStage.index} size={66} active />
                    </div>
                    <div>
                      <span className="eyebrow" style={{ fontSize: 12 }}>
                        TỔNG KẾT CHẶNG {currentStage.index + 1}/5
                      </span>
                      <h2 style={{ margin: '4px 0', fontSize: 30, color: 'var(--deep)' }}>
                        Top 5 · {currentStage.name}
                      </h2>
                      {snapshot.stageClimber && (
                        <div className="ui-inline-icon-text" style={{ fontWeight: 800, color: 'var(--green)', fontSize: 16 }}>
                          <GameIcon name="rocket-climb" size={18} />
                          <span>
                            Bứt phá mạnh nhất chặng: {snapshot.stageClimber.displayName} (↑
                            {snapshot.stageClimber.climbed} bậc)
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <RankList entries={snapshot.top5} largeText />
                  {snapshot.upcomingMinigame && (
                    <div className="milestone-next-teaser" style={{ marginTop: 16 }}>
                      <GameIcon name="spark" size={16} />
                      <span>
                        Tiếp theo: <b>Hướng dẫn Minigame · {snapshot.upcomingMinigame.title}</b> (
                        {snapshot.upcomingMinigame.durationSec} giây)
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <StageMap
                    stages={snapshot.stages}
                    currentStageIndex={Math.min(4, currentStage.index + 1)}
                    earnedBadges={earnedStageIndices}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="section-heading">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <StageBadge index={currentStage.index} size={64} active />
                    <div>
                      <span className="eyebrow" style={{ fontSize: 13 }}>
                        MỞ CHẶNG {currentStage.index + 1}/5 · {currentStage.name.toUpperCase()}
                      </span>
                      <h2 style={{ fontSize: 38, marginTop: 4 }}>{currentStage.title}</h2>
                    </div>
                  </div>
                  <p style={{ fontSize: 18, maxWidth: 620 }}>{currentStage.desc}</p>
                </div>
                <StageMap
                  stages={snapshot.stages}
                  currentStageIndex={currentStage.index}
                  earnedBadges={earnedStageIndices}
                />
              </>
            )}
          </section>
        )}

        {/* 4. QUESTION OPEN ON PROJECTOR (No Answer Leaked!) */}
        {snapshot.phase === 'question' && snapshot.activeRound?.kind === 'question' && (
          <section className="screen quiz-screen" style={{ paddingTop: 18, width: '100%' }}>
            <div className="question-panel projector-question-card">
              <div className="ui-row-between" style={{ marginBottom: 14 }}>
                <span className="ui-pill ui-pill-red" style={{ fontSize: 15, padding: '7px 14px' }}>
                  <StageBadge index={snapshot.activeRound.stageIndex} size={22} />
                  CHẶNG {snapshot.activeRound.stageIndex + 1} · {currentStage.name.toUpperCase()} ·
                  CÂU {snapshot.activeRound.questionInStage + 1}/3
                </span>
                <span
                  className="ui-pill ui-pill-green"
                  style={{ fontSize: 16, padding: '7px 14px', fontVariantNumeric: 'tabular-nums' }}
                >
                  ✓ Đã nộp: {snapshot.progress.completedRound}/{snapshot.progress.competing}
                </span>
              </div>

              <div className="coop-gauge" aria-label="Tiến độ nộp bài của lớp">
                <div className="coop-gauge-head">
                  <span className="ui-inline-icon-text">
                    <GameIcon name="users" size={16} />
                    Tiến độ cả lớp nộp đáp án
                  </span>
                  <span>{coopRatio}%</span>
                </div>
                <div className="coop-gauge-track">
                  <div className="coop-gauge-fill" style={{ width: `${coopRatio}%` }} />
                </div>
              </div>

              <TimerBar
                deadlineMs={snapshot.activeRound.deadline}
                durationMs={snapshot.activeRound.durationMs}
                tickThresholdSec={8}
                urgentThresholdSec={8}
                onTickSecond={playRoundTick}
                onTimeUp={handleRoundTimeUp}
              />

              <h2 className="question" style={{ color: 'var(--deep)' }}>
                {snapshot.activeRound.prompt}
              </h2>

              <div className="answers projector-answers">
                {snapshot.activeRound.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="answer"
                    style={{
                      minHeight: 92,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 16,
                      cursor: 'default',
                    }}
                  >
                    <span className="letter" style={{ flexShrink: 0, marginRight: 0 }}>
                      {'ABCD'[idx]}
                    </span>
                    <span style={{ lineHeight: 1.4 }}>{opt}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 5. MINIGAMES OPEN ON PROJECTOR */}
        {snapshot.phase === 'minigame' &&
          snapshot.activeRound &&
          snapshot.activeRound.kind !== 'question' && (
          <section className="screen" style={{ paddingTop: 20 }}>
            <div className="question-panel projector-question-card">
              <div className="ui-row-between" style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <img
                    src={`/assets/${snapshot.activeRound.kind}.svg`}
                    alt=""
                    style={{ width: 64, height: 64 }}
                  />
                  <div>
                    <span className="eyebrow" style={{ fontSize: 13 }}>
                      VÒNG MINIGAME TRANH TOP · TỐI ĐA 100 ĐIỂM
                    </span>
                    <h2 style={{ margin: '4px 0 0', fontSize: 34, color: 'var(--deep)' }}>
                      {snapshot.activeRound.title}
                    </h2>
                  </div>
                </div>
                <div className="ui-pill ui-pill-green" style={{ fontSize: 18, padding: '8px 16px' }}>
                  <GameIcon
                    name={
                      snapshot.activeRound.kind === 'bamboo'
                        ? 'bamboo'
                        : snapshot.activeRound.kind === 'flight'
                          ? 'radar'
                          : 'check'
                    }
                    size={18}
                  />
                  {snapshot.activeRound.kind === 'bamboo'
                    ? `${snapshot.progress.completedBambooTrees}/${snapshot.progress.competing} cây hoàn tất`
                    : snapshot.activeRound.kind === 'flight'
                      ? `Giải mã: ${snapshot.activeRound.cluesUnlockedCount} · Chốt nghi phạm: ${snapshot.progress.completedRound}/${snapshot.progress.competing}`
                      : `Đã nộp: ${snapshot.progress.completedRound}/${snapshot.progress.competing}`}
                </div>
              </div>

              <TimerBar
                deadlineMs={snapshot.activeRound.deadline}
                durationMs={snapshot.activeRound.durationMs}
                tickThresholdSec={8}
                urgentThresholdSec={8}
                onTickSecond={playRoundTick}
                onTimeUp={handleRoundTimeUp}
              />

              {snapshot.activeRound.kind === 'pairs' && (
                <div className="prep-grid" style={{ marginTop: 18 }}>
                  <div className="prep-card">
                    <h3 style={{ fontSize: 20 }}>Tình huống thực tiễn (Cột trái)</h3>
                    <ol style={{ fontSize: 18 }}>
                      {snapshot.activeRound.leftItems.map((l) => (
                        <li key={l.id}>{l.text}</li>
                      ))}
                    </ol>
                  </div>
                  <div className="prep-card">
                    <h3 style={{ fontSize: 20 }}>Đáp án nhận định tương ứng (Cột phải)</h3>
                    <ul style={{ fontSize: 18 }}>
                      {snapshot.activeRound.rightItems.map((r) => (
                        <li key={r.id}>
                          <b>[{r.id}]</b> {r.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {snapshot.activeRound.kind === 'flight' && (
                <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
                  <PeaceFlightCanvas
                    mode={
                      snapshot.activeRound.cluesUnlockedCount > 0 ? 'radar_2' : 'cruise'
                    }
                    passengerCount={snapshot.activeRound.passengers.length}
                  />
                  <FlightCabinMap
                    passengers={snapshot.activeRound.passengers}
                    mode="projector"
                  />
                </div>
              )}

              {snapshot.activeRound.kind === 'council' && (
                <>
                  <div className="council-scroll-card">
                    <div className="council-scroll-head">
                      <GameIcon name="scroll" size={16} />
                      <span>Tình huống Hội nghị Sứ giả</span>
                    </div>
                    <p style={{ fontSize: 20 }}>{snapshot.activeRound.scenario}</p>
                  </div>
                  <CouncilTableStage
                    actions={snapshot.activeRound.actions}
                    totalCompeting={snapshot.progress.competing}
                  />
                </>
              )}

              {snapshot.activeRound.kind === 'bamboo' && (
                <div style={{ textAlign: 'center', padding: '14px 0 8px' }}>
                  <p style={{ fontSize: 21, maxWidth: 840, margin: '0 auto 18px', color: 'var(--deep)' }}>
                    {snapshot.activeRound.instructions}
                  </p>
                  {!snapshot.bambooRanked && (
                    <p className="ui-pill ui-pill-gold" style={{ marginBottom: 14 }}>
                      Vòng luyện tập · Tổng điểm thi đấu giữ nguyên.
                    </p>
                  )}
                  <BambooForestCanvas
                    completedTrees={snapshot.progress.completedBambooTrees}
                    totalTrees={Math.max(1, snapshot.progress.competing)}
                  />
                  <p
                    className="ui-inline-icon-text"
                    style={{ fontWeight: 800, color: 'var(--deep)', marginTop: 16, fontSize: 18, justifyContent: 'center' }}
                  >
                    <GameIcon name="lock" size={18} />
                    <span>Thứ hạng chung cuộc được giữ kín cho tới khoảnh khắc mở bục trao giải.</span>
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 6. PROJECTOR REVEAL */}
        {snapshot.phase === 'reveal' && snapshot.revealedRound && (
          <section className="screen quiz-screen" style={{ paddingTop: 20, width: '100%' }}>
            <div className="projector-reveal-grid">
              <div className="question-panel" style={{ padding: 28 }}>
                {snapshot.revealedRound.kind === 'question' && (
                  <>
                    <span className="eyebrow" style={{ fontSize: 12 }}>
                      PHÂN BỐ LỰA CHỌN CỦA LỚP &amp; LỜI GIẢI HỌC THUẬT
                    </span>
                    <h2 style={{ fontSize: 26, margin: '10px 0 18px', lineHeight: 1.35 }}>
                      {snapshot.revealedRound.prompt}
                    </h2>
                    <AnswerGrid
                      options={snapshot.revealedRound.options}
                      correctIndex={snapshot.revealedRound.correctIndex}
                      firstChoiceCounts={snapshot.revealedRound.firstChoiceCounts}
                      totalCompeting={snapshot.progress.competing}
                      readOnly
                    />
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
                      <span className="ui-pill ui-pill-green" style={{ fontSize: 13.5, padding: '6px 12px' }}>
                        <GameIcon name="check" size={14} /> Trả lời đúng: {snapshot.revealedRound.correctCount}
                      </span>
                      <span className="ui-pill ui-pill-neutral" style={{ fontSize: 13.5, padding: '6px 12px' }}>
                        <GameIcon name="clock" size={14} /> Chưa nộp / Hết giờ: {snapshot.revealedRound.unansweredCount}
                      </span>
                    </div>
                    <div
                      id="feedback"
                      className="feedback ok"
                      style={{ fontSize: 16, padding: '16px 20px' }}
                    >
                      <strong>Giải thích học thuật:</strong>
                      {snapshot.revealedRound.explanation}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'pairs' && (
                  <>
                    <span className="eyebrow">CÔNG BỐ 4 CẶP ĐÚNG · GHÉP NHỊP ĐOÀN KẾT</span>
                    <h2 style={{ fontSize: 28 }}>{snapshot.revealedRound.title}</h2>
                    <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
                      {snapshot.revealedRound.correctPairs.map((cp, idx) => {
                        const l =
                          snapshot.revealedRound?.kind === 'pairs'
                            ? snapshot.revealedRound.leftItems.find((i) => i.id === cp.leftId)?.text
                            : ''
                        const r =
                          snapshot.revealedRound?.kind === 'pairs'
                            ? snapshot.revealedRound.rightItems.find((i) => i.id === cp.rightId)?.text
                            : ''
                        const cnt =
                          snapshot.revealedRound?.kind === 'pairs'
                            ? (snapshot.revealedRound.pairCorrectCounts[cp.leftId] ?? 0)
                            : 0
                        return (
                          <div
                            key={cp.leftId}
                            style={{
                              padding: 14,
                              borderRadius: 12,
                              background: 'var(--green-soft)',
                              border: '1.5px solid var(--green-border)',
                              fontSize: 15,
                            }}
                          >
                            <div className="ui-row-between">
                              <b>
                                Cặp {idx + 1}: {l}
                              </b>
                              <span style={{ fontWeight: 800, color: '#205e3d' }}>
                                {cnt}/{snapshot.progress.competing} ghép đúng
                              </span>
                            </div>
                            <div style={{ marginTop: 4 }}>→ {r}</div>
                          </div>
                        )
                      })}
                    </div>
                    <div className="feedback" style={{ fontSize: 15 }}>
                      <strong>Điểm nhấn giảng giải:</strong>
                      {snapshot.revealedRound.highlightNote}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'flight' && (
                  <>
                    <h2 className="display-section-title" style={{ fontSize: 30, margin: '0 0 10px' }}>
                      {snapshot.revealedRound.title}
                    </h2>
                    <PeaceFlightCanvas
                      mode={
                        snapshot.revealedRound.turbulenceCount >
                        snapshot.revealedRound.caughtCount
                          ? 'turbulence'
                          : 'clear'
                      }
                      passengerCount={snapshot.revealedRound.passengers.length}
                      compact
                    />
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 12px' }}>
                      <span className="ui-pill ui-pill-green" style={{ fontSize: 14, padding: '6px 12px' }}>
                        <GameIcon name="check" size={15} />
                        Hoàn thành sứ mệnh (+100): {snapshot.revealedRound.caughtCount}/
                        {snapshot.progress.competing}
                      </span>
                      <span className="ui-pill ui-pill-red" style={{ fontSize: 14, padding: '6px 12px' }}>
                        <GameIcon name="shield-alert" size={15} />
                        Gặp nhiễu động (−10%..20%): {snapshot.revealedRound.turbulenceCount}/
                        {snapshot.progress.competing}
                      </span>
                    </div>
                    <div className="flight-spy-reveal-strip" data-testid="projector-spy-strip">
                      {snapshot.revealedRound.spyIds.map((sid, idx) => {
                        const spy =
                          snapshot.revealedRound?.kind === 'flight'
                            ? snapshot.revealedRound.passengers.find((p) => p.passengerId === sid)
                            : undefined
                        const votes =
                          snapshot.revealedRound?.kind === 'flight'
                            ? (snapshot.revealedRound.suspectVoteCounts[sid] ?? 0)
                            : 0
                        return (
                          <div key={sid} className="flight-spy-reveal-card">
                            <span className="flight-spy-reveal-pill">
                              <GameIcon name="shield-alert" size={12} />
                              GIÁN ĐIỆP #{idx + 1} · GHẾ {spy?.seatCode ?? '??'}
                            </span>
                            <strong style={{ fontSize: 17, color: 'var(--deep)', display: 'block', marginTop: 4 }}>
                              {spy?.displayName ?? sid}
                            </strong>
                            <span style={{ fontSize: 12.5, color: '#6b322c' }}>
                              {spy?.cabinZone} · {spy?.luggage} · {spy?.route} ({votes} phiếu)
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    <FlightCabinMap
                      passengers={snapshot.revealedRound.passengers}
                      mode="projector"
                      revealedSpyIds={snapshot.revealedRound.spyIds}
                      suspectVoteCounts={snapshot.revealedRound.suspectVoteCounts}
                      compact
                    />
                    <div className="feedback ok" style={{ fontSize: 15, marginTop: 14 }}>
                      <strong>
                        Thông điệp đoàn kết: “{snapshot.revealedRound.targetSentence}”
                      </strong>
                      {snapshot.revealedRound.quizExplanation}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'council' && (
                  <>
                    <h2 className="display-section-title" style={{ fontSize: 28, marginTop: 0 }}>
                      {snapshot.revealedRound.title}
                    </h2>
                    <CouncilTableStage
                      actions={snapshot.revealedRound.actions}
                      actionCounts={snapshot.revealedRound.actionCounts}
                      correctActionId={snapshot.revealedRound.correctActionId}
                      totalCompeting={snapshot.progress.competing}
                    />
                    <div style={{ display: 'grid', gap: 8, margin: '12px 0 14px' }}>
                      {snapshot.revealedRound.actions.map((act) => {
                        const isRight =
                          snapshot.revealedRound?.kind === 'council' &&
                          act.id === snapshot.revealedRound.correctActionId
                        const votes =
                          snapshot.revealedRound?.kind === 'council'
                            ? (snapshot.revealedRound.actionCounts[act.id] ?? 0)
                            : 0
                        return (
                          <div
                            key={act.id}
                            className="ui-row-between"
                            style={{
                              padding: 12,
                              borderRadius: 10,
                              background: isRight ? 'var(--green-soft)' : '#fff',
                              border: `1.5px solid ${isRight ? 'var(--green)' : '#eadfce'}`,
                              fontSize: 15,
                            }}
                          >
                            <span>
                              <b>[{act.id}]</b> {act.text}
                            </span>
                            <b style={{ whiteSpace: 'nowrap', color: isRight ? '#205e3d' : 'var(--red)' }}>
                              {votes} phiếu {isRight ? '✓ (+60)' : ''}
                            </b>
                          </div>
                        )
                      })}
                    </div>
                    <div className="feedback ok" style={{ fontSize: 15 }}>
                      <strong>
                        Đáp án chuẩn: Hành động {snapshot.revealedRound.correctActionId} (+60) &amp;
                        Lý giải {snapshot.revealedRound.correctReasonId} (+40) ·{' '}
                        {snapshot.revealedRound.fullScoreCount} bạn đạt trọn 100 điểm
                      </strong>
                      {snapshot.revealedRound.explanation}
                    </div>
                    <div className="feedback" data-testid="council-reason-votes" style={{ fontSize: 15 }}>
                      <strong>Lý giải được chọn</strong>
                      {snapshot.revealedRound.reasons.map(({ id, text }) => (
                        <div key={id}>
                          <b>{id}</b> · {text} ·{' '}
                          <b>
                            {snapshot.revealedRound?.kind === 'council'
                              ? (snapshot.revealedRound.reasonCounts[id] ?? 0)
                              : 0}{' '}
                            phiếu
                          </b>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'bamboo' && (
                  <div style={{ textAlign: 'center', padding: '12px 6px' }}>
                    <BambooForestCanvas
                      completedTrees={snapshot.revealedRound.completedTreesCount}
                      totalTrees={Math.max(1, snapshot.progress.competing)}
                      celebration
                    />
                    <h2 style={{ fontSize: 32, color: 'var(--deep)', margin: '18px 0 8px' }}>
                      Rừng tre Hòa bình đã hoàn thành!
                    </h2>
                    <p style={{ fontSize: 20, margin: '0 0 10px' }}>
                      <b>
                        {snapshot.revealedRound.completedTreesCount}/{snapshot.progress.competing}
                      </b>{' '}
                      cây tre đủ 6 đốt · Điểm kỹ thuật trung bình:{' '}
                      <b>{snapshot.revealedRound.averageTechPoints}/600</b>
                    </p>
                    <p style={{ fontSize: 18, fontWeight: 800, color: 'var(--red)', margin: 0 }}>
                      Sẵn sàng công bố Bục Vinh Danh từ Hạng 3 → Hạng 2 → Hạng 1!
                    </p>
                  </div>
                )}
              </div>

              <div className="prep-card" style={{ padding: 24, alignSelf: 'start' }}>
                {snapshot.revealedRound.kind === 'bamboo' ? (
                  <div style={{ textAlign: 'center', padding: '40px 16px' }}>
                    <img src="/assets/podium.svg" alt="" style={{ width: 120, height: 120 }} />
                    <h3 style={{ fontSize: 24, marginTop: 14 }}>Bục trao giải đang chờ mở</h3>
                    <p style={{ fontSize: 16, color: 'var(--muted)' }}>
                      Thứ hạng cuối cùng đang được giữ bí mật cho màn vinh danh!
                    </p>
                  </div>
                ) : (
                  <>
                    <h3 className="ui-inline-icon-text" style={{ fontSize: 22, marginTop: 0 }}>
                      <GameIcon name="trophy" size={22} />
                      <span>Top 5 hiện tại</span>
                    </h3>
                    <RankList entries={snapshot.top5} largeText />
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 7. PROJECTOR FINISHED PODIUM WITH STAGE SPOTLIGHTS */}
        {snapshot.phase === 'finished' && (
          <section className="screen complete-screen projector-podium-screen" style={{ paddingTop: 18, width: '100%' }}>
            <div className="podium-spotlights" aria-hidden="true">
              <div className={`podium-beam beam-left${podiumStep >= 2 ? ' is-lit' : ''}`} />
              <div className={`podium-beam beam-center${podiumStep >= 3 ? ' is-lit' : ''}`} />
              <div className={`podium-beam beam-right${podiumStep >= 1 ? ' is-lit' : ''}`} />
            </div>

            <div className="projector-podium-content">
              <img
                src="/assets/podium.svg"
                alt="Bục trao giải"
                className="podium-emblem"
                style={{ width: 'clamp(52px, 7.5vh, 86px)', height: 'auto' }}
              />
              <span className="eyebrow" style={{ fontSize: 12.5, marginTop: 8 }}>
                {snapshot.finishReason === 'host_early'
                  ? `TỔNG KẾT PHIÊN HỌC (ĐÃ CHỐT ${snapshot.committedQuizCount}/15 CÂU)`
                  : 'VINH DANH SỨ GIẢ HÒA BÌNH XUẤT SẮC NHẤT'}
              </span>
              <h1 className="podium-title">
                BẢNG VÀNG <em>ĐOÀN KẾT NĂM CHÂU</em>
              </h1>

              {snapshot.committedRoundCount === 0 ? (
                <div className="prep-card" style={{ maxWidth: 640, marginTop: 16 }}>
                  <h3>Buổi học kết thúc tại sảnh chờ</h3>
                  <p>
                    Đã ghi nhận {snapshot.progress.joined} sinh viên tham gia điểm danh (chưa mở vòng
                    tính điểm).
                  </p>
                </div>
              ) : (
                <>
                  {podiumStep < 3 && (
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setPodiumStep(3)}
                      style={{ marginBottom: 14 }}
                    >
                      <GameIcon name="fast-forward" size={15} />
                      Hiện ngay toàn bộ bục giải
                    </button>
                  )}

                  <div data-testid="projector-podium" className="podium-stage">
                    {([2, 1, 3] as const).map((targetRank) => {
                      const group = snapshot.podium.find((g) => g.rank === targetRank)
                      const revealed =
                        (targetRank === 3 && podiumStep >= 1) ||
                        (targetRank === 2 && podiumStep >= 2) ||
                        (targetRank === 1 && podiumStep >= 3)

                      return (
                        <div
                          key={targetRank}
                          data-testid={`podium-rank-${targetRank}`}
                          className="podium-col"
                          style={{
                            opacity: revealed ? 1 : 0.12,
                            transform: revealed ? 'translateY(0)' : 'translateY(14px)',
                          }}
                        >
                          <div className={`podium-card rank-${targetRank}`}>
                            <div className={`podium-medallion rank-${targetRank}`} aria-hidden="true">
                              {targetRank === 1 ? <GameIcon name="crown" size={26} /> : targetRank}
                            </div>
                            {group && group.entries.length > 0 ? (
                              <div
                                className="podium-winners"
                                role="region"
                                aria-label={`Hạng ${targetRank}, ${group.entries.length} sinh viên`}
                                tabIndex={group.entries.length > 3 ? 0 : undefined}
                              >
                                {group.entries.map((winner) => (
                                  <div key={winner.participantId} style={{ marginTop: 6 }}>
                                    <div
                                      style={{
                                        fontWeight: 900,
                                        fontSize: targetRank === 1 ? 22 : 18,
                                        color: 'var(--deep)',
                                        lineHeight: 1.3,
                                      }}
                                    >
                                      {winner.displayName}
                                    </div>
                                    <div
                                      style={{
                                        fontWeight: 800,
                                        color: 'var(--red)',
                                        fontSize: 16,
                                        marginTop: 2,
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {winner.totalScore} điểm
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ color: 'var(--muted)', fontSize: 14, marginTop: 10 }}>
                                {snapshot.progress.competing >= targetRank
                                  ? '(Đồng hạng bậc trên)'
                                  : '(Chưa có người chơi)'}
                              </div>
                            )}
                          </div>
                          <div className={`podium-pedestal rank-${targetRank}`}>
                            HẠNG {targetRank}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {podiumStep >= 3 && snapshot.honors && (
                    <div className="projector-honors-grid">
                      {snapshot.honors.longestCombo && (
                        <div className="b-stat">
                          <small className="ui-inline-icon-text">
                            <GameIcon name="flame" size={13} />
                            CHUỖI ĐÚNG DÀI NHẤT
                          </small>
                          <b style={{ fontSize: 18 }}>
                            {snapshot.honors.longestCombo.displayName} (x
                            {snapshot.honors.longestCombo.value})
                          </b>
                        </div>
                      )}
                      {snapshot.honors.biggestClimber && (
                        <div className="b-stat">
                          <small className="ui-inline-icon-text">
                            <GameIcon name="rocket-climb" size={13} />
                            BỨT PHÁ NHIỀU BẬC NHẤT
                          </small>
                          <b style={{ fontSize: 18 }}>
                            {snapshot.honors.biggestClimber.displayName} (↑
                            {snapshot.honors.biggestClimber.value} bậc)
                          </b>
                        </div>
                      )}
                      {snapshot.honors.straightestBamboo && (
                        <div className="b-stat">
                          <small className="ui-inline-icon-text">
                            <GameIcon name="bamboo" size={13} />
                            TRE THẲNG NHẤT
                          </small>
                          <b style={{ fontSize: 18 }}>
                            {snapshot.honors.straightestBamboo.displayName} (
                            {snapshot.honors.straightestBamboo.techScore}/600)
                          </b>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}
      </main>

      <footer>
        <span>★ ĐOÀN KẾT · HỢP TÁC · HỮU NGHỊ ★</span>
        <span>HỌC TẬP TƯ TƯỞNG HỒ CHÍ MINH</span>
      </footer>
    </div>
  )
}
