import React from 'react'
import type { StageSummary } from '../../../../packages/contracts/index.ts'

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
            <path
              className="continent"
              d="M85 94l48-38 72 9 29 36-17 31-38 8-19 44-37 7-21-43-35-16z M210 220l43 18 27 61-13 81-30 30-24-62-26-69z M390 90l49-29 83 5 39 31-18 38-55 4-28 38-39-16-37-38z M445 183l57-13 47 39-12 84-39 91-33-28-23-82z M550 100l83-32 125 29 54 54-41 43-79-9-35 43-67-24-26-54-38-14z M724 280l57-16 43 28-22 52-63 10-36-39z"
            />
            <path
              className="route"
              d="M150 155 Q280 40 440 125 T650 140 T770 300"
            />
            <circle className="map-dot" cx="150" cy="155" r="8" />
            <circle className="map-dot" cx="440" cy="125" r="8" />
            <circle className="map-dot" cx="650" cy="140" r="8" />
            <circle className="map-dot" cx="770" cy="300" r="8" />
          </svg>
          <div className="stage-nodes">
            {stages.map((s) => {
              const done = earnedSet.has(s.index)
              const unlocked = done || s.index <= currentStageIndex
              const isCurrent = s.index === currentStageIndex && !done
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
                    {done ? '✓' : unlocked ? s.emoji : '🔒'}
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
          </div>
          <div className="map-caption">TỪ VIỆT NAM KẾT NỐI VỚI BẠN BÈ THẾ GIỚI</div>
        </div>
        <div className="stage-list">
          {stages.map((s) => {
            const done = earnedSet.has(s.index)
            const unlocked = done || s.index <= currentStageIndex
            const isCurrent = s.index === currentStageIndex && !done
            return (
              <button
                key={s.index}
                type="button"
                className={`stage-card${isCurrent ? ' is-current' : done ? ' is-done' : ''}`}
                disabled={!interactive && !unlocked}
                style={{ cursor: interactive && unlocked ? 'pointer' : 'default' }}
                onClick={() => interactive && unlocked && onSelectStage?.(s.index)}
              >
                <span className="stage-icon">{done ? '✅' : s.emoji}</span>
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
                <span className="stage-status">{done ? '✓' : unlocked ? '→' : '🔒'}</span>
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
                  {earned ? s.token : '?'}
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
