import React from 'react'
import type { PublicRankEntry } from '../../../../packages/contracts/index.ts'

export interface RankListProps {
  entries: PublicRankEntry[]
  highlightParticipantId?: string
  selfFallback?: {
    participantId: string
    displayName: string
    totalScore: number
    rank: number | null
    rankDelta: number | null
    isFirstRank: boolean
    pointsToNextRank: number
    isLeader: boolean
    isTiedLeader: boolean
  } | null
  largeText?: boolean
}

export function formatRankDeltaLabel(
  isFirstRank: boolean,
  rankDelta: number | null,
): { text: string; tone: 'up' | 'down' | 'same' } {
  if (isFirstRank || rankDelta === null) {
    return { text: 'Hạng đầu tiên', tone: 'same' }
  }
  if (rankDelta > 0) {
    return { text: `↑ Tăng ${rankDelta} bậc`, tone: 'up' }
  }
  if (rankDelta < 0) {
    return { text: `↓ Giảm ${Math.abs(rankDelta)} bậc`, tone: 'down' }
  }
  return { text: '— Giữ hạng', tone: 'same' }
}

export function RankList({
  entries,
  highlightParticipantId,
  selfFallback,
  largeText = false,
}: RankListProps) {
  const inList = highlightParticipantId
    ? entries.some((e) => e.participantId === highlightParticipantId)
    : false

  return (
    <div className="rank-list">
      {entries.length === 0 && (
        <p style={{ color: 'var(--muted)', margin: 0, fontSize: largeText ? 16 : 13.5 }}>
          Chưa có dữ liệu xếp hạng.
        </p>
      )}
      {entries.map((entry) => {
        const isSelf = entry.participantId === highlightParticipantId
        const delta = formatRankDeltaLabel(entry.isFirstRank, entry.rankDelta)
        const rankTone =
          entry.rank === 1
            ? 'rank-1'
            : entry.rank === 2
              ? 'rank-2'
              : entry.rank === 3
                ? 'rank-3'
                : ''
        return (
          <div
            key={`${entry.participantId}:${entry.rank}`}
            className={`rank-row${largeText ? ' large' : ''}${isSelf ? ' is-self' : ''}`}
            data-rank-change={entry.rankDelta ? delta.tone : undefined}
          >
            <strong className={`rank-badge ${rankTone}`}>#{entry.rank}</strong>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 800,
                  color: 'var(--ink)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {entry.displayName} {isSelf ? '(Bạn)' : ''}
              </div>
              <div style={{ fontSize: largeText ? 13 : 11.5, color: 'var(--muted)', marginTop: 2 }}>
                <span
                  style={{
                    fontWeight: 700,
                    color:
                      delta.tone === 'up'
                        ? '#205e3d'
                        : delta.tone === 'down'
                          ? '#9d3029'
                          : '#766d6a',
                  }}
                >
                  {delta.text}
                </span>
                {' · '}
                {entry.isLeader
                  ? entry.isTiedLeader
                    ? 'Đồng dẫn đầu'
                    : 'Đang dẫn đầu'
                  : `Cách hạng trên ${entry.pointsToNextRank} điểm`}
              </div>
            </div>
            <b className="rank-score">{entry.totalScore} đ</b>
          </div>
        )
      })}

      {!inList && selfFallback && selfFallback.rank !== null && (
        <div className="rank-row self-outside-top">
          <strong className="rank-badge" style={{ background: '#fffaf0' }}>
            #{selfFallback.rank}
          </strong>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, color: 'var(--deep)' }}>
              Vị trí của bạn · {selfFallback.displayName}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
              {formatRankDeltaLabel(selfFallback.isFirstRank, selfFallback.rankDelta).text}
              {' · '}
              {selfFallback.isLeader
                ? selfFallback.isTiedLeader
                  ? 'Đồng dẫn đầu'
                  : 'Đang dẫn đầu'
                : `Cách mức điểm trên ${selfFallback.pointsToNextRank} điểm`}
            </div>
          </div>
          <b className="rank-score">{selfFallback.totalScore} đ</b>
        </div>
      )}
    </div>
  )
}
