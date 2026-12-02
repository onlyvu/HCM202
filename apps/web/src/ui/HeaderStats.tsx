import React from 'react'

export interface StatItem {
  label: string
  value: string
}

export interface HeaderStatsProps {
  subtitle?: string
  stats: StatItem[]
  muted?: boolean
  onToggleAudio?: () => void
  rightSlot?: React.ReactNode
}

export function HeaderStats({
  subtitle = 'LAN TỎA SỨC MẠNH ĐOÀN KẾT QUỐC TẾ',
  stats,
  muted,
  onToggleAudio,
  rightSlot,
}: HeaderStatsProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-star" aria-hidden="true">
          ★
        </span>
        <div>
          <b>HÀNH TRÌNH KẾT NỐI NĂM CHÂU</b>
          <small>{subtitle}</small>
        </div>
      </div>
      <div className="stats" style={{ alignItems: 'center' }}>
        {stats.map((item) => (
          <div key={item.label}>
            <small>{item.label}</small>
            <b>{item.value}</b>
          </div>
        ))}
        {onToggleAudio && (
          <button
            type="button"
            className="ghost-btn header-audio-btn"
            onClick={onToggleAudio}
            aria-pressed={!muted}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
            <span className="header-audio-label"> {muted ? 'Bật âm' : 'Âm thanh'}</span>
          </button>
        )}
        {rightSlot}
      </div>
    </header>
  )
}
