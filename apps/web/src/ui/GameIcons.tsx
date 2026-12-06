import React from 'react'

export type GameIconName =
  | 'star'
  | 'lock'
  | 'unlock'
  | 'check'
  | 'cross'
  | 'clock'
  | 'wifi-off'
  | 'refresh'
  | 'key'
  | 'copy'
  | 'qr-zoom'
  | 'projector'
  | 'stop'
  | 'fast-forward'
  | 'download'
  | 'plus'
  | 'users'
  | 'console'
  | 'eye'
  | 'history'
  | 'chart'
  | 'spark'
  | 'volume-on'
  | 'volume-off'
  | 'exit-door'
  | 'trophy'
  | 'crown'
  | 'flame'
  | 'rocket-climb'
  | 'bamboo'
  | 'scroll'
  | 'dove'
  | 'handshake'
  | 'compass'
  | 'globe-meridian'
  | 'medal'
  | 'book'
  | 'target'
  | 'gamepad'
  | 'phone'
  | 'split'
  | 'alert'
  | 'plane'
  | 'luggage'
  | 'search'
  | 'radar'
  | 'ticket'
  | 'shield-alert'

export interface GameIconProps {
  name: GameIconName
  size?: number
  className?: string
  title?: string
}

export function GameIcon({ name, size = 18, className = '', title }: GameIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: `game-icon${className ? ` ${className}` : ''}`,
    'aria-hidden': title ? undefined : (true as const),
    role: title ? ('img' as const) : undefined,
    focusable: 'false' as const,
  }

  return (
    <svg {...common}>
      {title && <title>{title}</title>}
      {name === 'star' && (
        <path
          d="M12 3.2l2.65 5.38 5.93.86-4.29 4.18 1.01 5.91L12 16.74 6.7 19.53l1.01-5.91-4.29-4.18 5.93-.86L12 3.2z"
          fill="currentColor"
          fillOpacity="0.22"
        />
      )}
      {name === 'lock' && (
        <>
          <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" fillOpacity="0.16" />
          <path d="M8 11V7.8a4 4 0 0 1 8 0V11" />
          <circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'unlock' && (
        <>
          <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8 11V7.6a4 4 0 0 1 7.4-2.1" />
          <circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'check' && (
        <>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8 12.3l2.7 2.7 5.5-5.8" />
        </>
      )}
      {name === 'cross' && (
        <>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 9l6 6M15 9l-6 6" />
        </>
      )}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 7v5l3.2 2" />
        </>
      )}
      {name === 'wifi-off' && (
        <>
          <path d="M3 3l18 18" />
          <path d="M8.5 16.5a5 5 0 0 1 7 0" />
          <path d="M5 12.8a10 10 0 0 1 5.2-2.5" />
          <path d="M15.4 10.6a10 10 0 0 1 3.6 2.2" />
          <circle cx="12" cy="19.5" r="1.1" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'refresh' && (
        <>
          <path d="M20 12a8 8 0 1 1-2.3-5.6" />
          <path d="M20 4v5h-5" />
        </>
      )}
      {name === 'key' && (
        <>
          <circle cx="8" cy="14" r="4" fill="currentColor" fillOpacity="0.16" />
          <path d="M11 11.2L19.5 4.5M17 6.5l2.5 2.5M14.5 8.5l2 2" />
        </>
      )}
      {name === 'copy' && (
        <>
          <rect x="9" y="8" width="11" height="12" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </>
      )}
      {name === 'qr-zoom' && (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M15.5 15.5L20.5 20.5" />
          <path d="M8 10.5h5M10.5 8v5" />
        </>
      )}
      {name === 'projector' && (
        <>
          <rect x="3" y="4" width="18" height="12" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8 20h8M12 16v4" />
          <path d="M7 10l3-2.5 3 2.5 4-3.5" />
        </>
      )}
      {name === 'stop' && (
        <>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.14" />
          <rect x="8.5" y="8.5" width="7" height="7" rx="1.2" fill="currentColor" />
        </>
      )}
      {name === 'fast-forward' && (
        <>
          <path d="M4 6.5l7 5.5-7 5.5V6.5z" fill="currentColor" fillOpacity="0.22" />
          <path d="M13 6.5l7 5.5-7 5.5V6.5z" fill="currentColor" fillOpacity="0.22" />
        </>
      )}
      {name === 'download' && (
        <>
          <path d="M12 4v11M7.5 11.5L12 16l4.5-4.5" />
          <path d="M4 19h16" />
        </>
      )}
      {name === 'plus' && <path d="M12 5v14M5 12h14" />}
      {name === 'users' && (
        <>
          <circle cx="9" cy="8.5" r="3.2" fill="currentColor" fillOpacity="0.16" />
          <path d="M3.5 19c.7-3.1 2.8-4.5 5.5-4.5s4.8 1.4 5.5 4.5" />
          <circle cx="16.5" cy="9.5" r="2.4" />
          <path d="M16 14.8c2 .3 3.7 1.5 4.4 4.2" />
        </>
      )}
      {name === 'console' && (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M7 9h10M7 13h5M7 17h7" />
          <circle cx="16" cy="15" r="1.5" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'eye' && (
        <>
          <path
            d="M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12z"
            fill="currentColor"
            fillOpacity="0.12"
          />
          <circle cx="12" cy="12" r="2.8" fill="currentColor" fillOpacity="0.24" />
        </>
      )}
      {name === 'history' && (
        <>
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11z" fill="currentColor" fillOpacity="0.12" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </>
      )}
      {name === 'chart' && (
        <>
          <path d="M4 19.5h16" />
          <rect x="6" y="12" width="3" height="7.5" rx="0.8" fill="currentColor" fillOpacity="0.22" />
          <rect x="10.5" y="8" width="3" height="11.5" rx="0.8" fill="currentColor" fillOpacity="0.28" />
          <rect x="15" y="4.5" width="3" height="15" rx="0.8" fill="currentColor" fillOpacity="0.34" />
        </>
      )}
      {name === 'spark' && (
        <path
          d="M12 2.5l2.2 6.8L21 11.5l-6.8 2.2L12 20.5l-2.2-6.8L3 11.5l6.8-2.2L12 2.5z"
          fill="currentColor"
          fillOpacity="0.22"
        />
      )}
      {name === 'volume-on' && (
        <>
          <path d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5z" fill="currentColor" fillOpacity="0.18" />
          <path d="M16 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18.6 6.8a7.4 7.4 0 0 1 0 10.4" />
        </>
      )}
      {name === 'volume-off' && (
        <>
          <path d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5z" fill="currentColor" fillOpacity="0.14" />
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        </>
      )}
      {name === 'exit-door' && (
        <>
          <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
          <path d="M15 8l4 4-4 4M19 12H9" />
        </>
      )}
      {name === 'trophy' && (
        <>
          <path
            d="M7 4h10v5a5 5 0 0 1-10 0V4z"
            fill="currentColor"
            fillOpacity="0.2"
          />
          <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" />
          <path d="M12 14v4M8.5 20h7M10 18h4" />
        </>
      )}
      {name === 'crown' && (
        <path
          d="M3.5 17.5L5.2 7.8l4.6 4.1L12 5.5l2.2 6.4 4.6-4.1 1.7 9.7H3.5z"
          fill="currentColor"
          fillOpacity="0.24"
        />
      )}
      {name === 'flame' && (
        <path
          d="M12.2 3c2.4 2.8 5.3 5.5 5.3 9.7a5.5 5.5 0 1 1-11 0c0-2.6 1.5-4.7 3-6.5.2 1.7 1 2.7 2.2 2.8-.6-2.1-.4-4.1.5-6z"
          fill="currentColor"
          fillOpacity="0.24"
        />
      )}
      {name === 'rocket-climb' && (
        <>
          <path d="M4 17l5.5-5.5 3.5 3.5L20 7.5" />
          <path d="M15 7.5h5v5" />
        </>
      )}
      {name === 'bamboo' && (
        <>
          <path d="M12 3v18" strokeWidth="2.4" />
          <path d="M9.5 8.5h5M9.5 14.5h5" />
          <path
            d="M12 8.5c2.2-2.6 5.2-3 6.8-2.2-.8 2-2.9 3.6-6.8 2.2z"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <path
            d="M12 13.5c-2.2-2.4-5-2.7-6.5-2 .8 1.9 2.7 3.4 6.5 2z"
            fill="currentColor"
            fillOpacity="0.22"
          />
        </>
      )}
      {name === 'scroll' && (
        <>
          <path
            d="M6 4h10a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 16 20H7a2.5 2.5 0 0 1-2.5-2.5V6.5A2.5 2.5 0 0 1 7 4z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4.5" />
        </>
      )}
      {name === 'dove' && (
        <path
          d="M4 15.5c3.2 0 5.5-1.2 6.8-3C8.5 11.2 8 8.3 9 5.8c2.6 1.2 4.3 3.2 5.2 5.2 1.2-1.4 2.7-1.4 3.8-.6l2.2.8-1.8 1.1c-.9 3.6-3.7 5.7-7.7 5.7H6l1.4-2.5H4z"
          fill="currentColor"
          fillOpacity="0.18"
        />
      )}
      {name === 'handshake' && (
        <>
          <path d="M3.5 11.5l3.5-3.5h3.5l2.5 2.5" />
          <path d="M20.5 11.5L17 8h-3.2l-3 3a1.8 1.8 0 0 0 2.6 2.5l1.6-1.5" />
          <path d="M7.5 14.5l3 3a2 2 0 0 0 2.8 0l4.2-4.2" />
        </>
      )}
      {name === 'compass' && (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.12" />
          <path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3z" fill="currentColor" fillOpacity="0.26" />
        </>
      )}
      {name === 'globe-meridian' && (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.12" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9" />
          <path d="M3.5 12h17M5 7.5c2.2 1 4.6 1.5 7 1.5s4.8-.5 7-1.5M5 16.5c2.2-1 4.6-1.5 7-1.5s4.8.5 7 1.5" />
        </>
      )}
      {name === 'medal' && (
        <>
          <path d="M8.5 3.5l2.5 5.5M15.5 3.5L13 9" />
          <circle cx="12" cy="14.5" r="5.5" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 12v5M10 14.5h4" />
        </>
      )}
      {name === 'book' && (
        <>
          <path
            d="M4 5.5c2.5-.8 5.5-.4 8 1.3 2.5-1.7 5.5-2.1 8-1.3v13c-2.5-.8-5.5-.4-8 1.3-2.5-1.7-5.5-2.1-8-1.3v-13z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M12 6.8v13" />
        </>
      )}
      {name === 'target' && (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.1" />
          <circle cx="12" cy="12" r="5.2" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
        </>
      )}
      {name === 'gamepad' && (
        <>
          <rect x="3" y="7.5" width="18" height="10" rx="4.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8 10.5v4M6 12.5h4" />
          <circle cx="15.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="17.8" cy="13.5" r="1" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'phone' && (
        <>
          <rect x="7" y="3" width="10" height="18" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M10.5 17.5h3" />
        </>
      )}
      {name === 'split' && (
        <>
          <rect x="3" y="5" width="11" height="14" rx="2" fill="currentColor" fillOpacity="0.14" />
          <rect x="16" y="7" width="5" height="10" rx="1.4" fill="currentColor" fillOpacity="0.2" />
        </>
      )}
      {name === 'alert' && (
        <>
          <path
            d="M12 3.5l9 16H3l9-16z"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path d="M12 9.5v4.5" />
          <circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'plane' && (
        <>
          <path
            d="M21 15.5l-7.5-4.2V5.2a1.5 1.5 0 00-3 0v6.1L3 15.5v2l7.5-2.1v3.8L8.4 21v1.2l3.6-1 3.6 1V21l-2.1-1.8v-3.8L21 17.5v-2z"
            fill="currentColor"
            fillOpacity="0.18"
          />
        </>
      )}
      {name === 'luggage' && (
        <>
          <rect x="5" y="7" width="14" height="13" rx="2.5" fill="currentColor" fillOpacity="0.15" />
          <path d="M9 7V5a1.8 1.8 0 011.8-1.8h2.4A1.8 1.8 0 0115 5v2" />
          <path d="M9.5 11v5M14.5 11v5" />
        </>
      )}
      {name === 'search' && (
        <>
          <circle cx="10.8" cy="10.8" r="6.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M15.8 15.8L20.5 20.5" />
        </>
      )}
      {name === 'radar' && (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="12" r="5" />
          <path d="M12 12l6.2-6.2" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'ticket' && (
        <>
          <path
            d="M4 7a2 2 0 012-2h12a2 2 0 012 2v3a2 2 0 000 4v3a2 2 0 01-2 2H6a2 2 0 01-2-2v-3a2 2 0 000-4V7z"
            fill="currentColor"
            fillOpacity="0.15"
          />
          <path d="M9.5 7.5v9" strokeDasharray="2 2.5" />
        </>
      )}
      {name === 'shield-alert' && (
        <>
          <path
            d="M12 3l7.5 3.2v5.4c0 4.6-3.1 8-7.5 9.4-4.4-1.4-7.5-4.8-7.5-9.4V6.2L12 3z"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path d="M12 8.5v4" />
          <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

export interface StageBadgeProps {
  index: number
  size?: number
  locked?: boolean
  active?: boolean
  alt?: string
  className?: string
}

export function StageBadge({
  index,
  size = 38,
  locked = false,
  active = false,
  alt = '',
  className = '',
}: StageBadgeProps) {
  const badgeNo = (Math.abs(index) % 5) + 1
  return (
    <span
      className={`stage-badge-medal${locked ? ' is-locked' : ''}${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
    >
      <img
        src={`/assets/badge-${badgeNo}.svg`}
        alt={alt}
        width={size}
        height={size}
        className="stage-badge-img"
      />
      {locked && (
        <span className="stage-badge-lock" aria-hidden="true">
          <GameIcon name="lock" size={Math.max(12, Math.round(size * 0.42))} />
        </span>
      )}
    </span>
  )
}

const AVATAR_PALETTES = [
  { bg: '#fde8df', ring: '#c8503c', scarf: '#a91f2b', ink: '#671923' },
  { bg: '#e3f4ea', ring: '#2b865c', scarf: '#206848', ink: '#154731' },
  { bg: '#fff2cf', ring: '#c7922c', scarf: '#b88424', ink: '#66430a' },
  { bg: '#e5eefb', ring: '#3463a8', scarf: '#284d85', ink: '#1a355e' },
  { bg: '#f4e8f7', ring: '#86489a', scarf: '#6e3780', ink: '#472154' },
  { bg: '#e2f3f0', ring: '#28827a', scarf: '#1e6962', ink: '#134642' },
] as const

function hashSeed(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0
  }
  return h
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'S'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
}

export interface ExplorerAvatarProps {
  name: string
  seed: string
  online?: boolean
  size?: 'sm' | 'md'
}

export function ExplorerAvatar({
  name,
  seed,
  online = true,
  size = 'md',
}: ExplorerAvatarProps) {
  const palette = AVATAR_PALETTES[hashSeed(seed || name) % AVATAR_PALETTES.length]!
  const initials = initialsFromName(name)
  const px = size === 'sm' ? 30 : 38

  return (
    <span
      className={`explorer-avatar explorer-avatar-${size}${online ? ' is-online' : ' is-offline'}`}
      style={{
        width: px,
        height: px,
        background: palette.bg,
        borderColor: palette.ring,
        color: palette.ink,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="explorer-avatar-svg">
        <path d="M7 38c1.5-8.5 6.8-12 13-12s11.5 3.5 13 12z" fill={palette.scarf} opacity="0.22" />
        <path d="M13 27l7 5 7-5" fill="none" stroke={palette.scarf} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="explorer-avatar-initials">{initials}</span>
    </span>
  )
}
