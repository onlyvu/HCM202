import React, { useState } from 'react'
import { GameIcon } from '../../ui/GameIcons.tsx'
import { LiveStagePreview, type PreviewSceneId } from './LiveStagePreview.tsx'

const REHEARSAL_GAMES: ReadonlyArray<[string, string, string, PreviewSceneId]> = [
  [
    'pairs',
    'Ghép nhịp đoàn kết',
    'Tối đa 100 điểm · Nối 4 nguyên tắc đoàn kết với tình huống vận dụng bằng dây nối trực quan',
    'quiz',
  ],
  [
    'flight',
    'Chuyến bay Hòa bình',
    'Đúng +100 / sai nhiễu động −10%..20% · Giải mã ghép câu & câu hỏi HCM để truy tìm 2 gián điệp trên khoang 2D',
    'flight',
  ],
  [
    'council',
    'Bàn tròn sứ giả',
    'Tối đa 100 điểm · Chọn phương án ứng xử (+60) và lý giải nguyên tắc (+40) trên cuộn thư hội nghị',
    'quiz',
  ],
  [
    'bamboo',
    'Trồng tre hòa bình',
    'Tối đa 100 điểm · Xếp 6 đốt tre thẳng tâm và cùng cả lớp tạo nên cánh rừng tre 2D trên máy chiếu',
    'bamboo',
  ],
]

const REHEARSAL_STAGES: ReadonlyArray<{ name: string; subtitle: string }> = [
  { name: 'Việt Nam', subtitle: 'Khởi nguồn đoàn kết · 3 câu hỏi' },
  { name: 'Châu Á – Châu Phi', subtitle: 'Chung một khát vọng · 3 câu hỏi' },
  { name: 'Châu Âu', subtitle: 'Kết nối những người bạn · 3 câu hỏi' },
  { name: 'Châu Mỹ', subtitle: 'Chung tay vì chính nghĩa · 3 câu hỏi' },
  { name: 'Toàn thế giới', subtitle: 'Sức mạnh hợp tác · 3 câu hỏi' },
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

      <section className="hero">
        <div>
          <span className="eyebrow">TƯ TƯỞNG HỒ CHÍ MINH · PHÒNG DIỄN TẬP &amp; TRÌNH CHIẾU</span>
          <h1>
            Hành trình kết nối
            <br />
            <em>năm châu</em>
          </h1>
          <p>
            Trải nghiệm trực tiếp 5 chặng bản đồ 2D, sân khấu máy chiếu gameshow và 4 minigame
            tranh top dành cho lớp học tới 50 sinh viên.
          </p>
          <div className="studio-hero-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => jumpToPreview('map', 0)}
            >
              <GameIcon name="compass" size={15} />
              Thử bản đồ &amp; màn chiếu
            </button>
            {onOpenJoin && (
              <button type="button" className="ghost-btn" onClick={onOpenJoin}>
                <GameIcon name="phone" size={15} />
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
