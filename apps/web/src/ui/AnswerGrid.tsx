import React from 'react'
import { GameIcon } from './GameIcons.tsx'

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
  const isRevealed = correctIndex !== null
  const hasSubmitted = !isRevealed && submittedOption !== null

  return (
    <div className="answers" role="group" aria-label="Các phương án trả lời">
      {options.map((text, idx) => {
        const isWrong = wrongSet.has(idx)
        const isCorrect = isRevealed && correctIndex === idx
        const isSubmitted = !isRevealed && submittedOption === idx
        const isPending = !isRevealed && pendingOption === idx
        const isDimmed = hasSubmitted && !isSubmitted
        const isDisabled =
          readOnly ||
          disabled ||
          isWrong ||
          isRevealed ||
          pendingOption !== null ||
          submittedOption !== null

        const count = firstChoiceCounts ? (firstChoiceCounts[idx] ?? 0) : null
        const pct =
          count !== null && totalCompeting > 0
            ? Math.round((count / totalCompeting) * 100)
            : null

        const classes = ['answer']
        if (isCorrect) {
          classes.push('correct')
        } else if (isWrong) {
          classes.push('wrong')
        } else if (isSubmitted || isPending) {
          classes.push('submitted')
        } else if (isDimmed) {
          classes.push('dimmed')
        }

        return (
          <button
            key={idx}
            type="button"
            className={classes.join(' ')}
            disabled={isDisabled}
            aria-busy={isPending || undefined}
            aria-pressed={isSubmitted ? true : undefined}
            onClick={() => !isDisabled && onSelect?.(idx)}
            style={
              count !== null
                ? { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0 }
                : undefined
            }
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%' }}>
              <span className="letter" style={{ flexShrink: 0, marginRight: 0 }}>
                {LETTERS[idx]}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', lineHeight: 1.45 }}>{text}</span>
                {isPending && (
                  <span className="answer-subtag submitted">
                    <GameIcon name="clock" size={13} /> Đang gửi đáp án...
                  </span>
                )}
                {isSubmitted && (
                  <span className="answer-subtag submitted">✓ Đáp án đã nộp</span>
                )}
                {isWrong && (
                  <span className="answer-subtag wrong">✕ Đáp án bạn chọn chưa đúng</span>
                )}
                {isCorrect && (
                  <span className="answer-subtag correct">✓ Đáp án chính xác</span>
                )}
              </span>
            </div>
            {count !== null && (
              <div className="answer-dist">
                <div className="answer-dist-track">
                  <div
                    className="answer-dist-fill"
                    style={{
                      width: `${pct ?? 0}%`,
                      background: isCorrect ? '#267653' : '#b88424',
                    }}
                  />
                </div>
                <div className="answer-dist-meta">
                  <span>Đã chọn: {count} phiếu</span>
                  {pct !== null && <span>{pct}%</span>}
                </div>
              </div>
            )}
          </button>
        )
      })}
    </div>
  )
}
