import { createHash } from 'node:crypto'
import {
  BAMBOO_CONSTANTS,
  computeBambooX,
  type BambooSegmentSchedule,
} from '../../../../packages/contracts/index.ts'

export const MAX_MINIGAME_POINTS = 100
export const MAX_ALL_MINIGAMES_POINTS = 300
export const MAX_BAMBOO_TECH_POINTS = 600

export function scorePairsSubmission(
  submittedPairs: Record<string, string> | undefined | null,
  correctPairs: ReadonlyArray<{ leftId: string; rightId: string }>,
): { correctCount: number; awardedPoints: number; perLeftCorrect: Record<string, boolean> } {
  const safePairs = submittedPairs ?? {}
  // Reject duplicate rightId mappings (each right item may only match one left item)
  const usedRight = new Set<string>()
  const normalizedPairs: Record<string, string> = {}
  for (const [leftId, rightId] of Object.entries(safePairs)) {
    if (typeof rightId === 'string' && rightId && !usedRight.has(rightId)) {
      usedRight.add(rightId)
      normalizedPairs[leftId] = rightId
    }
  }

  let correctCount = 0
  const perLeftCorrect: Record<string, boolean> = {}
  for (const pair of correctPairs) {
    const ok = normalizedPairs[pair.leftId] === pair.rightId
    perLeftCorrect[pair.leftId] = ok
    if (ok) correctCount += 1
  }
  return {
    correctCount,
    awardedPoints: Math.min(MAX_MINIGAME_POINTS, correctCount * 25),
    perLeftCorrect,
  }
}

export function scoreCouncilSubmission(
  actionId: string | null | undefined,
  reasonId: string | null | undefined,
  correctActionId: string,
  correctReasonId: string,
): { actionCorrect: boolean; reasonCorrect: boolean; awardedPoints: number } {
  const actionCorrect = Boolean(actionId && actionId === correctActionId)
  const reasonCorrect = Boolean(actionCorrect && reasonId && reasonId === correctReasonId)
  const awardedPoints = actionCorrect ? 60 + (reasonCorrect ? 40 : 0) : 0
  return { actionCorrect, reasonCorrect, awardedPoints }
}

/**
 * Generates a deterministic 6-segment motion schedule from a seed string (e.g. roundId).
 * Speeds match the prototype progression (2.4 + 0.45*i px/frame @ 60fps = 144..279 px/s).
 */
export function createBambooSchedule(seedKey: string): BambooSegmentSchedule[] {
  const digest = createHash('sha256').update(seedKey).digest()
  const schedule: BambooSegmentSchedule[] = []
  for (let i = 0; i < BAMBOO_CONSTANTS.segments; i++) {
    const byteA = digest[i * 2] ?? 0
    const byteB = digest[i * 2 + 1] ?? 0
    const speedPxPerSec = Math.round((2.4 + 0.45 * i) * 60)
    const initialDir: 1 | -1 = byteA % 2 === 0 ? 1 : -1
    const phaseOffsetMs = (byteB % 12) * 150
    schedule.push({
      segmentNo: i + 1,
      speedPxPerSec,
      initialDir,
      phaseOffsetMs,
    })
  }
  return schedule
}

export function scoreBambooCoordinate(x: number): { deviationPx: number; techPoints: number } {
  const deviationPx = Math.abs(x - BAMBOO_CONSTANTS.cx)
  const techPoints =
    deviationPx <= BAMBOO_CONSTANTS.tol
      ? 100
      : Math.max(0, Math.round(100 * (1 - deviationPx / BAMBOO_CONSTANTS.maxDev)))
  return {
    deviationPx: Math.round(deviationPx * 100) / 100,
    techPoints,
  }
}

export function scoreBambooDropAtTime(
  seg: BambooSegmentSchedule,
  elapsedRoundMs: number,
): { x: number; deviationPx: number; techPoints: number } {
  const x = Math.round(computeBambooX(seg, elapsedRoundMs) * 100) / 100
  const { deviationPx, techPoints } = scoreBambooCoordinate(x)
  return { x, deviationPx, techPoints }
}

/**
 * Converts total technical bamboo points (0..600) ONCE into competition points (0..100).
 */
export function convertBambooTechPoints(totalTechPoints: number): number {
  const clamped = Math.max(0, Math.min(MAX_BAMBOO_TECH_POINTS, totalTechPoints))
  return Math.round(clamped / 6)
}
