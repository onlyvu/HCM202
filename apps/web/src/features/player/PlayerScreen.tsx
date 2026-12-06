import React, { useEffect, useMemo, useRef, useState } from 'react'
import type {
  CommandAck,
  LobbyEmote,
  PlayerRoomSnapshot,
} from '../../../../../packages/contracts/index.ts'
import { createCommandId, useRoomRealtime } from '../../realtime/client.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { AudioController } from '../../ui/AudioController.ts'
import { HeaderStats } from '../../ui/HeaderStats.tsx'
import { StageMap } from '../../ui/StageMap.tsx'
import { AnswerGrid } from '../../ui/AnswerGrid.tsx'
import { TimerBar } from '../../ui/TimerBar.tsx'
import { RankList, formatRankDeltaLabel } from '../../ui/RankList.tsx'
import { ConnectionBanner } from '../../ui/ConnectionBanner.tsx'
import { GameIcon, StageBadge } from '../../ui/GameIcons.tsx'
import { MinigameBriefingCard } from '../../ui/MinigameBriefingCard.tsx'
import { PeaceFlightCanvas } from '../../ui/PeaceFlightCanvas.tsx'
import { prefersReducedMotion, triggerConfetti, triggerFloatingPoints } from '../../ui/effects.ts'
import { BambooGameView, CouncilGameView, FlightGameView, PairsGameView } from './MinigameViews.tsx'
import { CertificateCanvas } from '../results/CertificateCanvas.tsx'

function useRollingNumber(target: number): number {
  const [display, setDisplay] = useState<number>(target)
  const currentRef = useRef<number>(target)

  useEffect(() => {
    if (prefersReducedMotion() || currentRef.current === target) {
      currentRef.current = target
      setDisplay(target)
      return
    }
    const start = currentRef.current
    const diff = target - start
    const durationMs = 380
    const startAt = performance.now()
    let rafId = 0

    const step = (now: number) => {
      const p = Math.min(1, (now - startAt) / durationMs)
      const eased = 1 - Math.pow(1 - p, 3)
      const val = Math.round(start + diff * eased)
      currentRef.current = val
      setDisplay(val)
      if (p < 1) {
        rafId = window.requestAnimationFrame(step)
      }
    }

    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [target])

  return display
}

export interface PlayerScreenProps {
  roomId: string
  initialSnapshot?: PlayerRoomSnapshot | null
  onExitToJoin: () => void
}

export function PlayerScreen({
  roomId,
  initialSnapshot = null,
  onExitToJoin,
}: PlayerScreenProps) {
  const audio = useMemo(() => new AudioController('player'), [])
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted())
  const [lobbyTab, setLobbyTab] = useState<'role' | 'prep'>('role')
  const [pendingOption, setPendingOption] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState<{ roundId: string; optionIndex: number } | null>(null)
  const answerInFlight = useRef<string | null>(null)
  const lastQuizFeedback = useRef<string | null>(null)
  const [countdownSec, setCountdownSec] = useState<number>(3)
  const [kickedMsg, setKickedMsg] = useState<string | null>(null)
  const [emoteSentNotice, setEmoteSentNotice] = useState<string>('')
  const [briefingReadyKey, setBriefingReadyKey] = useState<string | null>(null)
  const celebratedStageRef = useRef<number>(-1)
  const celebratedFinishRef = useRef<boolean>(false)
  const lastFlightRevealSoundRef = useRef<string | null>(null)

  const {
    snapshot,
    connectionState,
    errorMessage,
    refreshSnapshot,
    emitSocketWithFallback,
  } = useRoomRealtime<PlayerRoomSnapshot>({
    role: 'player',
    roomId,
    audio,
    initialSnapshot,
    onKicked: (msg) => setKickedMsg(msg),
  })

  const animatedHudScore = useRollingNumber(snapshot?.self.totalScore ?? 0)

  useEffect(() => {
    setPendingOption(null)
  }, [snapshot?.activeRound?.roundId, snapshot?.phase])

  useEffect(() => {
    if (snapshot?.phase !== 'countdown' || !snapshot.countdownEndsAt) return
    const update = () => {
      const left = Math.max(1, Math.ceil((snapshot.countdownEndsAt! - globalServerClock.now()) / 1000))
      setCountdownSec(left)
    }
    update()
    const id = window.setInterval(update, 100)
    return () => window.clearInterval(id)
  }, [snapshot?.phase, snapshot?.countdownEndsAt])

  useEffect(() => {
    if (!snapshot) return
    if (
      snapshot.phase === 'stage' &&
      snapshot.stageMode === 'milestone' &&
      celebratedStageRef.current !== snapshot.currentStageIndex
    ) {
      celebratedStageRef.current = snapshot.currentStageIndex
      triggerConfetti(28)
    }
    if (snapshot.phase === 'finished' && !celebratedFinishRef.current) {
      celebratedFinishRef.current = true
      if (snapshot.committedRoundCount > 0) {
        triggerConfetti(48)
      }
    }
  }, [snapshot])

  const handleToggleAudio = () => {
    if (muted) {
      void audio.unlock().then(() => setMuted(audio.isMuted()))
    } else {
      audio.setMuted(true)
      setMuted(true)
    }
  }

  const questionState = snapshot?.myRoundState?.kind === 'question' ? snapshot.myRoundState : null
  const activeQuestionId = snapshot?.activeRound?.kind === 'question' ? snapshot.activeRound.roundId : null
  const submittedOption =
    questionState?.submittedOptionIndex ??
    (activeQuestionId && submitted?.roundId === activeQuestionId ? submitted.optionIndex : null)

  useEffect(() => {
    if (
      snapshot?.phase !== 'reveal' ||
      snapshot.revealedRound?.kind !== 'question' ||
      !questionState ||
      questionState.roundId === lastQuizFeedback.current
    ) {
      return
    }
    lastQuizFeedback.current = questionState.roundId
    if (questionState.submittedOptionIndex === null) return
    audio.play(questionState.answeredCorrect ? 'correct' : 'wrong')
    if (questionState.answeredCorrect) {
      if ((snapshot.self.combo ?? 0) >= 3) audio.playSfx('combo_up')
      triggerFloatingPoints('+' + (questionState.awardedPoints ?? 0))
    }
  }, [audio, questionState, snapshot?.phase, snapshot?.revealedRound?.kind, snapshot?.self.combo])

  useEffect(() => {
    if (
      snapshot?.phase !== 'reveal' ||
      snapshot.revealedRound?.kind !== 'flight' ||
      snapshot.myRoundState?.kind !== 'flight'
    ) {
      return
    }
    if (lastFlightRevealSoundRef.current === snapshot.revealedRound.roundId) return
    lastFlightRevealSoundRef.current = snapshot.revealedRound.roundId
    if (snapshot.myRoundState.caughtSpies) {
      audio.playSfx('mission_clear')
      triggerConfetti(28)
      triggerFloatingPoints('+100')
    } else {
      audio.playSfx('turbulence')
      if ((snapshot.myRoundState.awardedPoints ?? 0) < 0) {
        triggerFloatingPoints(String(snapshot.myRoundState.awardedPoints), true)
      }
    }
  }, [audio, snapshot?.myRoundState, snapshot?.phase, snapshot?.revealedRound])

  const handleSendLobbyEmote = async (emote: LobbyEmote, label: string) => {
    audio.playSfx('lobby_emote')
    setEmoteSentNotice(`Đã gửi "${label}" lên màn chiếu!`)
    window.setTimeout(() => setEmoteSentNotice(''), 2000)
    await emitSocketWithFallback('player.lobby.emote', 'lobby-emote', { emote }).catch(() => {})
  }

  const handleSelectAnswer = async (optionIndex: number) => {
    if (!activeQuestionId || submittedOption !== null || answerInFlight.current === activeQuestionId) return
    audio.playSfx('quiz_lock')
    answerInFlight.current = activeQuestionId
    setPendingOption(optionIndex)
    try {
      const ack = await emitSocketWithFallback<CommandAck>('player.answer', 'answer', {
        roundId: activeQuestionId,
        optionIndex,
        commandId: createCommandId('ans'),
      })
      if (ack.ok) setSubmitted({ roundId: activeQuestionId, optionIndex })
      await refreshSnapshot()
    } finally {
      if (answerInFlight.current === activeQuestionId) {
        answerInFlight.current = null
        setPendingOption(null)
      }
    }
  }

  if (kickedMsg) {
    return (
      <div className="app-shell">
        <HeaderStats stats={[{ label: 'TRẠNG THÁI', value: 'ĐÃ RỜI PHÒNG' }]} />
        <main>
          <section className="screen complete-screen">
            <div className="brand-medallion" style={{ width: 68, height: 68, marginBottom: 14 }}>
              <GameIcon name="exit-door" size={34} />
            </div>
            <h2 style={{ color: 'var(--deep)' }}>{kickedMsg}</h2>
            <button type="button" className="primary-btn" onClick={onExitToJoin}>
              Quay lại trang tham gia
            </button>
          </section>
        </main>
      </div>
    )
  }

  if (!snapshot) {
    return (
      <div className="app-shell">
        <HeaderStats stats={[{ label: 'PHÒNG', value: '...' }]} />
        <ConnectionBanner
          state={connectionState}
          errorMessage={errorMessage}
          onRetry={() => void refreshSnapshot()}
        />
        <main>
          <section className="screen complete-screen">
            <p style={{ fontWeight: 700, color: 'var(--deep)' }}>
              {errorMessage ?? 'Đang tải phiên chơi của bạn...'}
            </p>
            {errorMessage && (
              <button type="button" className="primary-btn" onClick={onExitToJoin}>
                Nhập lại mã PIN (/join)
              </button>
            )}
          </section>
        </main>
      </div>
    )
  }

  const { self } = snapshot
  const currentStage = snapshot.stages[snapshot.currentStageIndex] ?? snapshot.stages[0]!

  return (
    <div className="app-shell player-live-shell">
      <HeaderStats
        subtitle={`PHÒNG ${snapshot.pin} · ${self.displayName}`}
        stats={[
          { label: 'ĐIỂM SỐ', value: String(animatedHudScore).padStart(4, '0') },
          { label: 'COMBO', value: `x${self.combo}`, hot: self.combo >= 2 },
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

      <main>
        {/* 1. LOBBY: Role Greeting + Study Guide while waiting for Host */}
        {snapshot.phase === 'lobby' && (
          <section className="screen" style={{ paddingTop: 20 }}>
            <div data-testid="player-lobby-banner" className="player-lobby-card">
              <div className="ui-row-between">
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="ui-pill ui-pill-green">
                      <span className="status-dot online" aria-hidden="true" />
                      ĐÃ VÀO PHÒNG · PIN {snapshot.pin}
                    </span>
                    <span className="ui-pill ui-pill-neutral">MSSV: {self.mssv}</span>
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      color: 'var(--deep)',
                      fontSize: 16,
                      marginTop: 8,
                      lineHeight: 1.35,
                    }}
                  >
                    {snapshot.title}
                  </div>
                  <div
                    className="ui-inline-helper"
                    style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4, lineHeight: 1.5 }}
                  >
                    <GameIcon name="clock" size={14} />
                    <span>
                      Đang chờ quản trị viên bắt đầu trận ({snapshot.progress.joined} bạn trong
                      sảnh). Tới giờ màn hình sẽ tự chuyển ngay.
                    </span>
                  </div>
                </div>
                <div className="player-lobby-tabs" aria-label="Chế độ sảnh chờ">
                  <button
                    type="button"
                    aria-pressed={lobbyTab === 'role'}
                    className={`player-lobby-tab${lobbyTab === 'role' ? ' active' : ''}`}
                    onClick={() => setLobbyTab('role')}
                  >
                    <span className="ui-inline-icon-text">
                      <GameIcon name="dove" size={14} />
                      <span>Vai sứ giả</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={lobbyTab === 'prep'}
                    className={`player-lobby-tab${lobbyTab === 'prep' ? ' active' : ''}`}
                    onClick={() => setLobbyTab('prep')}
                  >
                    <span className="ui-inline-icon-text">
                      <GameIcon name="book" size={14} />
                      <span>Ôn tập nhanh</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {lobbyTab === 'role' ? (
              <div className="role-screen">
                <div className="ambassador-art big">
                  <span className="eyebrow">NHÂN VẬT CỦA BẠN</span>
                  <h2 id="roleHello">Xin chào, {self.displayName}!</h2>
                  <p className="amb-text">
                    Bạn trong vai <b>sứ giả hòa bình</b>, bắt đầu từ Việt Nam và thực hiện chuyến
                    hành trình qua 5 châu lục cùng cả lớp để xây dựng mạng lưới đoàn kết quốc tế.
                  </p>
                  <img
                    src="/assets/ambassador.svg"
                    alt="Nhân vật sứ giả hòa bình"
                    className="amb-svg"
                  />
                  <div className="amb-name">SỨ GIẢ HÒA BÌNH · MSSV {self.mssv}</div>

                  {/* Interactive 2D Lobby Reactions sent live to Projector Plaza */}
                  <div className="lobby-emote-bar" aria-label="Gửi tín hiệu lên màn chiếu">
                    <span className="lobby-emote-title">THẢ TÍN HIỆU LÊN MÀN CHIẾU</span>
                    <div className="lobby-emote-actions">
                      {(
                        [
                          ['wave', 'Vẫy chào', 'star'],
                          ['dove', 'Bồ câu trắng', 'dove'],
                          ['olive', 'Nhành ô-liu', 'spark'],
                          ['lantern', 'Đèn lồng', 'flame'],
                        ] as const
                      ).map(([code, label, icon]) => (
                        <button
                          key={code}
                          type="button"
                          className="lobby-emote-btn"
                          data-testid={`lobby-emote-${code}`}
                          onClick={() => void handleSendLobbyEmote(code, label)}
                        >
                          <GameIcon name={icon} size={15} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    {emoteSentNotice && (
                      <div role="status" className="lobby-emote-toast">
                        {emoteSentNotice}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => setLobbyTab('prep')}
                  >
                    XEM HƯỚNG DẪN &amp; ÔN TẬP →
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ maxWidth: 980, margin: '0 auto' }}>
                <div className="council-scroll-card" style={{ marginTop: 0 }}>
                  <div className="council-scroll-head">
                    <GameIcon name="target" size={15} />
                    <span>Nhiệm vụ của Sứ giả Hòa bình</span>
                  </div>
                  <p>
                    Vượt qua 5 chặng câu hỏi tình huống và 4 minigame tranh top, thu thập{' '}
                    <b>5 biểu tượng đoàn kết</b> và mở khóa thông điệp cuối cùng:{' '}
                    <b>SỨC MẠNH ĐOÀN KẾT QUỐC TẾ</b>.
                  </p>
                </div>
                <div className="prep-grid">
                  <div className="prep-card">
                    <h3 className="ui-inline-icon-text">
                      <GameIcon name="gamepad" size={18} />
                      <span>Luật thi đấu trực tiếp</span>
                    </h3>
                    <ol>
                      <li>
                        Cả lớp cùng trả lời <b>15 câu hỏi</b> qua 5 chặng theo hiệu lệnh của quản
                        trị viên ({snapshot.questionDurationSec} giây/câu).
                      </li>
                      <li>
                        Trả lời đúng nhận <b>50–100 điểm</b> theo tốc độ, cộng thưởng{' '}
                        <b>Combo tối đa +20 điểm/câu</b>.
                      </li>
                      <li>
                        Mỗi câu chỉ được nộp <b>một đáp án</b>. Kết quả hiện khi cả lớp đã nộp,
                        hết giờ hoặc quản trị viên chốt câu.
                      </li>
                      <li>
                        Trả lời sai trừ nhẹ <b>−10 điểm</b>, hết giờ không nộp <b>−15 điểm</b>{' '}
                        (không âm điểm Quiz và không trừ vào điểm Minigame).
                      </li>
                      <li>
                        <b>4 Minigame tranh top (tối đa 400 điểm):</b> Ghép nhịp Nội lực × Ngoại
                        lực (sau Chặng 1), Chuyến bay Hòa bình (sau Chặng 2), Bàn tròn sứ giả
                        (sau Chặng 3) và Trồng tre hòa bình (sau Chặng 5).
                      </li>
                    </ol>
                  </div>
                  <div className="prep-card">
                    <h3 className="ui-inline-icon-text">
                      <GameIcon name="book" size={18} />
                      <span>Ôn tập nhanh: Nội lực × Ngoại lực</span>
                    </h3>
                    <ul>
                      <li>
                        <b>Vai trò:</b> kết hợp sức mạnh dân tộc với sức mạnh thời đại; mở rộng
                        hợp tác quốc tế để bồi đắp và nâng cao nội lực trong nước.
                      </li>
                      <li>
                        <b>Độc lập, tự chủ ≠ biệt lập:</b> chủ động lựa chọn lĩnh vực hợp tác phù
                        hợp mục tiêu quốc gia, không đóng cửa nhưng cũng không lệ thuộc đối tác.
                      </li>
                      <li>
                        <b>Tự chủ trong hợp tác:</b> nhận nguồn lực bên ngoài để tăng cường nhân
                        lực, công nghệ và năng lực quản lý, không để ngoại lực thay thế nội lực.
                      </li>
                      <li>
                        <b>Hợp tác có nguyên tắc:</b> kiên trì bảo vệ lợi ích dân tộc đi đôi với
                        tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác.
                      </li>
                      <li>
                        <b>Lợi ích chung &amp; đa phương:</b> tìm mẫu số lợi ích chung để cùng
                        giải quyết các vấn đề xuyên biên giới và xây dựng môi trường hòa bình.
                      </li>
                      <li>
                        <b>Chuỗi tư duy cốt lõi:</b> đoàn kết quốc tế → tranh thủ ngoại lực →
                        tăng cường nội lực → thực hiện mục tiêu đất nước.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 2. COUNTDOWN 3-2-1 */}
        {snapshot.phase === 'countdown' && (
          <section className="screen complete-screen">
            <span className="eyebrow">CHUẨN BỊ XUẤT PHÁT</span>
            <div className="countdown-stage">
              <div className="countdown-ring" aria-hidden="true" />
              <div className="countdown-ring-inner" aria-hidden="true" />
              <h1 className="countdown-num">{countdownSec}</h1>
            </div>
            <p className="final-quote">Hành trình kết nối năm châu sắp bắt đầu!</p>
          </section>
        )}

        {/* 3. STAGE INTRO, MILESTONE, OR MINIGAME BRIEFING */}
        {snapshot.phase === 'stage' && (
          <section className="screen map-screen">
            {snapshot.stageMode === 'minigame_intro' && snapshot.upcomingMinigame ? (
              (() => {
                const readyKey = `${snapshot.currentStageIndex}:${snapshot.upcomingMinigame.minigame}`
                const isReady = briefingReadyKey === readyKey
                return (
                  <div style={{ maxWidth: 960, margin: '0 auto' }}>
                    <MinigameBriefingCard
                      briefing={snapshot.upcomingMinigame}
                      mode="player"
                      playerReady={isReady}
                      onTogglePlayerReady={() => {
                        audio.playSfx(isReady ? 'tile_pop' : 'quiz_lock')
                        setBriefingReadyKey(isReady ? null : readyKey)
                      }}
                    />
                  </div>
                )
              })()
            ) : snapshot.stageMode === 'milestone' ? (
              <div style={{ maxWidth: 980, margin: '0 auto' }}>
                <div
                  className="modal-card"
                  style={{ maxWidth: '100%', marginBottom: 24, border: '2px solid #f3c65e' }}
                >
                  <div className="badge-ring">
                    <StageBadge index={currentStage.index} size={84} active />
                  </div>
                  <span className="eyebrow">HOÀN THÀNH CHẶNG {currentStage.index + 1}/5</span>
                  <h2>Huy hiệu Bảo vệ Hòa bình · {currentStage.name}</h2>
                  <p>
                    Chúc mừng bạn đã hoàn thành chặng {currentStage.name}! Đã thu thập{' '}
                    <b>{self.earnedBadges.length}/5</b> huy hiệu.
                  </p>
                  {snapshot.stageClimber && (
                    <p
                      className="ui-inline-icon-text"
                      style={{ fontWeight: 800, color: 'var(--green)', justifyContent: 'center' }}
                    >
                      <GameIcon name="rocket-climb" size={16} />
                      <span>
                        Bứt phá nổi bật: {snapshot.stageClimber.displayName} (↑
                        {snapshot.stageClimber.climbed} bậc)
                      </span>
                    </p>
                  )}
                  {snapshot.upcomingMinigame && (
                    <div className="milestone-next-teaser" style={{ marginTop: 12 }}>
                      <GameIcon name="spark" size={15} />
                      <span>
                        Sắp mở trang hướng dẫn Minigame: <b>{snapshot.upcomingMinigame.title}</b>
                      </span>
                    </div>
                  )}
                </div>

                <div className="prep-grid">
                  <div className="prep-card">
                    <h3 className="ui-inline-icon-text">
                      <GameIcon name="trophy" size={18} />
                      <span>Top 5 sau Chặng {currentStage.index + 1}</span>
                    </h3>
                    <RankList
                      entries={snapshot.top5}
                      highlightParticipantId={self.participantId}
                      selfFallback={self}
                    />
                  </div>
                  <div>
                    <StageMap
                      stages={snapshot.stages}
                      currentStageIndex={Math.min(4, currentStage.index + 1)}
                      earnedBadges={self.earnedBadges}
                    />
                  </div>
                </div>
                <p className="cert-msg ui-inline-icon-text" style={{ marginTop: 16, justifyContent: 'center', display: 'flex' }}>
                  <GameIcon name="clock" size={14} />
                  <span>Đang chờ quản trị viên mở thử thách tiếp theo...</span>
                </p>
              </div>
            ) : (
              <>
                <div className="section-heading">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <StageBadge index={currentStage.index} size={52} active />
                    <div>
                      <span className="eyebrow">
                        CHẶNG {currentStage.index + 1}/5 · {currentStage.name.toUpperCase()}
                      </span>
                      <h2>{currentStage.title}</h2>
                    </div>
                  </div>
                  <p>{currentStage.desc}</p>
                </div>
                <StageMap
                  stages={snapshot.stages}
                  currentStageIndex={currentStage.index}
                  earnedBadges={self.earnedBadges}
                  footerActions={
                    <span className="ui-inline-icon-text" style={{ fontWeight: 800, color: 'var(--deep)', fontSize: 13 }}>
                      <GameIcon name="clock" size={15} />
                      <span>Chờ quản trị viên mở câu hỏi...</span>
                    </span>
                  }
                />
              </>
            )}
          </section>
        )}

        {/* 4. LIVE QUIZ QUESTION */}
        {snapshot.phase === 'question' &&
          snapshot.activeRound?.kind === 'question' && (
            <section id="quizScreen" className="screen quiz-screen">
              <div className="quiz-top">
                <div className="stage-label" id="stageLabel">
                  CHẶNG {snapshot.activeRound.stageIndex + 1} · {currentStage.name.toUpperCase()}
                </div>
                <div className="question-count" id="questionCount">
                  CÂU {snapshot.activeRound.questionInStage + 1}/3 (TỔNG{' '}
                  {snapshot.activeRound.globalQuestionIndex + 1}/15)
                </div>
              </div>
              <div className="quiz-progress">
                <div
                  id="quizProgressBar"
                  style={{
                    width: `${((snapshot.activeRound.globalQuestionIndex + 1) / 15) * 100}%`,
                  }}
                />
              </div>

              <div className="quiz-layout">
                <aside className="quiz-aside">
                  <div className="quiz-aside-main">
                    <div className="stage-emblem" id="stageEmoji">
                      <StageBadge index={currentStage.index} size={46} active />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span className="eyebrow">CHẶNG HIỆN TẠI</span>
                      <h2 id="stageTitle">{currentStage.title}</h2>
                    </div>
                  </div>
                  <div className="quiz-aside-extra">
                    <p id="stageDescription">{currentStage.desc}</p>
                    <div className="ambassador-companion">
                      <img src="/assets/ambassador.svg" alt="" aria-hidden="true" />
                      <div className="ambassador-companion-copy">
                        <b>{submittedOption !== null ? 'Đã khóa lựa chọn' : 'Nhịp đồng hành'}</b>
                        {submittedOption !== null
                          ? 'Giữ vững tâm thế chờ cả lớp mở đáp án!'
                          : self.combo >= 2
                            ? `Đang giữ chuỗi x${self.combo} — trả lời chuẩn để nhận thưởng combo.`
                            : 'Đọc kỹ câu hỏi rồi chốt phương án chắc tay nhất.'}
                      </div>
                    </div>
                    <div className="aside-tip">
                      ✦ Đã hoàn tất: {snapshot.progress.completedRound}/{snapshot.progress.competing}{' '}
                      bạn trong lớp.
                    </div>
                  </div>
                  <span
                    className="ui-pill quiz-aside-mobile-pill"
                    style={{
                      background: 'rgba(255, 248, 233, 0.16)',
                      borderColor: 'rgba(243, 198, 94, 0.45)',
                      color: '#fff8e9',
                    }}
                  >
                    {snapshot.progress.completedRound}/{snapshot.progress.competing} đã nộp
                  </span>
                </aside>

                <div className="question-panel">
                  <span className="eyebrow">THỬ THÁCH TRI THỨC</span>
                  <TimerBar
                    deadlineMs={snapshot.activeRound.deadline}
                    durationMs={snapshot.activeRound.durationMs}
                  />
                  <h2 id="questionText" className="question">
                    {snapshot.activeRound.prompt}
                  </h2>

                  <AnswerGrid
                    options={snapshot.activeRound.options}
                    submittedOption={submittedOption}
                    pendingOption={pendingOption}
                    onSelect={(idx) => void handleSelectAnswer(idx)}
                  />

                  {submittedOption !== null && (
                    <div id="feedback" className="feedback wait" role="status">
                      <strong>✓ Đã nộp đáp án</strong>
                      Chờ chốt câu để xem kết quả.
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

        {/* 5. FOUR MINIGAMES */}
        {snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'pairs' && (
          <PairsGameView
            round={snapshot.activeRound}
            initialState={
              snapshot.myRoundState?.kind === 'pairs' ? snapshot.myRoundState : null
            }
            audio={audio}
            muted={muted}
            onToggleAudio={handleToggleAudio}
            onSendDraft={(payload) =>
              emitSocketWithFallback('player.minigame.draft', 'minigame-draft', payload)
            }
          />
        )}

        {snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'flight' && (
          <FlightGameView
            round={snapshot.activeRound}
            initialState={
              snapshot.myRoundState?.kind === 'flight' ? snapshot.myRoundState : null
            }
            audio={audio}
            muted={muted}
            onToggleAudio={handleToggleAudio}
            onSendAction={(payload) =>
              emitSocketWithFallback('player.flight.action', 'flight-action', payload)
            }
          />
        )}

        {snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'council' && (
          <CouncilGameView
            round={snapshot.activeRound}
            initialState={
              snapshot.myRoundState?.kind === 'council' ? snapshot.myRoundState : null
            }
            audio={audio}
            muted={muted}
            onToggleAudio={handleToggleAudio}
            onSendDraft={(payload) =>
              emitSocketWithFallback('player.minigame.draft', 'minigame-draft', payload)
            }
          />
        )}

        {snapshot.phase === 'minigame' && snapshot.activeRound?.kind === 'bamboo' && (
          <BambooGameView
            round={snapshot.activeRound}
            ranked={snapshot.bambooRanked}
            initialState={
              snapshot.myRoundState?.kind === 'bamboo' ? snapshot.myRoundState : null
            }
            competingCount={snapshot.progress.competing}
            audio={audio}
            onDropSegment={(payload) =>
              emitSocketWithFallback('player.bamboo.drop', 'bamboo-drop', payload)
            }
          />
        )}

        {/* 6. REVEAL: Explanation, Score Breakdown & Personal Rank */}
        {snapshot.phase === 'reveal' && snapshot.revealedRound && (
          <section className="screen quiz-screen">
            <div className="prep-grid" style={{ maxWidth: 1050, margin: '0 auto' }}>
              <div className="question-panel">
                <span className="eyebrow">KẾT QUẢ VÒNG VỪA CHỐT</span>

                {snapshot.revealedRound.kind === 'question' && (
                  <>
                    <h2 style={{ fontSize: 20 }}>{snapshot.revealedRound.prompt}</h2>
                    <AnswerGrid
                      options={snapshot.revealedRound.options}
                      correctIndex={snapshot.revealedRound.correctIndex}
                      lockedWrongOptions={
                        snapshot.myRoundState?.kind === 'question'
                          ? snapshot.myRoundState.lockedWrongOptions
                          : []
                      }
                      readOnly
                    />
                    <div
                      id="feedback"
                      className={`feedback ${
                        snapshot.myRoundState?.kind === 'question'
                          ? snapshot.myRoundState.answeredCorrect
                            ? 'ok'
                            : 'err'
                          : ''
                      }`}
                    >
                      <strong
                        style={{
                          color:
                            snapshot.myRoundState?.kind === 'question' &&
                            !snapshot.myRoundState.answeredCorrect
                              ? 'var(--red)'
                              : 'var(--green)',
                        }}
                      >
                        {snapshot.myRoundState?.kind === 'question'
                          ? snapshot.myRoundState.timedOut
                            ? 'Chưa nộp đáp án · ' +
                              ((snapshot.myRoundState.awardedPoints ?? 0) === 0
                                ? '0 điểm (không âm điểm Quiz)'
                                : `${snapshot.myRoundState.awardedPoints} điểm`)
                            : !snapshot.myRoundState.answeredCorrect
                              ? '✕ Trả lời sai · ' +
                                ((snapshot.myRoundState.awardedPoints ?? 0) === 0
                                  ? '0 điểm (không âm điểm Quiz)'
                                  : `${snapshot.myRoundState.awardedPoints} điểm`)
                              : '✓ Chính xác! +' +
                                (snapshot.myRoundState.awardedPoints ?? 0) +
                                ' điểm (Cơ bản: +' +
                                (snapshot.myRoundState.basePoints ?? 0) +
                                (snapshot.myRoundState.bonusPoints
                                  ? ' · Combo: +' + snapshot.myRoundState.bonusPoints
                                  : '') +
                                ')'
                          : 'Kết quả câu hỏi'}
                      </strong>
                      {snapshot.revealedRound.explanation}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'pairs' && (
                  <>
                    <h2>{snapshot.revealedRound.title}</h2>
                    <div className="feedback ok" style={{ marginBottom: 14 }}>
                      <strong>
                        Bạn đạt +
                        {snapshot.myRoundState?.kind === 'pairs'
                          ? (snapshot.myRoundState.awardedPoints ?? 0)
                          : 0}
                        /100 điểm
                      </strong>
                      {snapshot.revealedRound.highlightNote}
                    </div>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {snapshot.revealedRound.correctPairs.map((cp, idx) => {
                        const lTxt =
                          snapshot.revealedRound?.kind === 'pairs'
                            ? snapshot.revealedRound.leftItems.find((l) => l.id === cp.leftId)?.text
                            : ''
                        const rTxt =
                          snapshot.revealedRound?.kind === 'pairs'
                            ? snapshot.revealedRound.rightItems.find((r) => r.id === cp.rightId)?.text
                            : ''
                        return (
                          <div
                            key={cp.leftId}
                            style={{
                              padding: 10,
                              borderRadius: 10,
                              background: 'var(--green-soft)',
                              border: '1.5px solid var(--green-border)',
                              fontSize: 12.5,
                            }}
                          >
                            <b>
                              Cặp {idx + 1}: {lTxt} → {rTxt}
                            </b>
                            <div style={{ color: '#205e3d', marginTop: 3 }}>{cp.explanation}</div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'flight' && (
                  <>
                    <h2 className="display-section-title" style={{ marginTop: 0 }}>
                      {snapshot.revealedRound.title}
                    </h2>
                    <PeaceFlightCanvas
                      mode={
                        snapshot.myRoundState?.kind === 'flight' &&
                        snapshot.myRoundState.caughtSpies
                          ? 'clear'
                          : snapshot.myRoundState?.kind === 'flight' &&
                              (snapshot.myRoundState.awardedPoints ?? 0) > 0
                            ? 'radar_2'
                            : 'turbulence'
                      }
                      passengerCount={snapshot.revealedRound.passengers.length}
                      compact
                    />
                    {snapshot.myRoundState?.kind === 'flight' && snapshot.myRoundState.caughtSpies ? (
                      <div className="feedback ok" data-testid="flight-reveal-result" style={{ marginBottom: 14 }}>
                        <strong>
                          ✓ Hoàn thành sứ mệnh! +100 điểm — Chuyến bay Hòa bình tiếp tục hành trình an toàn!
                        </strong>
                        Bạn đã giải mã trọn vẹn 2 mật báo và vạch trần chính xác cả 2 gián điệp.
                      </div>
                    ) : snapshot.myRoundState?.kind === 'flight' &&
                      (snapshot.myRoundState.awardedPoints ?? 0) > 0 ? (
                      <div className="feedback ok" data-testid="flight-reveal-result" style={{ marginBottom: 14 }}>
                        <strong>
                          ✓ Điều tra tích cực! +{snapshot.myRoundState.awardedPoints} điểm — Đã giảm nhẹ sự cố trên chuyến bay!
                        </strong>
                        Nỗ lực giải mã mật báo và truy vết của bạn được ghi nhận điểm cộng trước khi tiếp tục sang Chặng 3.
                      </div>
                    ) : (
                      <div className="feedback err" data-testid="flight-reveal-result" style={{ marginBottom: 14 }}>
                        <strong>
                          ✕ Máy bay gặp sự cố nhiễu động!{' '}
                          {snapshot.myRoundState?.kind === 'flight' &&
                          snapshot.myRoundState.penaltyPercent &&
                          (snapshot.myRoundState.awardedPoints ?? 0) < 0
                            ? `Trừ ${snapshot.myRoundState.penaltyPercent}% (${snapshot.myRoundState.awardedPoints} điểm)`
                            : '0 điểm (không âm điểm)'}
                        </strong>
                        Chưa tìm đúng gián điệp trước khi hạ cánh. Máy bay đã ổn định trở lại để
                        tiếp tục hành trình sang Chặng 3.
                      </div>
                    )}
                    <div style={{ display: 'grid', gap: 10 }}>
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          background: 'var(--red-soft)',
                          border: '1.5px solid #e09c93',
                          fontSize: 13.5,
                        }}
                      >
                        <b style={{ color: '#9a2420' }}>Danh tính 2 gián điệp trên chuyến bay:</b>
                        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                          {snapshot.revealedRound.spyIds.map((sid) => {
                            const pass =
                              snapshot.revealedRound?.kind === 'flight'
                                ? snapshot.revealedRound.passengers.find((p) => p.passengerId === sid)
                                : undefined
                            return (
                              <li key={sid}>
                                <b>
                                  [{pass?.seatCode ?? '??'}] {pass?.displayName ?? sid}
                                </b>{' '}
                                — {pass?.cabinZone}, mang {pass?.luggage}, tuyến {pass?.route}
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          background: 'var(--green-soft)',
                          border: '1.5px solid var(--green-border)',
                          fontSize: 13,
                        }}
                      >
                        <div>
                          <b>Thông điệp ghép câu:</b> “{snapshot.revealedRound.targetSentence}”
                        </div>
                        <div style={{ marginTop: 6, color: '#205e3d' }}>
                          <b>Kiến thức đoàn kết quốc tế:</b> {snapshot.revealedRound.quizExplanation}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'council' && (
                  <>
                    <h2>{snapshot.revealedRound.title}</h2>
                    <div className="feedback ok">
                      <strong>
                        Bạn đạt +
                        {snapshot.myRoundState?.kind === 'council'
                          ? (snapshot.myRoundState.awardedPoints ?? 0)
                          : 0}
                        /100 điểm
                      </strong>
                      {snapshot.revealedRound.explanation}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'bamboo' && (
                  <>
                    <h2 className="ui-inline-icon-text">
                      <GameIcon name="bamboo" size={24} />
                      <span>Hoàn tất Trồng tre hòa bình!</span>
                    </h2>
                    <div className="feedback ok">
                      <strong>
                        Điểm kỹ thuật: {self.bambooTechScore}/600 ·{' '}
                        {snapshot.bambooRanked
                          ? `Quy đổi thi đấu: +${self.bambooScore}/100 điểm`
                          : 'Vòng luyện tập'}
                      </strong>
                      Cả lớp đã trồng xong {snapshot.revealedRound.completedTreesCount} cây tre.
                      Quản trị viên sắp mở bục trao giải chung cuộc!
                    </div>
                  </>
                )}
              </div>

              <div className="prep-card">
                <h3 className="ui-inline-icon-text">
                  <GameIcon name="chart" size={18} />
                  <span>Thứ hạng của bạn</span>
                </h3>
                {self.rank !== null && snapshot.revealedRound.kind !== 'bamboo' ? (
                  <>
                    <div
                      style={{
                        background: 'var(--gold-soft)',
                        border: '1.5px solid var(--gold-border)',
                        borderRadius: 12,
                        padding: 14,
                        marginBottom: 14,
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--deep)' }}>
                        VỊ TRÍ HIỆN TẠI: HẠNG #{self.rank} · {self.totalScore} ĐIỂM
                      </div>
                      <div style={{ fontSize: 13, marginTop: 4 }}>
                        <b>{formatRankDeltaLabel(self.isFirstRank, self.rankDelta).text}</b>
                        {' · '}
                        {self.isLeader
                          ? self.isTiedLeader
                            ? 'Bạn đang đồng dẫn đầu lớp!'
                            : 'Bạn đang dẫn đầu cả lớp!'
                          : `Cần thêm ${self.pointsToNextRank} điểm để bắt kịp bậc điểm trên`}
                      </div>
                    </div>
                    <RankList
                      entries={snapshot.top5}
                      highlightParticipantId={self.participantId}
                      selfFallback={self}
                    />
                  </>
                ) : (
                  <p className="ui-inline-icon-text" style={{ color: 'var(--muted)' }}>
                    <GameIcon name="lock" size={16} />
                    <span>Giữ kín thứ hạng chung cuộc cho tới khoảnh khắc mở bục vinh danh!</span>
                  </p>
                )}
                <div style={{ textAlign: 'center', marginTop: 14 }}>
                  <span className="ui-pill ui-pill-neutral">
                    <GameIcon name="clock" size={13} />
                    Chờ quản trị viên chuyển bước tiếp theo...
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 7. FINISHED: Final Summary, Score Breakdown & Personal PNG Certificate */}
        {snapshot.phase === 'finished' && (
          <section id="completeScreen" className="screen complete-screen">
            <div className="brand-medallion" style={{ width: 72, height: 72, marginBottom: 12, borderRadius: '50%' }}>
              <GameIcon name="globe-meridian" size={40} />
            </div>
            <span className="eyebrow">
              {snapshot.finishReason === 'host_early'
                ? 'PHIÊN HỌC ĐÃ KẾT THÚC SỚM · KẾT QUẢ CHỐT TỚI VÒNG HOÀN TẤT'
                : 'THÔNG ĐIỆP CUỐI CÙNG ĐÃ MỞ KHÓA · ĐOÀN KẾT – HỢP TÁC – PHÁT TRIỂN'}
            </span>
            <h1>
              SỨC MẠNH
              <span>
                <em>ĐOÀN KẾT QUỐC TẾ</em>
              </span>
            </h1>

            <div id="finalTokens" className="tokens final-tokens">
              {snapshot.stages.map((s) => {
                const earned = self.earnedBadges.includes(s.index)
                return (
                  <i key={s.index} className={earned ? 'earned' : ''}>
                    {earned ? <img src={`/assets/badge-${(s.index % 5) + 1}.svg`} alt="" /> : '?'}
                  </i>
                )
              })}
            </div>

            {self.straightestBambooWinner && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  background: 'var(--green-soft)',
                  border: '1.5px solid var(--green-border)',
                  borderRadius: 99,
                  padding: '6px 16px',
                  marginBottom: 14,
                  fontWeight: 800,
                  color: '#205e3d',
                  fontSize: 13,
                }}
              >
                <img
                  src="/assets/bamboo-medal.png"
                  alt="Huy chương Tre thẳng nhất"
                  width={28}
                  height={28}
                />
                Danh hiệu: Tre thẳng nhất lớp ({self.bambooTechScore}/600 điểm kỹ thuật)
              </div>
            )}

            <p className="final-quote">
              “Cách mạng Việt Nam là một bộ phận của cách mạng thế giới.”
            </p>

            {snapshot.committedRoundCount > 0 ? (
              <>
                <div className="final-score">
                  {self.rank !== null ? `HẠNG #${self.rank} · ` : ''}TỔNG ĐIỂM CHUNG CUỘC
                  <b id="finalScore">{String(self.totalScore).padStart(4, '0')}</b>
                </div>

                <div className="complete-breakdown-grid">
                  <div className="b-stat">
                    <small>
                      QUIZ ({snapshot.committedQuizCount}/{snapshot.totalQuizCount} CÂU)
                    </small>
                    <b>{self.quizScore}</b>
                  </div>
                  <div className="b-stat">
                    <small>GHÉP NHỊP</small>
                    <b>{self.pairsScore}</b>
                  </div>
                  <div className="b-stat">
                    <small>CHUYẾN BAY</small>
                    <b style={{ color: self.flightScore < 0 ? 'var(--red)' : undefined }}>
                      {self.flightScore > 0 ? `+${self.flightScore}` : self.flightScore}
                    </b>
                  </div>
                  <div className="b-stat">
                    <small>BÀN TRÒN</small>
                    <b>{self.councilScore}</b>
                  </div>
                  <div className="b-stat">
                    <small>TRỒNG TRE (KT {self.bambooTechScore})</small>
                    <b>{snapshot.bambooRanked ? self.bambooScore : 'Luyện tập'}</b>
                  </div>
                </div>
                <p
                  data-testid="score-equation-summary"
                  style={{
                    margin: '6px 0 18px',
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--muted)',
                    textAlign: 'center',
                  }}
                >
                  Tổng hợp: Quiz {self.quizScore} + Ghép nhịp {self.pairsScore}{' '}
                  {self.flightScore < 0
                    ? `− Chuyến bay ${Math.abs(self.flightScore)}`
                    : `+ Chuyến bay ${self.flightScore}`}{' '}
                  + Bàn tròn {self.councilScore}
                  {snapshot.bambooRanked ? ` + Trồng tre ${self.bambooScore}` : ''} ={' '}
                  <strong style={{ color: 'var(--deep)' }}>{self.totalScore} điểm</strong>
                </p>

                <CertificateCanvas
                  displayName={self.displayName}
                  mssv={self.mssv}
                  totalScore={self.totalScore}
                  rank={self.rank}
                  finishReason={snapshot.finishReason}
                  committedQuizCount={snapshot.committedQuizCount}
                  earnedBadgesCount={self.earnedBadges.length}
                />
              </>
            ) : (
              <div className="prep-card" style={{ maxWidth: 520, marginTop: 16 }}>
                <h3>Đã ghi nhận điểm danh tham gia</h3>
                <p>
                  Phiên học kết thúc trước khi mở câu hỏi đầu tiên. Thông tin tham gia của{' '}
                  <b>{self.displayName}</b> ({self.mssv}) đã được lưu cho quản trị viên.
                </p>
              </div>
            )}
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
