import React, { useState } from 'react'
import { GameIcon } from '../../ui/GameIcons.tsx'
import { LiveStagePreview, type PreviewSceneId } from './LiveStagePreview.tsx'

const REHEARSAL_GAMES: ReadonlyArray<[string, string, string, PreviewSceneId]> = [
  [
    'pairs',
    'Ghép nhịp Nội lực × Ngoại lực',
    'Tối đa 100 điểm · Ghép 4 tình huống thực tiễn với 4 đáp án nhận định bằng dây nối trực quan',
    'quiz',
  ],
  [
    'flight',
    'Chuyến bay Hòa bình',
    'Đúng 2/2: +100đ · Đúng 1/2: +40đ · Sai cả 2: −10% · Giải mã 2 mật báo để truy tìm 2 gián điệp trên khoang 2–2',
    'flight',
  ],
  [
    'council',
    'Bàn tròn sứ giả',
    'Tối đa 100 điểm · Xử lý vấn đề xuyên biên giới đa đối tác: chọn Hành động (+60) và Lý giải (+40)',
    'quiz',
  ],
  [
    'bamboo',
    'Trồng tre hòa bình',
    'Tối đa 100 điểm · Xếp 6 đốt tre thẳng tâm 180px và cùng cả lớp dựng rừng tre 2D trên màn chiếu',
    'bamboo',
  ],
]

const REHEARSAL_STAGES: ReadonlyArray<{ name: string; subtitle: string }> = [
  { name: 'Việt Nam', subtitle: 'Khởi nguồn đoàn kết · 3 câu hỏi' },
  { name: 'Châu Á – Châu Phi', subtitle: 'Tự chủ trong hợp tác · 3 câu hỏi' },
  { name: 'Châu Âu', subtitle: 'Đàm phán & Lợi ích chung · 3 câu hỏi' },
  { name: 'Châu Mỹ', subtitle: 'Phát huy sức mạnh thời đại · 3 câu hỏi' },
  { name: 'Toàn thế giới', subtitle: 'Nội lực × Ngoại lực · 3 câu hỏi' },
]

export interface RehearsalStudioProps {
  onOpenAdmin?: () => void
  onOpenJoin?: () => void
}

export function RehearsalStudio({ onOpenAdmin, onOpenJoin }: RehearsalStudioProps) {
  const [tab, setTab] = useState<'journey' | 'games'>('journey')
  const [previewScene, setPreviewScene] = useState<PreviewSceneId>('lobby')
  const [previewStageIndex, setPreviewStageIndex] = useState<number>(0)

  const jumpToPreview = (scene: PreviewSceneId, stageIdx?: number) => {
    setPreviewScene(scene)
    if (typeof stageIdx === 'number') {
      setPreviewStageIndex(stageIdx)
    }
    const el = document.getElementById('livePreviewTheater')
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <main className="studio">
      <header>
        <div className="studio-brand">
          <span className="brand-medallion" aria-hidden="true">
            <GameIcon name="star" size={18} />
          </span>
          <div>
            <strong style={{ display: 'block', lineHeight: 1.2 }}>HCM202</strong>
            <span>Trò chơi lớp học tương tác 2D</span>
          </div>
        </div>
        {(onOpenAdmin || onOpenJoin) && (
          <div className="studio-header-actions">
            {onOpenJoin && (
              <button type="button" className="ghost-btn" onClick={onOpenJoin}>
                Tham gia phòng
              </button>
            )}
            {onOpenAdmin && (
              <button type="button" className="primary-btn" onClick={onOpenAdmin}>
                Mở phòng trực tuyến <span>→</span>
              </button>
            )}
          </div>
        )}
      </header>

      <section className="hero crimson-hero-banner">
        <div>
          <span className="crimson-hero-kicker">TƯ TƯỞNG HỒ CHÍ MINH · TRÒ CHƠI LỚP HỌC 2D</span>
          <h1 className="crimson-display-title crimson-hero-h1">
            HÀNH TRÌNH KẾT NỐI
            <br />
            NĂM CHÂU
          </h1>
          <p className="crimson-hero-desc">
            5 chặng bản đồ 2D, sân khấu máy chiếu tương tác và 4 minigame tranh top cho lớp tới 50 sinh viên.
          </p>
          <div className="studio-hero-actions">
            <button
              type="button"
              className="gold-cta-btn"
              onClick={() => jumpToPreview('flight', 1)}
            >
              THỬ CHUYẾN BAY 2D →
            </button>
            {onOpenJoin && (
              <button type="button" className="crimson-ghost-btn" onClick={onOpenJoin}>
                Nhập mã PIN lớp học
              </button>
            )}
          </div>
        </div>
        <img src="/assets/ambassador.svg" alt="Sứ giả hòa bình" />
      </section>

      <LiveStagePreview
        scene={previewScene}
        onSceneChange={setPreviewScene}
        previewStageIndex={previewStageIndex}
        onPreviewStageChange={setPreviewStageIndex}
      />

      <nav aria-label="Xem trước nội dung">
        {(
          [
            ['journey', 'Hành trình'],
            ['games', 'Minigame'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'journey' ? (
        <section className="board">
          <img src="/assets/journey.svg" alt="Lộ trình minh họa năm chặng" />
          <ol>
            {REHEARSAL_STAGES.map((stage, i) => (
              <li key={stage.name}>
                <img src={`/assets/badge-${i + 1}.svg`} alt="" />
                <div>
                  <span style={{ display: 'block', fontSize: 10.5, letterSpacing: 1.2, color: 'var(--muted)', textTransform: 'uppercase' }}>
                    Chặng {i + 1} · {stage.subtitle}
                  </span>
                  <span>{stage.name}</span>
                </div>
                <button
                  type="button"
                  className="ghost-btn board-stage-jump"
                  onClick={() => jumpToPreview('map', i)}
                >
                  Xem chặng
                </button>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="cards">
          {REHEARSAL_GAMES.map(([id, name, desc, targetScene]) => (
            <article key={id}>
              <img src={`/assets/${id}.svg`} alt="" />
              <h2>{name}</h2>
              <p>{desc}</p>
              <div className="card-preview-btn">
                <button
                  type="button"
                  className="ghost-btn"
                  style={{ padding: '7px 12px', fontSize: 11.5 }}
                  onClick={() => jumpToPreview(targetScene)}
                >
                  <GameIcon name="eye" size={14} /> Xem trên sân khấu
                </button>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}
