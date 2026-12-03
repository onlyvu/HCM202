import React, { useState } from 'react'

const REHEARSAL_GAMES: ReadonlyArray<[string, string, string]> = [
  ['pairs', 'Ghép nhịp đoàn kết', 'Tối đa 100 điểm · Nối 4 nguyên tắc với tình huống thực tiễn'],
  ['council', 'Bàn tròn sứ giả', 'Tối đa 100 điểm · Chọn hành động ứng xử và lý giải tư tưởng'],
  ['bamboo', 'Trồng tre hòa bình', 'Tối đa 100 điểm · Xếp 6 đốt tre thẳng tâm giữ nhịp chung'],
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
      <header>
        <div className="studio-brand">
          <span className="star" aria-hidden="true" style={{
            display: 'inline-grid',
            placeItems: 'center',
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'linear-gradient(145deg, #fff5db, #f7e4b2)',
            border: '1px solid rgba(214, 168, 63, 0.5)',
            color: '#c18b2e',
            fontSize: 17,
          }}>
            ★
          </span>
          <div>
            <strong style={{ display: 'block', lineHeight: 1.2 }}>HCM202</strong>
            <span>Bàn điều khiển quản trị viên</span>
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
          <span className="eyebrow">PHÒNG DIỄN TẬP · TƯ TƯỞNG HỒ CHÍ MINH</span>
          <h1>
            Hành trình kết nối
            <br />
            <em>năm châu</em>
          </h1>
          <p>
            Xem trước lộ trình 5 chặng, bộ huy hiệu bảo vệ hòa bình và 3 minigame tranh top trước
            giờ lên lớp.
          </p>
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
            <span>{k}</span>
            <b>{v}</b>
          </article>
        ))}
      </section>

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
            {REHEARSAL_STAGES.map((n, i) => (
              <li key={n}>
                <img src={`/assets/badge-${i + 1}.svg`} alt="" />
                <div>
                  <span style={{ display: 'block', fontSize: 10.5, letterSpacing: 1.2, color: 'var(--muted)', textTransform: 'uppercase' }}>
                    Chặng {i + 1}
                  </span>
                  <span>{n}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="cards">
          {REHEARSAL_GAMES.map(([id, name, desc]) => (
            <article key={id}>
              <img src={`/assets/${id}.svg`} alt="" />
              <h2>{name}</h2>
              <p>{desc}</p>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}
