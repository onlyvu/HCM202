export const MAX_QUIZ_COMBO_BONUS = 20
export const MAX_QUIZ_TOTAL_POINTS = 1770
export const QUIZ_RETRY_POINTS = 30
export const QUIZ_WRONG_PENALTY = 10
export const QUIZ_TIMEOUT_PENALTY = 15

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
 * Scores a wrong quiz submission:
 * Gentle -10 penalty bounded by both currentTotalScore and currentQuizScore
 * so quizScore never goes negative and minigame points are never wiped out.
 */
export function scoreQuizWrongAttempt(
  currentTotalScore: number,
  currentQuizScore: number = currentTotalScore,
): QuizScoreResult {
  const safeTotal = Math.max(0, Math.round(currentTotalScore))
  const safeQuiz = Math.max(0, Math.round(currentQuizScore))
  const deducted = Math.min(safeTotal, safeQuiz, QUIZ_WRONG_PENALTY)
  const appliedPenalty = deducted === 0 ? 0 : -deducted
  return {
    basePoints: 0,
    bonusPoints: 0,
    penaltyPoints: appliedPenalty,
    awardedPoints: appliedPenalty,
    newCombo: 0,
    newTotalScore: safeTotal - deducted,
  }
}

/**
 * Scores an unanswered quiz timeout:
 * -15 penalty bounded by both currentTotalScore and currentQuizScore
 * so quizScore never goes negative and minigame points are never wiped out.
 */
export function scoreQuizTimeout(
  currentTotalScore: number,
  currentQuizScore: number = currentTotalScore,
): QuizScoreResult {
  const safeTotal = Math.max(0, Math.round(currentTotalScore))
  const safeQuiz = Math.max(0, Math.round(currentQuizScore))
  const deducted = Math.min(safeTotal, safeQuiz, QUIZ_TIMEOUT_PENALTY)
  const appliedPenalty = deducted === 0 ? 0 : -deducted
  return {
    basePoints: 0,
    bonusPoints: 0,
    penaltyPoints: appliedPenalty,
    awardedPoints: appliedPenalty,
    newCombo: 0,
    newTotalScore: safeTotal - deducted,
  }
}
