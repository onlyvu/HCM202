import React, { useEffect, useState } from 'react'
import { globalServerClock } from '../realtime/clock.ts'

export interface TimerBarProps {
  deadlineMs: number | null
  durationMs: number
  pausedLabel?: string
  tickThresholdSec?: number
  urgentThresholdSec?: number
  onTickSecond?: (secRemaining: number) => void
  onTimeUp?: () => void
}

export function TimerBar({
  deadlineMs,
  durationMs,
  pausedLabel,
  tickThresholdSec = 3,
  urgentThresholdSec = 5,
  onTickSecond,
  onTimeUp,
}: TimerBarProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    deadlineMs ? Math.max(0, deadlineMs - globalServerClock.now()) : 0,
  )

  useEffect(() => {
    if (!deadlineMs) {
      setRemainingMs(0)
      return
    }
    let lastSec: number | null = null
    let firedTimeUp = false
    const update = () => {
      const left = Math.max(0, deadlineMs - globalServerClock.now())
      setRemainingMs(left)
      const sec = Math.ceil(left / 1000)
      if (sec !== lastSec) {
        const prevSec = lastSec
        lastSec = sec
        if (sec > 0 && sec <= tickThresholdSec) {
          onTickSecond?.(sec)
        } else if (sec === 0 && prevSec !== null && prevSec > 0 && !firedTimeUp) {
          firedTimeUp = true
          onTimeUp?.()
        }
      }
    }
    update()
    const id = window.setInterval(update, 80)
    return () => window.clearInterval(id)
  }, [deadlineMs, onTickSecond, onTimeUp, tickThresholdSec])

  const safeDur = Math.max(1, durationMs)
  const pct = deadlineMs ? Math.max(0, Math.min(100, (remainingMs / safeDur) * 100)) : 0
  const secLeft = Math.ceil(remainingMs / 1000)
  const isLow = deadlineMs !== null && remainingMs > 0 && remainingMs < urgentThresholdSec * 1000

  return (
    <div className={`timer${isLow ? ' timer-urgent' : ''}`} role="timer" aria-label="Thời gian còn lại">
      <div className="timer-track">
        <div
          id="timerBar"
          className={isLow ? 'low' : ''}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span id="timerText">{pausedLabel ?? `${secLeft}s`}</span>
    </div>
  )
}
