import React from 'react'
import { GameIcon } from './GameIcons.tsx'

export interface StatItem {
  label: string
  value: string
  hot?: boolean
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
        <span className="brand-medallion" aria-hidden="true">
          <GameIcon name="star" size={18} />
        </span>
        <div>
          <b>HÀNH TRÌNH KẾT NỐI NĂM CHÂU</b>
          <small>{subtitle}</small>
        </div>
      </div>
      <div className="stats" style={{ alignItems: 'center' }}>
        {stats.map((item) => (
          <div key={item.label} className={`stat-pill-box${item.hot ? ' is-hot' : ''}`}>
            <small>{item.label}</small>
            <b>
              {item.hot && <GameIcon name="flame" size={14} />}
              {item.value}
            </b>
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
            <GameIcon name={muted ? 'volume-off' : 'volume-on'} size={15} />
            <span className="header-audio-label">{muted ? 'Bật âm' : 'Âm thanh'}</span>
          </button>
        )}
        {rightSlot}
      </div>
    </header>
  )
}
