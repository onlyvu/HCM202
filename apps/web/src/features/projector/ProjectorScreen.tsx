import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectorRoomSnapshot } from '../../../../../packages/contracts/index.ts'
import { useRoomRealtime } from '../../realtime/client.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { AudioController } from '../../ui/AudioController.ts'
import { HeaderStats } from '../../ui/HeaderStats.tsx'
import { QrCodeCard } from '../../ui/QrCodeCard.tsx'
import { StageMap } from '../../ui/StageMap.tsx'
import { AnswerGrid } from '../../ui/AnswerGrid.tsx'
import { TimerBar } from '../../ui/TimerBar.tsx'
import { RankList } from '../../ui/RankList.tsx'
import { ConnectionBanner } from '../../ui/ConnectionBanner.tsx'
import { prefersReducedMotion, triggerConfetti } from '../../ui/effects.ts'

export interface ProjectorScreenProps {
  roomId: string
  screenToken: string | null
}

export function ProjectorScreen({ roomId, screenToken }: ProjectorScreenProps) {
  const audio = useMemo(() => new AudioController('screen'), [])
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted())
  const [countdownSec, setCountdownSec] = useState<number>(3)
  const [podiumStep, setPodiumStep] = useState<number>(0) // 0 -> none, 1 -> rank 3, 2 -> rank 2, 3 -> rank 1 + honors
  const celebratedRef = useRef<boolean>(false)

  const { snapshot, connectionState, errorMessage, refreshSnapshot } =
    useRoomRealtime<ProjectorRoomSnapshot>({
      role: 'screen',
      roomId,
      screenToken,
      audio,
    })

  useEffect(() => {
    const endsAt = snapshot?.countdownEndsAt
    if (snapshot?.phase !== 'countdown' || !endsAt) return
    const update = () => {
      const left = Math.ceil((endsAt - globalServerClock.now()) / 1000)
      setCountdownSec(Math.max(1, left))
      if (left > 0 && left <= 3) audio.play('countdown', `${endsAt}:${left}`)
    }
    update()
    const id = window.setInterval(update, 100)
    return () => window.clearInterval(id)
  }, [audio, snapshot?.phase, snapshot?.countdownEndsAt])

  const activeRoundId = snapshot?.activeRound?.roundId
  const playRoundTick = useCallback(
    (second: number) => audio.play('countdown', `${activeRoundId}:${second}`),
    [audio, activeRoundId],
  )

  // Sequential podium reveal 3 -> 2 -> 1 per PLAN §10 & E4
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
        triggerConfetti(50)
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

      <main>
        {/* 1. PROJECTOR LOBBY */}
        {snapshot.phase === 'lobby' && (
          <section className="screen" style={{ paddingTop: 24, width: '100%' }}>
            <div className="projector-lobby-grid">
              <div
                className="host-card"
                style={{
                  padding: 30,
                  textAlign: 'center',
                  borderWidth: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span className="eyebrow" style={{ fontSize: 13 }}>
                  QUÉT QR HOẶC NHẬP MÃ PIN ĐỂ VÀO LỚP
                </span>
                <div data-testid="projector-pin" className="projector-pin-box">
                  {snapshot.pin}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                  <QrCodeCard url={snapshot.joinUrl} pin={snapshot.pin} size={270} />
                </div>
                <div
                  className="projector-join-url"
                  style={{
                    fontSize: 'clamp(13px, 1.15vw, 19px)',
                    fontWeight: 800,
                    color: 'var(--deep)',
                    overflowWrap: 'anywhere',
                    maxWidth: '100%',
                    padding: '8px 14px',
                    background: 'var(--surface-tint)',
                    borderRadius: 10,
                    border: '1px solid var(--border-warm)',
                  }}
                >
                  {snapshot.joinUrl}
                </div>
                {snapshot.lobbyLocked && (
                  <div
                    className="ui-pill ui-pill-red"
                    style={{ marginTop: 14, padding: '8px 16px', fontSize: 14 }}
                  >
                    🔒 Sảnh đang tạm khóa
                  </div>
                )}
              </div>

              <div
                className="host-card"
                style={{
                  padding: 30,
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    paddingBottom: 16,
                    borderBottom: '1px solid var(--border-warm)',
                    marginBottom: 18,
                  }}
                >
                  <h2 style={{ margin: 0, color: 'var(--deep)', fontSize: 28 }}>
                    Sứ giả Hòa bình đã sẵn sàng ({snapshot.lobbyParticipants.length}/
                    {snapshot.capacity})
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
                          Chờ các Sứ giả đầu tiên bước vào hành trình
                        </h3>
                        <ol className="projector-steps">
                          <li>
                            <span className="projector-step-num">1</span>
                            <span>
                              Mở camera điện thoại quét mã QR bên trái hoặc vào đường dẫn phía dưới
                            </span>
                          </li>
                          <li>
                            <span className="projector-step-num">2</span>
                            <span>
                              Nhập <b>Họ và tên</b> cùng <b>MSSV</b> của bạn để nhận vai Sứ giả
                            </span>
                          </li>
                          <li>
                            <span className="projector-step-num">3</span>
                            <span>
                              Theo dõi màn chiếu lớp học — khi quản trị viên bắt đầu, trận đấu mở
                              ngay!
                            </span>
                          </li>
                        </ol>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="projector-name-cloud"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      alignContent: 'flex-start',
                      maxHeight: 480,
                      overflowY: 'auto',
                    }}
                  >
                    {snapshot.lobbyParticipants.map((p) => (
                      <span
                        key={p.participantId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '10px 16px',
                          borderRadius: 99,
                          background: p.online ? 'var(--gold-soft)' : 'var(--surface-tint)',
                          border: `1.5px solid ${p.online ? 'var(--gold-border)' : 'var(--border-warm)'}`,
                          fontWeight: 800,
                          fontSize: 16,
                          color: 'var(--deep)',
                          boxShadow: 'var(--shadow-sm)',
                        }}
                      >
                        <span
                          className={`status-dot ${p.online ? 'online' : 'waiting'}`}
                          aria-hidden="true"
                        />
                        {p.displayName}
                      </span>
                    ))}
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
              CẢ LỚP SẴN SÀNG
            </span>
            <h1 style={{ fontSize: 'clamp(110px, 20vw, 220px)', margin: '10px 0' }}>
              {countdownSec}
            </h1>
            <p className="final-quote" style={{ fontSize: 26 }}>
              Hành trình kết nối năm châu bắt đầu!
            </p>
          </section>
        )}

        {/* 3. STAGE INTRO OR STAGE MILESTONE */}
        {snapshot.phase === 'stage' && (
          <section className="screen map-screen" style={{ paddingTop: 24, width: '100%' }}>
            {snapshot.stageMode === 'milestone' ? (
              <div className="projector-lobby-grid" style={{ alignItems: 'start' }}>
                <div className="prep-card" style={{ padding: 28, alignSelf: 'start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
                    <div className="badge-ring" style={{ margin: 0, width: 84, height: 84, fontSize: 42 }}>
                      {currentStage.token}
                    </div>
                    <div>
                      <span className="eyebrow" style={{ fontSize: 12 }}>
                        TỔNG KẾT CHẶNG {currentStage.index + 1}/5
                      </span>
                      <h2 style={{ margin: '4px 0', fontSize: 30, color: 'var(--deep)' }}>
                        Top 5 · {currentStage.name}
                      </h2>
                      {snapshot.stageClimber && (
                        <div style={{ fontWeight: 800, color: 'var(--green)', fontSize: 16 }}>
                          🚀 Bứt phá mạnh nhất chặng: {snapshot.stageClimber.displayName} (↑
                          {snapshot.stageClimber.climbed} bậc)
                        </div>
                      )}
                    </div>
                  </div>
                  <RankList entries={snapshot.top5} largeText />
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
                  <div>
                    <span className="eyebrow" style={{ fontSize: 13 }}>
                      MỞ CHẶNG {currentStage.index + 1}/5 · {currentStage.name.toUpperCase()}
                    </span>
                    <h2 style={{ fontSize: 40 }}>
                      {currentStage.emoji} {currentStage.title}
                    </h2>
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

        {/* 4. QUESTION OPEN ON PROJECTOR (Large Back-Row Typography, No Answer Leaked!) */}
        {snapshot.phase === 'question' && snapshot.activeRound?.kind === 'question' && (
          <section className="screen quiz-screen" style={{ paddingTop: 20, width: '100%' }}>
            <div className="question-panel projector-question-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <span className="ui-pill ui-pill-red" style={{ fontSize: 15, padding: '7px 14px' }}>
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

              <TimerBar
                deadlineMs={snapshot.activeRound.deadline}
                durationMs={snapshot.activeRound.durationMs}
                onTickSecond={playRoundTick}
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
                      minHeight: 94,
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
          <section className="screen" style={{ paddingTop: 24 }}>
            <div
              className="question-panel"
              style={{ maxWidth: 1400, margin: '0 auto', padding: '32px 38px' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 14,
                }}
              >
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
                    <h2 style={{ margin: '4px 0 0', fontSize: 36, color: 'var(--deep)' }}>
                      {snapshot.activeRound.title}
                    </h2>
                  </div>
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--green)' }}>
                  {snapshot.activeRound.kind === 'bamboo'
                    ? `🎋 ${snapshot.progress.completedBambooTrees}/${snapshot.progress.competing} cây hoàn tất`
                    : `✓ Đã nộp: ${snapshot.progress.completedRound}/${snapshot.progress.competing}`}
                </div>
              </div>

              <TimerBar
                deadlineMs={snapshot.activeRound.deadline}
                durationMs={snapshot.activeRound.durationMs}
              />

              {snapshot.activeRound.kind === 'pairs' && (
                <div className="prep-grid" style={{ marginTop: 18 }}>
                  <div className="prep-card">
                    <h3 style={{ fontSize: 20 }}>Nguyên tắc đoàn kết quốc tế</h3>
                    <ol style={{ fontSize: 18 }}>
                      {snapshot.activeRound.leftItems.map((l) => (
                        <li key={l.id}>{l.text}</li>
                      ))}
                    </ol>
                  </div>
                  <div className="prep-card">
                    <h3 style={{ fontSize: 20 }}>Tình huống vận dụng</h3>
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

              {snapshot.activeRound.kind === 'council' && (
                <>
                  <div className="mission-card" style={{ fontSize: 20 }}>
                    <p style={{ fontSize: 20 }}>{snapshot.activeRound.scenario}</p>
                  </div>
                  <p style={{ fontSize: 18, fontWeight: 700, marginTop: 16 }}>
                    Hãy đọc kỹ 4 hành động và 4 lý giải trên màn hình điện thoại để nộp quyết định!
                  </p>
                </>
              )}

              {snapshot.activeRound.kind === 'bamboo' && (
                <div style={{ textAlign: 'center', padding: '24px 0' }}>
                  <p style={{ fontSize: 22, maxWidth: 820, margin: '0 auto 24px' }}>
                    {snapshot.activeRound.instructions}
                  </p>
                  {!snapshot.bambooRanked && <p>Vòng luyện tập · Tổng điểm thi đấu giữ nguyên.</p>}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                      gap: 14,
                      padding: 20,
                      background: '#e9f5e1',
                      borderRadius: 16,
                    }}
                  >
                    {Array.from({ length: Math.max(1, snapshot.progress.competing) }).map(
                      (_, idx) => {
                        const done = idx < snapshot.progress.completedBambooTrees
                        return (
                          <span
                            key={idx}
                            style={{
                              fontSize: 34,
                              opacity: done ? 1 : 0.25,
                              filter: done ? 'none' : 'grayscale(1)',
                            }}
                          >
                            🎋
                          </span>
                        )
                      },
                    )}
                  </div>
                  <p style={{ fontWeight: 800, color: 'var(--deep)', marginTop: 16, fontSize: 18 }}>
                    🔒 Thứ hạng chung cuộc đang được giữ kín tới khi mở bục trao giải!
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 6. PROJECTOR REVEAL */}
        {snapshot.phase === 'reveal' && snapshot.revealedRound && (
          <section className="screen quiz-screen" style={{ paddingTop: 22, width: '100%' }}>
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
                    <div
                      style={{
                        display: 'flex',
                        gap: 12,
                        flexWrap: 'wrap',
                        marginTop: 16,
                      }}
                    >
                      <span className="ui-pill ui-pill-green" style={{ fontSize: 13.5, padding: '6px 12px' }}>
                        ✓ Trả lời đúng: {snapshot.revealedRound.correctCount}
                      </span>
                      <span className="ui-pill ui-pill-neutral" style={{ fontSize: 13.5, padding: '6px 12px' }}>
                        ⏰ Chưa nộp / Hết giờ: {snapshot.revealedRound.unansweredCount}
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
                        const l = snapshot.revealedRound?.kind === 'pairs'
                          ? snapshot.revealedRound.leftItems.find((i) => i.id === cp.leftId)?.text
                          : ''
                        const r = snapshot.revealedRound?.kind === 'pairs'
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
                              borderRadius: 10,
                              background: '#eaf5ed',
                              border: '1px solid #3c9867',
                              fontSize: 15,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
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

                {snapshot.revealedRound.kind === 'council' && (
                  <>
                    <span className="eyebrow">BIỂU QUYẾT LỚP HỌC · BÀN TRÒN SỨ GIẢ</span>
                    <h2 style={{ fontSize: 28 }}>{snapshot.revealedRound.title}</h2>
                    <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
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
                            style={{
                              padding: 12,
                              borderRadius: 8,
                              background: isRight ? '#eaf5ed' : '#fff',
                              border: `1px solid ${isRight ? '#3c9867' : '#eadfce'}`,
                              fontSize: 15,
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 12,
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
                    <div className="feedback" style={{ fontSize: 15 }}>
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
                          <b>{snapshot.revealedRound?.kind === 'council' ? (snapshot.revealedRound.reasonCounts[id] ?? 0) : 0} phiếu</b>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {snapshot.revealedRound.kind === 'bamboo' && (
                  <div style={{ textAlign: 'center', padding: '30px 10px' }}>
                    <div style={{ fontSize: 64 }}>🎋</div>
                    <h2 style={{ fontSize: 34, color: 'var(--deep)' }}>
                      Rừng tre Hòa bình đã hoàn thành!
                    </h2>
                    <p style={{ fontSize: 20 }}>
                      <b>
                        {snapshot.revealedRound.completedTreesCount}/{snapshot.progress.competing}
                      </b>{' '}
                      cây tre đủ 6 đốt · Điểm kỹ thuật trung bình:{' '}
                      <b>{snapshot.revealedRound.averageTechPoints}/600</b>
                    </p>
                    <p style={{ fontSize: 18, fontWeight: 800, color: 'var(--red)' }}>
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
                    <h3 style={{ fontSize: 22, marginTop: 0 }}>🏆 Top 5 hiện tại</h3>
                    <RankList entries={snapshot.top5} largeText />
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 7. PROJECTOR FINISHED PODIUM (3 -> 2 -> 1 with Full Tie Handling) */}
        {snapshot.phase === 'finished' && (
          <section className="screen complete-screen projector-podium-screen" style={{ paddingTop: 18, width: '100%' }}>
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
                    ⏩ Hiện ngay toàn bộ bục giải
                  </button>
                )}

                <div data-testid="projector-podium" className="podium-stage">
                  {/* Order visually: Rank 2 (left) | Rank 1 (center tallest) | Rank 3 (right) */}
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
                            {targetRank === 1 ? '★' : targetRank}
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
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 14,
                      justifyContent: 'center',
                      maxWidth: 1080,
                    }}
                  >
                    {snapshot.honors.longestCombo && (
                      <div className="b-stat" style={{ minWidth: 250 }}>
                        <small>🔥 CHUỖI ĐÚNG DÀI NHẤT</small>
                        <b style={{ fontSize: 18 }}>
                          {snapshot.honors.longestCombo.displayName} (x
                          {snapshot.honors.longestCombo.value})
                        </b>
                      </div>
                    )}
                    {snapshot.honors.biggestClimber && (
                      <div className="b-stat" style={{ minWidth: 250 }}>
                        <small>🚀 BỨT PHÁ NHIỀU BẬC NHẤT</small>
                        <b style={{ fontSize: 18 }}>
                          {snapshot.honors.biggestClimber.displayName} (↑
                          {snapshot.honors.biggestClimber.value} bậc)
                        </b>
                      </div>
                    )}
                    {snapshot.honors.straightestBamboo && (
                      <div className="b-stat" style={{ minWidth: 250 }}>
                        <small>🎋 TRE THẲNG NHẤT</small>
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
