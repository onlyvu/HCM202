import { createHash } from 'node:crypto'
import {
  BAMBOO_CONSTANTS,
  computeBambooX,
  type BambooSegmentSchedule,
  type FlightPassengerPublic,
} from '../../../../packages/contracts/index.ts'
import type { FlightMinigameConfigJson } from '../storage/seed.ts'

export const MAX_MINIGAME_POINTS = 100
export const MAX_ALL_MINIGAMES_POINTS = 400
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

// =============================================================================
// Peace Flight Spy Hunt Minigame (Stage 2 -> Deterministic Manifest & Scoring)
// =============================================================================

export interface FlightRoundSchedule {
  passengers: FlightPassengerPublic[]
  spyIds: [string, string]
  unscrambleId: string
  unscrambleTokens: Array<{ id: string; text: string }>
  targetSentence: string
  quizId: string
  quizPrompt: string
  quizOptions: [string, string, string, string]
  correctQuizIndex: number
  quizExplanation: string
  clue1: string
  clue2: string
}

function createDeterministicRng(seedKey: string): () => number {
  let counter = 0
  return () => {
    const hash = createHash('sha256')
      .update(seedKey)
      .update(':')
      .update(String(counter++))
      .digest()
    return hash.readUInt32BE(0) / 0x1_0000_0000
  }
}

function deterministicShuffle<T>(items: ReadonlyArray<T>, seedKey: string): T[] {
  const arr = [...items]
  const rand = createDeterministicRng(seedKey)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

export function buildFlightRoundSchedule(
  seedKey: string,
  realPassengers: ReadonlyArray<{
    passengerId: string
    displayName: string
    online: boolean
  }>,
  config: FlightMinigameConfigJson,
): FlightRoundSchedule {
  const baseList: Array<{
    passengerId: string
    displayName: string
    isNpc: boolean
    online: boolean
  }> = realPassengers.map((p) => ({
    passengerId: p.passengerId,
    displayName: p.displayName,
    isNpc: false,
    online: p.online,
  }))

  let npcIdx = 0
  while (baseList.length < 5) {
    const npcName = config.npcPassengers[npcIdx % config.npcPassengers.length] ?? `Đại biểu Hòa bình ${npcIdx + 1}`
    baseList.push({
      passengerId: `npc-${npcIdx + 1}`,
      displayName: npcName,
      isNpc: true,
      online: true,
    })
    npcIdx += 1
  }

  // Shuffle seating order deterministically so spies & seat positions vary per round
  const ordered = deterministicShuffle(baseList, `${seedKey}:seating`)
  const zones = config.cabinZones.length >= 4 ? config.cabinZones : ['Khoang Đầu', 'Khoang Cánh Trước', 'Khoang Cánh Sau', 'Khoang Đuôi']
  const totalCount = ordered.length
  const basePerZone = Math.floor(totalCount / zones.length)
  const remainder = totalCount % zones.length

  const seatCols = ['A', 'B', 'C', 'D'] as const
  const passengers: FlightPassengerPublic[] = []

  let cursor = 0
  let currentRow = 1
  for (let zIdx = 0; zIdx < zones.length; zIdx++) {
    const zoneCount = basePerZone + (zIdx < remainder ? 1 : 0)
    if (zoneCount === 0) continue

    // Build all unique (luggage, route) pairs inside this zone (12 x 12 = 144 > 125 max per zone)
    const pairs: Array<{ luggage: string; route: string }> = []
    for (const luggage of config.luggageItems) {
      for (const route of config.routes) {
        pairs.push({ luggage, route })
      }
    }
    const shuffledPairs = deterministicShuffle(pairs, `${seedKey}:zone:${zIdx}`)
    const zoneName = zones[zIdx]!

    for (let i = 0; i < zoneCount; i++) {
      const person = ordered[cursor++]!
      const dossier = shuffledPairs[i % shuffledPairs.length]!
      const row = currentRow + Math.floor(i / 4)
      const col = seatCols[i % 4]!
      passengers.push({
        passengerId: person.passengerId,
        displayName: person.displayName,
        seatCode: `${row}${col}`,
        cabinZone: zoneName,
        luggage: dossier.luggage,
        route: dossier.route,
        isNpc: person.isNpc,
        online: person.online,
      })
    }
    currentRow += Math.ceil(zoneCount / 4)
  }

  // Pick 2 distinct spies deterministically
  const spyIndices = deterministicShuffle(
    passengers.map((_, i) => i),
    `${seedKey}:spies`,
  )
  const spy1 = passengers[spyIndices[0]!]!
  const spy2 = passengers[spyIndices[1]!]!
  const spyIds: [string, string] = [spy1.passengerId, spy2.passengerId]

  // Pick 1 unscramble puzzle & 1 HCM quiz question
  const metaDigest = createHash('sha256').update(`${seedKey}:puzzles`).digest()
  const unscrambleItem = config.unscramblePool[metaDigest[0]! % config.unscramblePool.length]!
  const quizItem = config.quizPool[metaDigest[1]! % config.quizPool.length]!

  const targetSentence = unscrambleItem.tokens.join(' ')
  const rawTokens = unscrambleItem.tokens.map((text, idx) => ({
    id: `w${idx + 1}`,
    text,
  }))
  const shuffledTokens = deterministicShuffle(rawTokens, `${seedKey}:words`)
  if (shuffledTokens.map((t) => t.text).join(' ') === targetSentence && shuffledTokens.length >= 2) {
    const tmp = shuffledTokens[0]!
    shuffledTokens[0] = shuffledTokens[1]!
    shuffledTokens[1] = tmp
  }

  const clue1 = `Manh mối #1: Gián điệp thứ nhất ngồi tại ${spy1.cabinZone}, mang theo "${spy1.luggage}" và bay tuyến ${spy1.route}.`
  const clue2 = `Manh mối #2: Gián điệp thứ hai ngồi tại ${spy2.cabinZone}, mang theo "${spy2.luggage}" và bay tuyến ${spy2.route}.`

  return {
    passengers,
    spyIds,
    unscrambleId: unscrambleItem.id,
    unscrambleTokens: shuffledTokens,
    targetSentence,
    quizId: quizItem.id,
    quizPrompt: quizItem.prompt,
    quizOptions: [...quizItem.options] as [string, string, string, string],
    correctQuizIndex: quizItem.correctIndex,
    quizExplanation: quizItem.explanation,
    clue1,
    clue2,
  }
}

export function verifyFlightUnscramble(
  wordIds: ReadonlyArray<string> | null | undefined,
  tokens: ReadonlyArray<{ id: string; text: string }>,
  targetSentence: string,
): boolean {
  if (!Array.isArray(wordIds) || wordIds.length !== tokens.length) return false
  const byId = new Map(tokens.map((t) => [t.id, t.text]))
  const seen = new Set<string>()
  const assembled: string[] = []
  for (const id of wordIds) {
    if (typeof id !== 'string' || seen.has(id) || !byId.has(id)) return false
    seen.add(id)
    assembled.push(byId.get(id)!)
  }
  return assembled.join(' ').trim() === targetSentence.trim()
}

export const FLIGHT_TURBULENCE_PENALTY_PERCENT = 10
export const MAX_FLIGHT_TURBULENCE_DEDUCTION = 100

export function computeFlightPenaltyPercent(
  _roomId: string,
  _roundId: string,
  _participantId: string,
): number {
  return FLIGHT_TURBULENCE_PENALTY_PERCENT
}

export function scoreFlightSubmission(input: {
  roomId: string
  roundId: string
  participantId: string
  submittedSuspectIds: ReadonlyArray<string> | null | undefined
  spyIds: [string, string]
  cluesCompleted: boolean
  clue1Unlocked?: boolean
  clue2Unlocked?: boolean
  currentTotalScore: number
}): {
  caughtSpies: boolean
  matchedSpyCount: number
  outcomeKind: 'flight_clear' | 'flight_partial' | 'flight_turbulence'
  penaltyPercent: number
  penaltyPoints: number
  awardedPoints: number
  newTotalScore: number
} {
  const safeTotal = Math.max(0, Math.round(input.currentTotalScore))
  const safeSuspects = Array.isArray(input.submittedSuspectIds)
    ? Array.from(new Set(input.submittedSuspectIds.filter((s) => typeof s === 'string' && s.length > 0)))
    : []
  const matchedSpyCount = safeSuspects.filter(
    (sid) => sid === input.spyIds[0] || sid === input.spyIds[1],
  ).length
  const clue1 = Boolean(input.clue1Unlocked || input.cluesCompleted)
  const clue2 = Boolean(input.clue2Unlocked || input.cluesCompleted)
  const bothClues = Boolean(input.cluesCompleted || (clue1 && clue2))

  // 1. Caught both spies (2/2) after unlocking clues -> +100
  if (bothClues && safeSuspects.length === 2 && matchedSpyCount === 2) {
    return {
      caughtSpies: true,
      matchedSpyCount: 2,
      outcomeKind: 'flight_clear',
      penaltyPercent: 0,
      penaltyPoints: 0,
      awardedPoints: MAX_MINIGAME_POINTS,
      newTotalScore: safeTotal + MAX_MINIGAME_POINTS,
    }
  }

  // 2. Caught 1 of 2 spies after unlocking both clues -> +40 partial detective credit
  if (bothClues && safeSuspects.length === 2 && matchedSpyCount === 1) {
    return {
      caughtSpies: false,
      matchedSpyCount: 1,
      outcomeKind: 'flight_partial',
      penaltyPercent: 0,
      penaltyPoints: 0,
      awardedPoints: 40,
      newTotalScore: safeTotal + 40,
    }
  }

  // 3. Actively decoded clues but time expired before locking 2 suspects -> +20 (2 clues) / +10 (1 clue)
  if ((clue1 || clue2) && safeSuspects.length < 2) {
    const partialBonus = bothClues ? 20 : 10
    return {
      caughtSpies: false,
      matchedSpyCount,
      outcomeKind: 'flight_partial',
      penaltyPercent: 0,
      penaltyPoints: 0,
      awardedPoints: partialBonus,
      newTotalScore: safeTotal + partialBonus,
    }
  }

  // 4. Accused 2 innocent passengers (0/2 spies) or timed out with 0 clues -> fair -10% (capped at -100)
  const penaltyPercent = computeFlightPenaltyPercent(
    input.roomId,
    input.roundId,
    input.participantId,
  )
  const rawDeduction = Math.round((safeTotal * penaltyPercent) / 100)
  const actualPenalty = Math.max(
    0,
    Math.min(safeTotal, MAX_FLIGHT_TURBULENCE_DEDUCTION, rawDeduction),
  )
  return {
    caughtSpies: false,
    matchedSpyCount,
    outcomeKind: 'flight_turbulence',
    penaltyPercent,
    penaltyPoints: actualPenalty,
    awardedPoints: actualPenalty === 0 ? 0 : -actualPenalty,
    newTotalScore: safeTotal - actualPenalty,
  }
}
