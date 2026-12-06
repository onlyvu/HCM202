import React from 'react'

export interface CouncilTableStageProps {
  actions: ReadonlyArray<{ id: string; text: string }>
  actionCounts?: Record<string, number>
  correctActionId?: string | null
  totalCompeting: number
}

const SEAT_ANGLES = [-135, -45, 135, 45] as const

export function CouncilTableStage({
  actions,
  actionCounts,
  correctActionId = null,
  totalCompeting,
}: CouncilTableStageProps) {
  const denom = Math.max(1, totalCompeting)

  return (
    <div className="council-table-stage" data-testid="council-table-stage" aria-label="Sơ đồ Bàn tròn Sứ giả 2D">
      <svg viewBox="0 0 420 210" className="council-table-svg" aria-hidden="true">
        {/* Outer conference floor ring */}
        <ellipse cx="210" cy="108" rx="178" ry="82" fill="#fbf3df" stroke="#dfc798" strokeWidth="2" />
        {/* Round wooden diplomatic table */}
        <ellipse cx="210" cy="108" rx="92" ry="48" fill="#8f5332" stroke="#5d311a" strokeWidth="3" />
        <ellipse cx="210" cy="105" rx="76" ry="37" fill="#a8653e" stroke="#e4c27d" strokeWidth="1.8" />
        {/* Center peace emblem disc */}
        <circle cx="210" cy="105" r="21" fill="#fff8e6" stroke="#d49c36" strokeWidth="2.5" />
        <circle cx="210" cy="105" r="11" fill="none" stroke="#9e1b1e" strokeWidth="2" />
        <path d="M199 105h22M210 94v22" stroke="#9e1b1e" strokeWidth="1.6" />

        {/* 4 Action delegates clustered around the 4 quadrants */}
        {actions.slice(0, 4).map((act, idx) => {
          const deg = SEAT_ANGLES[idx] ?? 0
          const rad = (deg * Math.PI) / 180
          const bx = 210 + Math.cos(rad) * 142
          const by = 106 + Math.sin(rad) * 66
          const votes = actionCounts?.[act.id] ?? 0
          const isWinner = correctActionId === act.id
          const dotCount = Math.min(6, Math.max(votes > 0 ? 1 : 0, Math.round((votes / denom) * 6)))

          return (
            <g key={act.id}>
              <rect
                x={bx - 36}
                y={by - 18}
                width="72"
                height="36"
                rx="10"
                fill={isWinner ? '#1f7a4c' : '#fffdf7'}
                stroke={isWinner ? '#155736' : '#c6a56e'}
                strokeWidth="2.2"
              />
              <text
                x={bx}
                y={by - 2}
                textAnchor="middle"
                fill={isWinner ? '#fff8e6' : '#9e1b1e'}
                fontFamily="Oswald, Be Vietnam Pro, sans-serif"
                fontWeight="700"
                fontSize="13"
              >
                {act.id}
              </text>
              <text
                x={bx}
                y={by + 12}
                textAnchor="middle"
                fill={isWinner ? '#d9f5e6' : '#6c5a4b'}
                fontFamily="Be Vietnam Pro, sans-serif"
                fontWeight="700"
                fontSize="9.5"
              >
                {actionCounts ? `${votes} phiếu` : 'Biểu quyết'}
              </text>
              {/* Small envoy tokens seated toward table */}
              {Array.from({ length: dotCount }, (_, d) => {
                const spread = (d - (dotCount - 1) / 2) * 10
                const tx = 210 + Math.cos(rad) * 104 + Math.cos(rad + Math.PI / 2) * spread
                const ty = 106 + Math.sin(rad) * 52 + Math.sin(rad + Math.PI / 2) * spread
                return (
                  <circle
                    key={d}
                    cx={tx}
                    cy={ty}
                    r="4"
                    fill={isWinner ? '#267653' : '#c62828'}
                    stroke="#fff8e9"
                    strokeWidth="1.2"
                  />
                )
              })}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
