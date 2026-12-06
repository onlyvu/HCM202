import React from 'react'
import type { StageSummary } from '../../../../packages/contracts/index.ts'
import { GameIcon, StageBadge } from './GameIcons.tsx'

export interface StageMapProps {
  stages: StageSummary[]
  currentStageIndex: number
  earnedBadges: number[]
  interactive?: boolean
  onSelectStage?: (stageIndex: number) => void
  footerActions?: React.ReactNode
}

export function StageMap({
  stages,
  currentStageIndex,
  earnedBadges,
  interactive = false,
  onSelectStage,
  footerActions,
}: StageMapProps) {
  const earnedSet = new Set(earnedBadges)
  const clampedIdx = Math.max(0, Math.min(Math.max(0, stages.length - 1), currentStageIndex))
  const activeStage = stages[clampedIdx] ?? stages[0]
  const routeTotal = 980
  const progressRatio = stages.length > 1 ? clampedIdx / (stages.length - 1) : 1
  const routeOffset = Math.round(routeTotal * (1 - progressRatio))

  return (
    <div>
      <div className="map-card">
        <div className="map-visual">
          <svg
            className="world-map"
            viewBox="0 0 900 430"
            role="img"
            aria-label="Bản đồ minh họa thế giới"
          >
            {/* Subtle cartographic latitude & longitude graticule */}
            <g className="graticule" aria-hidden="true">
              <path d="M0 108 H900 M0 215 H900 M0 322 H900" />
              <path d="M180 0 V430 M360 0 V430 M540 0 V430 M720 0 V430" />
            </g>

            {/* Stylized world continents preserved from original prototype */}
            <path
              className="continent"
              d="M85 94l48-38 72 9 29 36-17 31-38 8-19 44-37 7-21-43-35-16z M210 220l43 18 27 61-13 81-30 30-24-62-26-69z M390 90l49-29 83 5 39 31-18 38-55 4-28 38-39-16-37-38z M445 183l57-13 47 39-12 84-39 91-33-28-23-82z M550 100l83-32 125 29 54 54-41 43-79-9-35 43-67-24-26-54-38-14z M724 280l57-16 43 28-22 52-63 10-36-39z"
            />

            {/* Gentle drifting 2D clouds */}
            <g className="map-cloud" aria-hidden="true">
              <circle cx="290" cy="64" r="14" />
              <circle cx="308" cy="60" r="18" />
              <circle cx="326" cy="65" r="13" />
            </g>
            <g className="map-cloud map-cloud-slow" aria-hidden="true">
              <circle cx="680" cy="74" r="11" />
              <circle cx="695" cy="71" r="15" />
              <circle cx="711" cy="75" r="11" />
            </g>

            {/* Dual-layer journey route: dashed base + glowing progress trail */}
            <path
              className="route-bg"
              d="M144 180 Q280 58 378 116 T558 138 T702 236 T792 310"
            />
            <path
              className="route-progress"
              d="M144 180 Q280 58 378 116 T558 138 T702 236 T792 310"
              style={{ strokeDashoffset: routeOffset }}
            />

            {/* Antique brass compass rose ornament */}
            <g transform="translate(62 358)" aria-hidden="true">
              <g className="map-compass">
                <circle cx="0" cy="0" r="24" fill="rgba(255,250,238,0.85)" stroke="#c79e55" strokeWidth="1.8" />
                <circle cx="0" cy="0" r="18" fill="none" stroke="#dcc084" strokeWidth="1" strokeDasharray="3 3" />
                <path d="M0 -15 L4.5 -4.5 L15 0 L4.5 4.5 L0 15 L-4.5 4.5 L-15 0 L-4.5 -4.5 Z" fill="#c89635" opacity="0.72" />
                <path d="M0 -15 L4.5 -4.5 L0 0 Z" fill="#a91f2b" />
                <circle cx="0" cy="0" r="2.6" fill="#fffdf8" stroke="#671923" strokeWidth="1.2" />
              </g>
            </g>
          </svg>

          <div className="stage-nodes">
            {stages.map((s) => {
              const done = earnedSet.has(s.index)
              const unlocked = done || s.index <= clampedIdx
              const isCurrent = s.index === clampedIdx
              return (
                <React.Fragment key={s.index}>
                  <button
                    type="button"
                    className={`node ${done ? 'done' : unlocked ? '' : 'locked'}${isCurrent ? ' current' : ''}`}
                    style={{
                      left: `${s.pos[0]}%`,
                      top: `${s.pos[1]}%`,
                      cursor: interactive && unlocked ? 'pointer' : 'default',
                    }}
                    disabled={!interactive || !unlocked}
                    title={`Chặng ${s.index + 1}: ${s.name}`}
                    onClick={() => interactive && unlocked && onSelectStage?.(s.index)}
                  >
                    {done ? (
                      <GameIcon name="check" size={22} />
                    ) : unlocked ? (
                      <StageBadge index={s.index} size={36} active={isCurrent} />
                    ) : (
                      <GameIcon name="lock" size={18} />
                    )}
                  </button>
                  <span
                    className="node-label"
                    style={{
                      left: `${s.pos[0]}%`,
                      top: `calc(${s.pos[1]}% + 30px)`,
                    }}
                  >
                    {s.name}
                  </span>
                </React.Fragment>
              )
            })}

            {/* Travelling 2D Peace Ambassador pawn gliding across continents */}
            {activeStage && (
              <div
                className="ambassador-pawn"
                aria-hidden="true"
                style={{
                  left: `${activeStage.pos[0]}%`,
                  top: `${activeStage.pos[1]}%`,
                }}
              >
                <img src="/assets/ambassador.svg" alt="" />
                <span className="ambassador-pawn-shadow" />
              </div>
            )}
          </div>
          <div className="map-caption">TỪ VIỆT NAM KẾT NỐI VỚI BẠN BÈ THẾ GIỚI</div>
        </div>

        <div className="stage-list">
          {stages.map((s) => {
            const done = earnedSet.has(s.index)
            const unlocked = done || s.index <= clampedIdx
            const isCurrent = s.index === clampedIdx
            return (
              <button
                key={s.index}
                type="button"
                className={`stage-card${isCurrent ? ' is-current' : done ? ' is-done' : ''}`}
                disabled={!interactive && !unlocked}
                style={{ cursor: interactive && unlocked ? 'pointer' : 'default' }}
                onClick={() => interactive && unlocked && onSelectStage?.(s.index)}
              >
                <span className="stage-icon">
                  <StageBadge index={s.index} size={36} locked={!unlocked} active={isCurrent} />
                </span>
                <span>
                  <b>
                    CHẶNG {s.index + 1}: {s.name}
                  </b>
                  <small>
                    {done
                      ? 'Đã hoàn thành'
                      : isCurrent
                        ? `Đang mở · ${s.title}`
                        : 'Chưa mở khóa'}
                  </small>
                </span>
                <span className="stage-status" aria-hidden="true">
                  {done ? (
                    <GameIcon name="check" size={16} />
                  ) : unlocked ? (
                    '→'
                  ) : (
                    <GameIcon name="lock" size={15} />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="bottom-row">
        <div className="collection">
          <span>BIỂU TƯỢNG ĐÃ THU THẬP</span>
          <div className="tokens" aria-label="Bộ sưu tập huy hiệu năm chặng">
            {stages.map((s) => {
              const earned = earnedSet.has(s.index)
              return (
                <i
                  key={s.index}
                  className={earned ? 'earned' : ''}
                  title={earned ? `Đã nhận huy hiệu ${s.name}` : `Chưa mở huy hiệu ${s.name}`}
                >
                  {earned ? (
                    <img src={`/assets/badge-${(s.index % 5) + 1}.svg`} alt="" />
                  ) : (
                    '?'
                  )}
                </i>
              )
            })}
          </div>
        </div>
        {footerActions}
      </div>
    </div>
  )
}
