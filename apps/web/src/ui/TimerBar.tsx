import React, { useEffect, useState } from 'react'
import { globalServerClock } from '../realtime/clock.ts'

export interface TimerBarProps {
  deadlineMs: number | null
  durationMs: number
  pausedLabel?: string
  onTickSecond?: (secRemaining: number) => void
}

export function TimerBar({
  deadlineMs,
  durationMs,
  pausedLabel,
  onTickSecond,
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
    const update = () => {
      const left = Math.max(0, deadlineMs - globalServerClock.now())
      setRemainingMs(left)
      const sec = Math.ceil(left / 1000)
      if (sec !== lastSec) {
        lastSec = sec
        if (sec > 0 && sec <= 3) {
          onTickSecond?.(sec)
        }
      }
    }
    update()
    const id = window.setInterval(update, 80)
    return () => window.clearInterval(id)
  }, [deadlineMs, onTickSecond])

  const safeDur = Math.max(1, durationMs)
  const pct = deadlineMs ? Math.max(0, Math.min(100, (remainingMs / safeDur) * 100)) : 0
  const secLeft = Math.ceil(remainingMs / 1000)
  const isLow = deadlineMs !== null && remainingMs > 0 && remainingMs < 5000

  return (
    <div className="timer" role="timer" aria-label="Thời gian còn lại">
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
