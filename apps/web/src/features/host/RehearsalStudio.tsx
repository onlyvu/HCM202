import React, { useState } from 'react'

const REHEARSAL_GAMES: ReadonlyArray<[string, string]> = [
  ['pairs', 'Ghép nhịp đoàn kết'],
  ['council', 'Bàn tròn sứ giả'],
  ['bamboo', 'Trồng tre hòa bình'],
]

const REHEARSAL_STAGES = [
  'Việt Nam',
  'Châu Á – Châu Phi',
  'Châu Âu',
  'Châu Mỹ',
  'Toàn thế giới',
] as const

export interface RehearsalStudioProps {
  onOpenAdmin?: () => void
  onOpenJoin?: () => void
}

export function RehearsalStudio({ onOpenAdmin, onOpenJoin }: RehearsalStudioProps) {
  const [tab, setTab] = useState<'journey' | 'games'>('journey')

  return (
    <main className="studio">
      <header style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem' }}>
          <strong>HCM202</strong>
          <span>Bàn điều khiển quản trị viên</span>
        </div>
        {(onOpenAdmin || onOpenJoin) && (
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {onOpenJoin && (
              <button type="button" className="ghost-btn" onClick={onOpenJoin}>
                📱 Tham gia phòng (/join)
              </button>
            )}
            {onOpenAdmin && (
              <button type="button" className="primary-btn" onClick={onOpenAdmin}>
                Mở Phòng Trực Tuyến (/admin) <span>→</span>
              </button>
            )}
          </div>
        )}
      </header>

      <section className="hero">
        <div>
          <small>PHÒNG DIỄN TẬP</small>
          <h1>
            Hành trình kết nối
            <br />
            <em>năm châu</em>
          </h1>
          <p>Xem hành trình, vật phẩm và các vòng thi trước giờ lên lớp.</p>
        </div>
        <img src="/assets/ambassador.svg" alt="Sứ giả hòa bình" />
      </section>

      <section className="metrics" aria-label="Thông tin phiên">
        {[
          ['Thời gian phiên', '00:00'],
          ['Đã tham gia', '0 / 50'],
          ['Đang online', '0'],
          ['Câu đã chốt', '0 / 15'],
        ].map(([k, v]) => (
          <article key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </article>
        ))}
      </section>

      <nav>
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
            {REHEARSAL_STAGES.map((n, i) => (
              <li key={n}>
                <img src={`/assets/badge-${i + 1}.svg`} alt="" />
                {n}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="cards">
          {REHEARSAL_GAMES.map(([id, name]) => (
            <article key={id}>
              <img src={`/assets/${id}.svg`} alt="" />
              <h2>{name}</h2>
              <p>Tối đa 100 điểm</p>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}
