import React from 'react'

export interface AnswerGridProps {
  options: [string, string, string, string]
  lockedWrongOptions?: number[]
  submittedOption?: number | null
  pendingOption?: number | null
  correctIndex?: number | null
  disabled?: boolean
  readOnly?: boolean
  firstChoiceCounts?: [number, number, number, number] | null
  totalCompeting?: number
  onSelect?: (optionIndex: number) => void
}

const LETTERS = ['A', 'B', 'C', 'D'] as const

export function AnswerGrid({
  options,
  lockedWrongOptions = [],
  submittedOption = null,
  pendingOption = null,
  correctIndex = null,
  disabled = false,
  readOnly = false,
  firstChoiceCounts = null,
  totalCompeting = 0,
  onSelect,
}: AnswerGridProps) {
  const wrongSet = new Set(lockedWrongOptions)

  return (
    <div className="answers" role="group" aria-label="Các phương án trả lời">
      {options.map((text, idx) => {
        const isWrong = wrongSet.has(idx)
        const isCorrect = correctIndex === idx
        const isSubmitted = submittedOption === idx
        const isPending = pendingOption === idx
        const isDisabled =
          readOnly || disabled || isWrong || correctIndex !== null || pendingOption !== null || submittedOption !== null

        const count = firstChoiceCounts ? (firstChoiceCounts[idx] ?? 0) : null
        const pct =
          count !== null && totalCompeting > 0
            ? Math.round((count / totalCompeting) * 100)
            : null

        return (
          <button
            key={idx}
            type="button"
            className={`answer${isCorrect ? ' correct' : isWrong ? ' wrong' : ''}`}
            disabled={isDisabled}
            aria-busy={isPending || undefined}
            onClick={() => !isDisabled && onSelect?.(idx)}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <span className="letter" style={{ flexShrink: 0, marginRight: 2 }}>
                {LETTERS[idx]}
              </span>
              <span style={{ flex: 1 }}>
                {text}
                {isPending && (
                  <strong style={{ display: 'block', fontSize: 11, color: '#8a6330', marginTop: 4 }}>
                    ⏳ Đang gửi đáp án...
                  </strong>
                )}
                {isSubmitted && (
                  <strong style={{ display: 'block', fontSize: 11, marginTop: 4 }}>
                    Đáp án đã nộp
                  </strong>
                )}
                {isWrong && (
                  <strong style={{ display: 'block', fontSize: 11, color: '#9d3029', marginTop: 4 }}>
                    ✕ Đáp án bạn chọn chưa đúng
                  </strong>
                )}
                {isCorrect && (
                  <strong style={{ display: 'block', fontSize: 11, color: '#205e3d', marginTop: 4 }}>
                    ✓ Đáp án chính xác
                  </strong>
                )}
              </span>
            </div>
            {count !== null && (
              <div style={{ marginTop: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11,
                    fontWeight: 800,
                    marginBottom: 4,
                  }}
                >
                  <span>Lựa chọn đầu: {count} phiếu</span>
                  {pct !== null && <span>{pct}%</span>}
                </div>
                <div
                  style={{
                    height: 6,
                    background: '#eadfce',
                    borderRadius: 99,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${pct ?? 0}%`,
                      background: isCorrect ? '#267653' : '#a91f2b',
                    }}
                  />
                </div>
              </div>
            )}
          </button>
        )
      })}
    </div>
  )
}
