import React, { useEffect, useState } from 'react'
import type {
  FlightPassengerPublic,
  LobbyEmote,
  LobbyEmoteBroadcast,
  Minigame,
  MinigameBriefingView,
  PublicRankEntry,
  StageSummary,
} from '../../../../../packages/contracts/index.ts'
import { AnswerGrid } from '../../ui/AnswerGrid.tsx'
import {
  playPreviewSfx,
  startPreviewTensionLoop,
  stopPreviewTensionLoop,
  type TensionGroove,
} from '../../ui/AudioController.ts'
import { BambooForestCanvas } from '../../ui/BambooForestCanvas.tsx'
import { FlightCabinMap } from '../../ui/FlightCabinMap.tsx'
import { GameIcon, StageBadge, type GameIconName } from '../../ui/GameIcons.tsx'
import { LobbyPlazaCanvas } from '../../ui/LobbyPlazaCanvas.tsx'
import { MinigameBriefingCard } from '../../ui/MinigameBriefingCard.tsx'
import { PeaceFlightCanvas } from '../../ui/PeaceFlightCanvas.tsx'
import { QrCodeCard } from '../../ui/QrCodeCard.tsx'
import { RankList } from '../../ui/RankList.tsx'
import { StageMap } from '../../ui/StageMap.tsx'
import { triggerConfetti, triggerFloatingPoints } from '../../ui/effects.ts'

export type PreviewSceneId = 'lobby' | 'map' | 'quiz' | 'briefing' | 'flight' | 'bamboo' | 'podium'
type PreviewViewport = 'projector' | 'split' | 'phone'

const DEMO_BRIEFINGS: Record<Minigame, MinigameBriefingView> = {
  pairs: {
    minigame: 'pairs',
    stageAfterIndex: 0,
    title: 'Ghép nhịp Nội lực × Ngoại lực',
    durationSec: 45,
    maxPoints: 100,
    ranked: true,
  },
  flight: {
    minigame: 'flight',
    stageAfterIndex: 1,
    title: 'Chuyến bay Hòa bình · Truy tìm gián điệp',
    durationSec: 105,
    maxPoints: 100,
    ranked: true,
  },
  council: {
    minigame: 'council',
    stageAfterIndex: 2,
    title: 'Bàn tròn sứ giả',
    durationSec: 45,
    maxPoints: 100,
    ranked: true,
  },
  bamboo: {
    minigame: 'bamboo',
    stageAfterIndex: 4,
    title: 'Cây tre Việt Nam',
    durationSec: 60,
    maxPoints: 100,
    ranked: true,
  },
}

const PREVIEW_STAGES: StageSummary[] = [
  {
    index: 0,
    name: 'Việt Nam',
    title: 'Khởi nguồn đoàn kết',
    emoji: '',
    token: '',
    pos: [16, 42],
    desc: 'Điểm xuất phát của Sứ giả Hòa bình, mở đầu hành trình kết nối bạn bè năm châu.',
  },
  {
    index: 1,
    name: 'Châu Á – Châu Phi',
    title: 'Chung một khát vọng',
    emoji: '',
    token: '',
    pos: [42, 27],
    desc: 'Gắn kết tiếng nói sẻ chia vì hòa bình, độc lập và hợp tác bình đẳng.',
  },
  {
    index: 2,
    name: 'Châu Âu',
    title: 'Kết nối những người bạn',
    emoji: '',
    token: '',
    pos: [62, 32],
    desc: 'Mở rộng đối thoại cùng phong trào hòa bình và bạn bè tiến bộ quốc tế.',
  },
  {
    index: 3,
    name: 'Châu Mỹ',
    title: 'Chung tay vì chính nghĩa',
    emoji: '',
    token: '',
    pos: [78, 55],
    desc: 'Lan tỏa tinh thần hợp tác chân thành vượt qua khoảng cách địa lý.',
  },
  {
    index: 4,
    name: 'Toàn thế giới',
    title: 'Sức mạnh hợp tác',
    emoji: '',
    token: '',
    pos: [88, 72],
    desc: 'Hội tụ 5 biểu tượng đoàn kết và cùng cả lớp trồng rừng tre hòa bình.',
  },
]

const SAMPLE_ROSTER_POOL = [
  'Nguyễn Minh Quân',
  'Trần Thảo Vy',
  'Lê Gia Huy',
  'Phạm Ngọc Anh',
  'Vũ Quốc Khánh',
  'Đặng Thu Hà',
  'Bùi Hoàng Nam',
  'Đỗ Khánh Linh',
  'Ngô Tuấn Kiệt',
  'Hoàng Mai Phương',
  'Phan Đức Anh',
  'Tạ Bảo Ngọc',
] as const

// Synthetic demo question strictly decoupled from server answer bank
const DEMO_QUIZ = {
  prompt: 'Trên bản đồ hành trình HCM202, Sứ giả Hòa bình cần hoàn thành mấy chặng để thu thập trọn bộ huy hiệu?',
  options: [
    '3 chặng thử thách ngắn',
    '5 chặng kết nối năm châu kèm 4 minigame tranh top',
    '4 chặng không có minigame',
    '6 chặng độc lập không xếp hạng',
  ] as [string, string, string, string],
  correctIndex: 1,
  counts: [3, 28, 2, 1] as [number, number, number, number],
  note: 'Bản xem trước minh họa cách máy chiếu hiển thị tỉ lệ lựa chọn và lời giải ngay sau khi khóa câu hỏi.',
}

const DEMO_PODIUM_TOP: PublicRankEntry[] = [
  {
    participantId: 'demo-1',
    displayName: 'Trần Thảo Vy',
    joinOrder: 1,
    totalScore: 1840,
    quizScore: 1560,
    pairsScore: 100,
    flightScore: 100,
    councilScore: 100,
    bambooScore: 80,
    bambooTechScore: 480,
    rank: 1,
    prevRank: 2,
    rankDelta: 1,
    isFirstRank: false,
    pointsToNextRank: 0,
    isLeader: true,
    isTiedLeader: false,
    maxCombo: 9,
    maxClimb: 4,
    earnedBadges: [0, 1, 2, 3, 4],
  },
  {
    participantId: 'demo-2',
    displayName: 'Nguyễn Minh Quân',
    joinOrder: 2,
    totalScore: 1795,
    quizScore: 1525,
    pairsScore: 100,
    flightScore: 100,
    councilScore: 100,
    bambooScore: 70,
    bambooTechScore: 420,
    rank: 2,
    prevRank: 1,
    rankDelta: -1,
    isFirstRank: false,
    pointsToNextRank: 45,
    isLeader: false,
    isTiedLeader: false,
    maxCombo: 7,
    maxClimb: 3,
    earnedBadges: [0, 1, 2, 3, 4],
  },
  {
    participantId: 'demo-3',
    displayName: 'Phạm Ngọc Anh',
    joinOrder: 3,
    totalScore: 1720,
    quizScore: 1460,
    pairsScore: 100,
    flightScore: 0,
    councilScore: 60,
    bambooScore: 100,
    bambooTechScore: 585,
    rank: 3,
    prevRank: 5,
    rankDelta: 2,
    isFirstRank: false,
    pointsToNextRank: 75,
    isLeader: false,
    isTiedLeader: false,
    maxCombo: 6,
    maxClimb: 5,
    earnedBadges: [0, 1, 2, 3, 4],
  },
]

const DEMO_FLIGHT_PASSENGERS: FlightPassengerPublic[] = [
  {
    passengerId: 'demo-p1',
    displayName: 'Nguyễn Minh Quân',
    seatCode: '1A',
    cabinZone: 'Khoang Đầu',
    luggage: 'Cặp da nâu',
    route: 'Hà Nội – New Delhi',
    isNpc: false,
    online: true,
  },
  {
    passengerId: 'demo-p2',
    displayName: 'Trần Thảo Vy',
    seatCode: '1B',
    cabinZone: 'Khoang Đầu',
    luggage: 'Ống quyển bản đồ',
    route: 'Hà Nội – Paris',
    isNpc: false,
    online: true,
  },
  {
    passengerId: 'demo-p3',
    displayName: 'Lê Gia Huy',
    seatCode: '2A',
    cabinZone: 'Khoang Cánh Trước',
    luggage: 'Vali bạc',
    route: 'Hà Nội – Cairo',
    isNpc: false,
    online: true,
  },
  {
    passengerId: 'demo-p4',
    displayName: 'Phạm Ngọc Anh',
    seatCode: '3A',
    cabinZone: 'Khoang Cánh Sau',
    luggage: 'Hộp đàn gỗ',
    route: 'Hà Nội – Geneva',
    isNpc: false,
    online: true,
  },
  {
    passengerId: 'demo-p5',
    displayName: 'Vũ Quốc Khánh',
    seatCode: '4A',
    cabinZone: 'Khoang Đuôi',
    luggage: 'Máy ảnh phim',
    route: 'Hà Nội – Havana',
    isNpc: false,
    online: true,
  },
]

const SCENES: ReadonlyArray<{ id: PreviewSceneId; label: string; icon: GameIconName }> = [
  { id: 'lobby', label: 'Sảnh QR 2D', icon: 'users' },
  { id: 'map', label: 'Bản đồ 5 châu', icon: 'compass' },
  { id: 'quiz', label: 'Câu hỏi Gameshow', icon: 'gamepad' },
  { id: 'briefing', label: 'Hướng dẫn luật chơi', icon: 'book' },
  { id: 'flight', label: 'Chuyến bay 2D', icon: 'plane' },
  { id: 'bamboo', label: 'Rừng tre 2D', icon: 'bamboo' },
  { id: 'podium', label: 'Bục vinh danh', icon: 'trophy' },
]

export interface LiveStagePreviewProps {
  scene: PreviewSceneId
  onSceneChange: (scene: PreviewSceneId) => void
  previewStageIndex: number
  onPreviewStageChange: (idx: number) => void
}

export function LiveStagePreview({
  scene,
  onSceneChange,
  previewStageIndex,
  onPreviewStageChange,
}: LiveStagePreviewProps) {
  const [viewport, setViewport] = useState<PreviewViewport>('split')
  const [rosterCount, setRosterCount] = useState<number>(4)
  const [demoPick, setDemoPick] = useState<number | null>(null)
  const [demoRevealed, setDemoRevealed] = useState<boolean>(false)
  const [demoScore, setDemoScore] = useState<number>(420)
  const [bambooTrees, setBambooTrees] = useState<number>(18)
  const [podiumStep, setPodiumStep] = useState<number>(3)
  const [demoFlightRevealed, setDemoFlightRevealed] = useState<boolean>(false)
  const [demoFlightSuspects, setDemoFlightSuspects] = useState<string[]>(['demo-p2', 'demo-p5'])
  const [previewSfxOn, setPreviewSfxOn] = useState<boolean>(true)
  const [previewTensionOn, setPreviewTensionOn] = useState<boolean>(false)
  const [demoBriefingGame, setDemoBriefingGame] = useState<Minigame>('flight')
  const [demoBriefingReady, setDemoBriefingReady] = useState<boolean>(false)
  const [demoEmotes, setDemoEmotes] = useState<LobbyEmoteBroadcast[]>([])

  useEffect(() => () => stopPreviewTensionLoop(), [])

  useEffect(() => {
    if (!previewSfxOn || !previewTensionOn) {
      stopPreviewTensionLoop()
      return
    }
    const groove: TensionGroove =
      scene === 'flight'
        ? 'flight'
        : scene === 'bamboo'
          ? 'bamboo'
          : scene === 'briefing'
            ? 'briefing'
            : 'quiz'
    startPreviewTensionLoop(groove, true)
    return () => stopPreviewTensionLoop()
  }, [previewSfxOn, previewTensionOn, scene])

  const triggerDemoEmote = (emote: LobbyEmote) => {
    playPreviewSfx('lobby_emote', previewSfxOn)
    const who = roster[Math.floor(Math.random() * roster.length)] ?? 'Nguyễn Minh Quân'
    const idx = roster.indexOf(who)
    const now = Date.now()
    setDemoEmotes((prev) => [
      ...prev.filter((e) => now - e.sentAt < 5800).slice(-14),
      {
        id: `demo-em-${now}-${Math.random().toString(36).slice(2, 6)}`,
        roomId: 'demo',
        participantId: `demo-${idx >= 0 ? idx : 0}`,
        displayName: who,
        emote,
        sentAt: now,
      },
    ])
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hcm202.fpt.ovh'
  const demoJoinUrl = `${origin}/join?pin=682450`
  const roster = SAMPLE_ROSTER_POOL.slice(0, rosterCount)

  useEffect(() => {
    if (scene !== 'podium') return
    setPodiumStep(3)
  }, [scene])

  const handleSelectDemoOption = (idx: number) => {
    if (demoRevealed) return
    playPreviewSfx('quiz_lock', previewSfxOn)
    setDemoPick(idx)
  }

  const handleToggleReveal = () => {
    if (!demoRevealed) {
      setDemoRevealed(true)
      if (demoPick === DEMO_QUIZ.correctIndex) {
        playPreviewSfx('mission_clear', previewSfxOn)
        setDemoScore((s) => s + 95)
        triggerFloatingPoints('+95')
      } else if (demoPick !== null) {
        playPreviewSfx('wrong_thud', previewSfxOn)
        triggerFloatingPoints('-10', true)
      }
    } else {
      playPreviewSfx('tile_tap', previewSfxOn)
      setDemoRevealed(false)
      setDemoPick(null)
    }
  }

  const replayPodium = () => {
    setPodiumStep(1)
    window.setTimeout(() => setPodiumStep(2), 500)
    window.setTimeout(() => {
      setPodiumStep(3)
      triggerConfetti(36)
    }, 1000)
  }

  const showProjector = viewport === 'projector' || viewport === 'split'
  const showPhone = viewport === 'phone' || viewport === 'split'
  const demoSubmittedCount = demoPick !== null ? 35 : 31
  const demoTotalClass = 36

  const renderProjectorBody = () => {
    if (scene === 'lobby') {
      const plazaParticipants = roster.map((name, i) => ({
        participantId: `demo-${i}`,
        displayName: name,
        online: true,
      }))
      return (
        <div className="projector-lobby-grid" style={{ gap: 16 }}>
          <div className="host-card projector-card-center" style={{ padding: 18 }}>
            <span className="eyebrow">MÃ PIN PHÒNG</span>
            <div className="projector-pin-box" style={{ fontSize: 38, padding: '6px 18px', margin: '8px 0 12px' }}>
              682450
            </div>
            <QrCodeCard url={demoJoinUrl} pin="682450" size={142} allowZoom={false} />
          </div>
          <div className="host-card" style={{ padding: 18 }}>
            <div className="ui-row-between" style={{ marginBottom: 10 }}>
              <strong className="display-card-heading" style={{ margin: 0, fontSize: 18 }}>
                QUẢNG TRƯỜNG SỨ GIẢ ({roster.length}/50)
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ghost-btn"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => triggerDemoEmote('dove')}
                >
                  Thả bồ câu
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    playPreviewSfx('tile_tap', previewSfxOn)
                    setRosterCount((c) => (c >= SAMPLE_ROSTER_POOL.length ? 4 : c + 2))
                  }}
                >
                  {rosterCount >= SAMPLE_ROSTER_POOL.length ? 'Đặt lại' : '+ Thêm sứ giả'}
                </button>
              </div>
            </div>
            <LobbyPlazaCanvas
              participants={plazaParticipants}
              recentEmotes={demoEmotes}
              compact
            />
          </div>
        </div>
      )
    }

    if (scene === 'map') {
      return (
        <div>
          <div className="ui-row-between" style={{ marginBottom: 10 }}>
            <span className="ui-pill ui-pill-gold">
              <GameIcon name="compass" size={14} /> Bấm vào từng chặng để di chuyển Sứ giả trên bản đồ
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--deep)' }}>
              Đang ở Chặng {previewStageIndex + 1}: {PREVIEW_STAGES[previewStageIndex]?.name}
            </span>
          </div>
          <StageMap
            stages={PREVIEW_STAGES}
            currentStageIndex={previewStageIndex}
            earnedBadges={Array.from({ length: previewStageIndex }, (_, i) => i)}
            interactive
            onSelectStage={(idx) => onPreviewStageChange(idx)}
          />
        </div>
      )
    }

    if (scene === 'quiz') {
      return (
        <div>
          <div className="coop-gauge">
            <div className="coop-gauge-head">
              <span className="ui-inline-icon-text">
                <GameIcon name="users" size={15} />
                Nhịp nộp bài cả lớp
              </span>
              <span>
                {demoRevealed ? demoTotalClass : demoSubmittedCount}/{demoTotalClass} sinh viên
              </span>
            </div>
            <div className="coop-gauge-track">
              <div
                className="coop-gauge-fill"
                style={{
                  width: `${Math.round(((demoRevealed ? demoTotalClass : demoSubmittedCount) / demoTotalClass) * 100)}%`,
                }}
              />
            </div>
          </div>

          <h3 style={{ margin: '0 0 12px', fontSize: 19, lineHeight: 1.4, color: 'var(--deep)' }}>
            {DEMO_QUIZ.prompt}
          </h3>
          <AnswerGrid
            options={DEMO_QUIZ.options}
            submittedOption={!demoRevealed ? demoPick : null}
            correctIndex={demoRevealed ? DEMO_QUIZ.correctIndex : null}
            firstChoiceCounts={demoRevealed ? DEMO_QUIZ.counts : null}
            totalCompeting={demoTotalClass}
            onSelect={handleSelectDemoOption}
          />
          <div className="ui-row-between" style={{ marginTop: 14 }}>
            <button type="button" className="primary-btn" style={{ padding: '10px 16px' }} onClick={handleToggleReveal}>
              {demoRevealed ? 'Thử lại câu minh họa' : 'Công bố đáp án mẫu →'}
            </button>
            <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
              {demoRevealed ? DEMO_QUIZ.note : 'Chọn A, B, C hoặc D để thử khóa đáp án'}
            </span>
          </div>
        </div>
      )
    }

    if (scene === 'briefing') {
      const currentBrief = DEMO_BRIEFINGS[demoBriefingGame]
      return (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="briefing-demo-picker" role="group" aria-label="Chọn minigame để xem hướng dẫn">
            {(
              [
                ['pairs', 'Sau Chặng 1 · Ghép nhịp'],
                ['flight', 'Sau Chặng 2 · Chuyến bay 2D'],
                ['council', 'Sau Chặng 3 · Bàn tròn'],
                ['bamboo', 'Sau Chặng 5 · Trồng tre'],
              ] as const
            ).map(([gid, label]) => (
              <button
                key={gid}
                type="button"
                className="flight-zone-pill"
                aria-pressed={demoBriefingGame === gid}
                onClick={() => {
                  setDemoBriefingGame(gid)
                  setDemoBriefingReady(false)
                  playPreviewSfx('briefing_sting', previewSfxOn)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <MinigameBriefingCard briefing={currentBrief} mode="projector" />
        </div>
      )
    }

    if (scene === 'flight') {
      return (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="ui-row-between">
            <h3 className="display-card-heading" style={{ margin: 0, fontSize: 19 }}>
              CHUYẾN BAY HÒA BÌNH · TRUY TÌM 2 GIÁN ĐIỆP
            </h3>
            <button
              type="button"
              className="crimson-cta-btn"
              style={{ width: 'auto', padding: '7px 14px', fontSize: 13 }}
              onClick={() => {
                playPreviewSfx(demoFlightRevealed ? 'radar_ping' : 'mission_clear', previewSfxOn)
                setDemoFlightRevealed((v) => !v)
              }}
            >
              {demoFlightRevealed ? 'Ẩn radar gián điệp' : 'Quét radar công bố →'}
            </button>
          </div>
          <PeaceFlightCanvas
            mode={demoFlightRevealed ? 'clear' : 'radar_2'}
            passengerCount={DEMO_FLIGHT_PASSENGERS.length}
            compact
          />
          <FlightCabinMap
            passengers={DEMO_FLIGHT_PASSENGERS}
            mode="projector"
            revealedSpyIds={demoFlightRevealed ? ['demo-p2', 'demo-p5'] : undefined}
            suspectVoteCounts={
              demoFlightRevealed
                ? { 'demo-p1': 3, 'demo-p2': 29, 'demo-p3': 4, 'demo-p4': 2, 'demo-p5': 26 }
                : undefined
            }
            compact
          />
        </div>
      )
    }

    if (scene === 'bamboo') {
      return (
        <div>
          <div className="ui-row-between" style={{ marginBottom: 12 }}>
            <div>
              <span className="eyebrow">CẢNH RỪNG TRE HÒA BÌNH TRỰC TIẾP</span>
              <h3 style={{ margin: '3px 0 0', fontSize: 20, color: 'var(--deep)' }}>
                {bambooTrees}/36 cây tre đã mọc xanh trên đồi
              </h3>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary-btn"
                style={{ padding: '9px 14px' }}
                onClick={() => setBambooTrees((n) => Math.min(36, n + 6))}
              >
                <GameIcon name="plus" size={14} /> Thêm 6 cây tre
              </button>
              <button
                type="button"
                className="ghost-btn"
                style={{ padding: '9px 12px' }}
                onClick={() => setBambooTrees(6)}
              >
                Đặt lại
              </button>
            </div>
          </div>
          <BambooForestCanvas completedTrees={bambooTrees} totalTrees={36} celebration={bambooTrees >= 36} />
        </div>
      )
    }

    return (
      <div className="projector-podium-screen" style={{ borderRadius: 14, padding: '16px 14px 18px' }}>
        <div className="podium-spotlights" aria-hidden="true">
          <div className={`podium-beam beam-left${podiumStep >= 2 ? ' is-lit' : ''}`} />
          <div className={`podium-beam beam-center${podiumStep >= 3 ? ' is-lit' : ''}`} />
          <div className={`podium-beam beam-right${podiumStep >= 1 ? ' is-lit' : ''}`} />
        </div>
        <div className="projector-podium-content">
          <div className="ui-row-between" style={{ width: '100%', marginBottom: 8 }}>
            <span className="ui-pill ui-pill-gold">
              <GameIcon name="crown" size={14} /> Sân khấu Vinh danh 3 → 2 → 1
            </span>
            <button type="button" className="ghost-btn" style={{ padding: '6px 11px', fontSize: 11.5 }} onClick={replayPodium}>
              <GameIcon name="spark" size={14} /> Chạy lại trao giải
            </button>
          </div>

          <div className="podium-stage" style={{ margin: '8px auto 12px' }}>
            {([2, 1, 3] as const).map((rank) => {
              const entry = DEMO_PODIUM_TOP.find((e) => e.rank === rank)!
              const lit = (rank === 3 && podiumStep >= 1) || (rank === 2 && podiumStep >= 2) || (rank === 1 && podiumStep >= 3)
              return (
                <div
                  key={rank}
                  className="podium-col"
                  style={{
                    opacity: lit ? 1 : 0.16,
                    transform: lit ? 'translateY(0)' : 'translateY(14px)',
                  }}
                >
                  <div className={`podium-card rank-${rank}`} style={{ minHeight: 82, padding: 12 }}>
                    <div className={`podium-medallion rank-${rank}`} style={{ width: 38, height: 38, fontSize: 16 }}>
                      {rank === 1 ? <GameIcon name="crown" size={18} /> : rank}
                    </div>
                    <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--deep)' }}>{entry.displayName}</div>
                    <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--red)', marginTop: 2 }}>
                      {entry.totalScore} điểm
                    </div>
                  </div>
                  <div
                    className={`podium-pedestal rank-${rank}`}
                    style={{ height: rank === 1 ? 76 : rank === 2 ? 56 : 44, fontSize: 15 }}
                  >
                    HẠNG {rank}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  const renderPhoneBody = () => (
    <div className="preview-phone-frame">
      <div className="preview-phone-notch">
        <span>ĐIỆN THOẠI SINH VIÊN</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {String(demoScore).padStart(4, '0')} đ · x3
        </span>
      </div>
      <div className="preview-phone-body">
        {scene === 'lobby' && (
          <div style={{ textAlign: 'center' }}>
            <span className="ui-pill ui-pill-green" style={{ marginBottom: 8 }}>
              <span className="status-dot online" aria-hidden="true" /> Đã vào phòng · 682450
            </span>
            <img src="/assets/ambassador.svg" alt="Sứ giả hòa bình trên điện thoại" style={{ width: 108, display: 'block', margin: '8px auto' }} />
            <strong style={{ display: 'block', color: 'var(--deep)', fontSize: 15 }}>Xin chào, Minh Quân!</strong>
            <p style={{ margin: '6px 0 10px', fontSize: 12, color: 'var(--muted)', lineHeight: 1.55 }}>
              Chạm nút bên dưới để thả bồ câu trắng hoặc đèn lồng bay lên màn chiếu!
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="lobby-emote-btn"
                style={{ justifyContent: 'center', fontSize: 11.5 }}
                onClick={() => triggerDemoEmote('dove')}
              >
                Bồ câu trắng
              </button>
              <button
                type="button"
                className="lobby-emote-btn"
                style={{ justifyContent: 'center', fontSize: 11.5 }}
                onClick={() => triggerDemoEmote('lantern')}
              >
                Đèn lồng
              </button>
            </div>
          </div>
        )}

        {scene === 'map' && (
          <div>
            <span className="eyebrow">CHẶNG {previewStageIndex + 1}/5</span>
            <h4 style={{ margin: '4px 0 8px', color: 'var(--deep)', fontSize: 16 }}>
              {PREVIEW_STAGES[previewStageIndex]?.name}
            </h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <StageBadge index={previewStageIndex} size={48} active />
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                {PREVIEW_STAGES[previewStageIndex]?.desc}
              </p>
            </div>
            <div className="tokens" style={{ justifyContent: 'center' }}>
              {PREVIEW_STAGES.map((s) => (
                <i key={s.index} className={s.index <= previewStageIndex ? 'earned' : ''}>
                  {s.index <= previewStageIndex ? <img src={`/assets/badge-${s.index + 1}.svg`} alt="" /> : '?'}
                </i>
              ))}
            </div>
          </div>
        )}

        {scene === 'quiz' && (
          <div>
            <div className="ui-row-between" style={{ marginBottom: 8 }}>
              <span className="ui-pill ui-pill-red">Câu thử · 15s</span>
              <span className="ui-pill ui-pill-gold">
                <GameIcon name="flame" size={12} /> Combo x3
              </span>
            </div>
            <p style={{ margin: '0 0 10px', fontWeight: 800, fontSize: 13.5, color: 'var(--deep)', lineHeight: 1.45 }}>
              {DEMO_QUIZ.prompt}
            </p>
            <div style={{ display: 'grid', gap: 7 }}>
              {DEMO_QUIZ.options.map((opt, idx) => {
                const isPicked = demoPick === idx
                const isCorrect = demoRevealed && idx === DEMO_QUIZ.correctIndex
                const isWrong = demoRevealed && isPicked && idx !== DEMO_QUIZ.correctIndex
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`answer${isCorrect ? ' correct' : isWrong ? ' wrong' : isPicked ? ' submitted' : ''}`}
                    style={{ minHeight: 42, padding: '8px 10px', fontSize: 12 }}
                    onClick={() => handleSelectDemoOption(idx)}
                  >
                    <span className="letter" style={{ width: 22, height: 22, fontSize: 10 }}>
                      {'ABCD'[idx]}
                    </span>
                    {opt}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {scene === 'briefing' && (
          <MinigameBriefingCard
            briefing={DEMO_BRIEFINGS[demoBriefingGame]}
            mode="player"
            playerReady={demoBriefingReady}
            onTogglePlayerReady={() => {
              playPreviewSfx(demoBriefingReady ? 'tile_pop' : 'quiz_lock', previewSfxOn)
              setDemoBriefingReady((v) => !v)
            }}
          />
        )}

        {scene === 'flight' && (
          <div>
            <span className="eyebrow">SỨ GIẢ ĐIỀU TRA · CHẶNG 2</span>
            <h4 style={{ margin: '4px 0 8px', color: 'var(--deep)', fontSize: 15 }}>
              2 Mật báo đã giải mã
            </h4>
            <div style={{ display: 'grid', gap: 6, marginBottom: 10, fontSize: 11.5 }}>
              <div className="flight-clue-card is-unlocked" style={{ padding: '8px 10px' }}>
                <b>Mật báo #1:</b> Khoang Đầu · Ống quyển bản đồ · Hà Nội – Paris
              </div>
              <div className="flight-clue-card is-unlocked" style={{ padding: '8px 10px' }}>
                <b>Mật báo #2:</b> Khoang Đuôi · Máy ảnh phim · Hà Nội – Havana
              </div>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {DEMO_FLIGHT_PASSENGERS.slice(0, 5).map((p) => {
                const picked = demoFlightSuspects.includes(p.passengerId)
                return (
                  <button
                    key={p.passengerId}
                    type="button"
                    className={`flight-seat-card${picked ? ' is-selected' : ''}`}
                    style={{ padding: '6px 8px' }}
                    onClick={() =>
                      setDemoFlightSuspects((cur) =>
                        cur.includes(p.passengerId)
                          ? cur.filter((x) => x !== p.passengerId)
                          : cur.length >= 2
                            ? [cur[1]!, p.passengerId]
                            : [...cur, p.passengerId],
                      )
                    }
                  >
                    <div className="flight-seat-top">
                      <span className="flight-seat-code">{p.seatCode}</span>
                      <div className="flight-seat-identity">
                        <strong className="flight-seat-name">{p.displayName}</strong>
                        <span className="flight-seat-sub">
                          {p.cabinZone} · {p.luggage}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {scene === 'bamboo' && (
          <div style={{ textAlign: 'center' }}>
            <span className="eyebrow">MINIGAME CHUNG KẾT</span>
            <h4 style={{ margin: '4px 0 8px', color: 'var(--deep)' }}>Xếp 6 đốt tre thẳng tâm</h4>
            <img src="/assets/bamboo.svg" alt="Trồng tre hòa bình" style={{ width: 92, display: 'block', margin: '8px auto' }} />
            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.55, margin: '8px 0 12px' }}>
              Chạm nút thả đúng vạch ngắm trung tâm để cây tre vươn thẳng và góp vào rừng tre chung của lớp.
            </p>
            <button
              type="button"
              className="primary-btn"
              style={{ width: '100%', padding: '10px 12px' }}
              onClick={() => {
                playPreviewSfx('bamboo_note', previewSfxOn, { step: (bambooTrees % 6) + 1 })
                setBambooTrees((n) => Math.min(36, n + 1))
                triggerFloatingPoints('+100')
              }}
            >
              THẢ ĐỐT TRE THỬ ↓
            </button>
          </div>
        )}

        {scene === 'podium' && (
          <div>
            <span className="eyebrow">BẢNG XẾP HẠNG CÁ NHÂN</span>
            <h4 style={{ margin: '4px 0 10px', color: 'var(--deep)' }}>Top 3 chung cuộc</h4>
            <RankList entries={DEMO_PODIUM_TOP} highlightParticipantId="demo-1" />
          </div>
        )}
      </div>
    </div>
  )

  return (
    <section id="livePreviewTheater" className="preview-theater" aria-label="Sân khấu xem trước trực quan">
      <div className="preview-theater-header">
        <div className="preview-theater-title">
          <GameIcon name="projector" size={22} />
          <div>
            <strong>Sân khấu Trình chiếu Tương tác (Live Preview)</strong>
            <small>Chơi thử trực tiếp 7 khung cảnh lớp học kèm hướng dẫn Minigame &amp; âm thanh kịch tính</small>
          </div>
        </div>

        <div className="preview-viewport-switch" role="group" aria-label="Chọn góc nhìn xem trước">
          <button
            type="button"
            className="preview-viewport-btn"
            aria-pressed={previewSfxOn}
            onClick={() => {
              const next = !previewSfxOn
              setPreviewSfxOn(next)
              if (!next) setPreviewTensionOn(false)
              if (next) playPreviewSfx('briefing_sting', true)
            }}
          >
            <GameIcon name={previewSfxOn ? 'volume-on' : 'volume-off'} size={14} />
            {previewSfxOn ? 'Âm hiệu: Bật' : 'Âm hiệu: Tắt'}
          </button>
          <button
            type="button"
            className="preview-viewport-btn"
            aria-pressed={viewport === 'projector'}
            onClick={() => setViewport('projector')}
          >
            <GameIcon name="projector" size={14} /> Máy chiếu 16:9
          </button>
          <button
            type="button"
            className="preview-viewport-btn"
            aria-pressed={viewport === 'split'}
            onClick={() => setViewport('split')}
          >
            <GameIcon name="split" size={14} /> Song song
          </button>
          <button
            type="button"
            className="preview-viewport-btn"
            aria-pressed={viewport === 'phone'}
            onClick={() => setViewport('phone')}
          >
            <GameIcon name="phone" size={14} /> Điện thoại
          </button>
        </div>
      </div>

      <div className="preview-scene-bar" role="group" aria-label="Chọn cảnh trình chiếu">
        {SCENES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="preview-scene-btn"
            aria-pressed={scene === item.id}
            onClick={() => {
              playPreviewSfx(
                item.id === 'briefing'
                  ? 'briefing_sting'
                  : item.id === 'flight'
                    ? 'flight_takeoff'
                    : item.id === 'podium'
                      ? 'podium_gold'
                      : 'tile_tap',
                previewSfxOn,
              )
              onSceneChange(item.id)
            }}
          >
            <GameIcon name={item.icon} size={15} />
            {item.label}
          </button>
        ))}
      </div>

      {/* Interactive Dramatic Stage Soundboard for Presentation Preview */}
      <div className="projector-sound-deck is-preview" aria-label="Thử âm hiệu sân khấu kịch tính">
        <div className="sound-deck-status">
          <span className={`sound-eq-bars${previewSfxOn && previewTensionOn ? ' is-live' : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="sound-deck-title">
            Thử bộ âm hiệu trình chiếu kịch tính:
          </span>
        </div>
        <div className="sound-deck-controls">
          <button
            type="button"
            className="sound-deck-btn is-primary"
            aria-pressed={previewSfxOn && previewTensionOn}
            aria-label="Chuyển đổi nhạc nền kịch tính mô phỏng"
            onClick={() => {
              if (!previewSfxOn) setPreviewSfxOn(true)
              setPreviewTensionOn((v) => !v)
            }}
          >
            <GameIcon name="spark" size={13} />
            <span>{previewTensionOn ? 'Nhạc kịch tính: Đang chạy' : 'Thử nhạc kịch tính'}</span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            onClick={() => {
              if (!previewSfxOn) setPreviewSfxOn(true)
              playPreviewSfx('drumroll', true)
            }}
          >
            <GameIcon name="flame" size={13} />
            <span>Trống dồn</span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            onClick={() => {
              if (!previewSfxOn) setPreviewSfxOn(true)
              playPreviewSfx('start_whistle', true)
            }}
          >
            <GameIcon name="gamepad" size={13} />
            <span>Còi hiệu lệnh</span>
          </button>
          <button
            type="button"
            className="sound-deck-btn"
            onClick={() => {
              if (!previewSfxOn) setPreviewSfxOn(true)
              playPreviewSfx('podium_gold', true)
              playPreviewSfx('crowd_cheer', true)
            }}
          >
            <GameIcon name="trophy" size={13} />
            <span>Kèn vinh danh</span>
          </button>
        </div>
      </div>

      <div className="preview-stage-canvas">
        <div className={viewport === 'split' ? 'preview-split-grid' : undefined}>
          {showProjector && (
            <div className="preview-device-screen">
              <div className="preview-device-chrome">
                <span className="ui-inline-icon-text">
                  <GameIcon name="projector" size={13} />
                  MÀN CHIẾU LỚP HỌC · 16:9
                </span>
                <span>DỮ LIỆU MÔ PHỎNG</span>
              </div>
              <div className="preview-device-body">{renderProjectorBody()}</div>
            </div>
          )}
          {showPhone && renderPhoneBody()}
        </div>
      </div>
    </section>
  )
}
