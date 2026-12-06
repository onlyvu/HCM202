import React from 'react'
import { GameIcon, type GameIconName } from './GameIcons.tsx'

export type ConnectionState = 'connected' | 'connecting' | 'reconnecting' | 'offline'

export interface ConnectionBannerProps {
  state: ConnectionState
  waitingForHost?: boolean
  errorMessage?: string | null
  onRetry?: () => void
}

export function ConnectionBanner({
  state,
  waitingForHost = false,
  errorMessage,
  onRetry,
}: ConnectionBannerProps) {
  if (state === 'connected' && !waitingForHost && !errorMessage) {
    return null
  }

  let variant = ''
  let icon: GameIconName = 'clock'
  let text = 'Đang kết nối máy chủ...'

  if (state === 'offline' || state === 'reconnecting') {
    variant = 'is-alert'
    icon = 'wifi-off'
    text =
      state === 'reconnecting'
        ? 'Mất kết nối mạng · Đang tự động nối lại và đồng bộ vòng thi...'
        : 'Đang ngoại tuyến · Kiểm tra Wi-Fi/4G để tiếp tục.'
  } else if (errorMessage) {
    variant = 'is-alert'
    icon = 'alert'
    text = errorMessage
  } else if (waitingForHost) {
    variant = 'is-wait'
    icon = 'clock'
    text = 'Đang chờ quản trị viên điều khiển bước tiếp theo...'
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`connection-banner${variant ? ` ${variant}` : ''}`}
    >
      <span className="ui-inline-icon-text">
        <GameIcon name={icon} size={16} />
        <span>{text}</span>
      </span>
      {onRetry && (state === 'offline' || state === 'reconnecting' || Boolean(errorMessage)) && (
        <button type="button" className="ghost-btn" onClick={onRetry}>
          <GameIcon name="refresh" size={14} /> Kết nối lại
        </button>
      )}
    </div>
  )
}
