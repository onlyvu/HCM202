import React from 'react'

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

  let bg = '#fff4d7'
  let border = '#d6a83f'
  let text = 'Đang kết nối máy chủ...'

  if (state === 'offline' || state === 'reconnecting') {
    bg = '#fff0ed'
    border = '#c85a4c'
    text =
      state === 'reconnecting'
        ? '⚠ Mất kết nối mạng · Đang tự động nối lại và đồng bộ vòng thi...'
        : '⚠ Đang ngoại tuyến · Kiểm tra Wi-Fi/4G để tiếp tục.'
  } else if (errorMessage) {
    bg = '#fff0ed'
    border = '#c85a4c'
    text = `⚠ ${errorMessage}`
  } else if (waitingForHost) {
    bg = '#fff8e9'
    border = '#d6a83f'
    text = '⏳ Đang chờ quản trị viên điều khiển bước tiếp theo...'
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="connection-banner"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 5.5%',
        background: bg,
        borderBottom: `1px solid ${border}`,
        color: 'var(--ink)',
        fontSize: 13,
        fontWeight: 700,
      }}
    >
      <span>{text}</span>
      {onRetry && (state === 'offline' || state === 'reconnecting' || Boolean(errorMessage)) && (
        <button type="button" className="ghost-btn" onClick={onRetry}>
          ↻ Kết nối lại
        </button>
      )}
    </div>
  )
}
