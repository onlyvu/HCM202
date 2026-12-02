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
    <div className="rank-list" style={{ display: 'grid', gap: 10 }}>
      {entries.length === 0 && (
        <p style={{ color: 'var(--muted)', margin: 0 }}>Chưa có dữ liệu xếp hạng.</p>
      )}
      {entries.map((entry) => {
        const isSelf = entry.participantId === highlightParticipantId
        const delta = formatRankDeltaLabel(entry.isFirstRank, entry.rankDelta)
        return (
          <div
            key={`${entry.participantId}:${entry.rank}`}
            className="rank-row"
            data-rank-change={entry.rankDelta ? delta.tone : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: largeText ? '14px 18px' : '11px 14px',
              background: isSelf ? '#fff3d6' : '#fffdf8',
              border: isSelf ? '2px solid #d6a83f' : '1px solid #eadfce',
              borderRadius: 10,
              fontSize: largeText ? 18 : 14,
            }}
          >
            <strong
              style={{
                minWidth: largeText ? 44 : 36,
                height: largeText ? 44 : 36,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background:
                  entry.rank === 1
                    ? '#f3c65e'
                    : entry.rank === 2
                      ? '#e5e2dc'
                      : entry.rank === 3
                        ? '#e6c39c'
                        : '#f2eadc',
                color: 'var(--deep)',
                fontWeight: 900,
              }}
            >
              #{entry.rank}
            </strong>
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
              <div style={{ fontSize: largeText ? 13 : 11, color: 'var(--muted)', marginTop: 2 }}>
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
            <b
              style={{
                fontSize: largeText ? 24 : 18,
                color: 'var(--red)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {entry.totalScore} đ
            </b>
          </div>
        )
      })}

      {!inList && selfFallback && selfFallback.rank !== null && (
        <div
          className="rank-row self-outside-top"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '12px 14px',
            marginTop: 6,
            background: '#fff3d6',
            border: '2px dashed #c18b2e',
            borderRadius: 10,
          }}
        >
          <strong
            style={{
              minWidth: 38,
              height: 38,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: '#fffaf0',
              color: 'var(--deep)',
            }}
          >
            #{selfFallback.rank}
          </strong>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800 }}>Vị trí của bạn · {selfFallback.displayName}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
              {formatRankDeltaLabel(selfFallback.isFirstRank, selfFallback.rankDelta).text}
              {' · '}
              {selfFallback.isLeader
                ? selfFallback.isTiedLeader
                  ? 'Đồng dẫn đầu'
                  : 'Đang dẫn đầu'
                : `Cách mức điểm trên ${selfFallback.pointsToNextRank} điểm`}
            </div>
          </div>
          <b style={{ fontSize: 18, color: 'var(--red)', fontVariantNumeric: 'tabular-nums' }}>
            {selfFallback.totalScore} đ
          </b>
        </div>
      )}
    </div>
  )
}
