export const MAX_QUIZ_COMBO_BONUS = 20
export const MAX_QUIZ_TOTAL_POINTS = 1770
export const QUIZ_RETRY_POINTS = 30
export const QUIZ_TIMEOUT_PENALTY = 30

export interface QuizScoreResult {
  basePoints: number
  bonusPoints: number
  penaltyPoints: number
  awardedPoints: number
  newCombo: number
  newTotalScore: number
}

/**
 * Scores a first-try right answer per PLAN §4:
 * base = 50 + round(50 * remainingMs / durationMs)
 * bonus = min(20, 10 * (newCombo - 1))
 */
export function scoreQuizFirstTry(
  remainingMs: number,
  durationMs: number,
  prevCombo: number,
  currentTotalScore: number,
): QuizScoreResult {
  const safeDuration = Math.max(1, durationMs)
  const clampedRemaining = Math.max(0, Math.min(safeDuration, remainingMs))
  const newCombo = prevCombo + 1
  const basePoints = 50 + Math.round((50 * clampedRemaining) / safeDuration)
  const bonusPoints = Math.min(MAX_QUIZ_COMBO_BONUS, 10 * (newCombo - 1))
  const awardedPoints = basePoints + bonusPoints
  return {
    basePoints,
    bonusPoints,
    penaltyPoints: 0,
    awardedPoints,
    newCombo,
    newTotalScore: currentTotalScore + awardedPoints,
  }
}

/**
 * Scores a right answer after one or more wrong tries in the same round per PLAN §4:
 * +30 points, no combo bonus on this question, combo restarts at 1 for the next question.
 */
export function scoreQuizRetry(currentTotalScore: number): QuizScoreResult {
  return {
    basePoints: QUIZ_RETRY_POINTS,
    bonusPoints: 0,
    penaltyPoints: 0,
    awardedPoints: QUIZ_RETRY_POINTS,
    newCombo: 1,
    newTotalScore: currentTotalScore + QUIZ_RETRY_POINTS,
  }
}

/**
 * Scores a round timeout (did not answer right before deadline) per PLAN §4:
 * -30 points, total score floored at 0, combo resets to 0.
 */
export function scoreQuizTimeout(currentTotalScore: number): QuizScoreResult {
  const nextTotal = Math.max(0, currentTotalScore - QUIZ_TIMEOUT_PENALTY)
  const appliedPenalty = nextTotal - currentTotalScore // <= 0
  return {
    basePoints: 0,
    bonusPoints: 0,
    penaltyPoints: appliedPenalty,
    awardedPoints: appliedPenalty,
    newCombo: 0,
    newTotalScore: nextTotal,
  }
}
