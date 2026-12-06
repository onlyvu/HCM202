import type {
  PodiumGroup,
  PublicRankEntry,
  SpecialHonors,
} from '../../../../packages/contracts/index.ts'

export interface RankableParticipantInput {
  participantId: string
  displayName: string
  joinOrder: number
  totalScore: number
  quizScore: number
  pairsScore: number
  flightScore: number
  councilScore: number
  bambooScore: number
  bambooTechScore: number
  prevRank: number | null
  maxCombo: number
  prevMaxClimb: number
  earnedBadges: number[]
}

/**
 * Computes standard competition ranks (1, 2, 2, 4) ordered by totalScore DESC, joinOrder ASC.
 * Also calculates rankDelta (positive = climbed up), pointsToNextRank, and leader flags.
 */
export function computeCompetitionLeaderboard(
  inputs: ReadonlyArray<RankableParticipantInput>,
): PublicRankEntry[] {
  const sorted = [...inputs].sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore
    return a.joinOrder - b.joinOrder
  })

  // Distinct strictly higher score lookup
  const distinctScoresDesc: number[] = []
  for (const item of sorted) {
    if (distinctScoresDesc[distinctScoresDesc.length - 1] !== item.totalScore) {
      distinctScoresDesc.push(item.totalScore)
    }
  }

  const rawRanks: number[] = []
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i]!
    const prev = i > 0 ? sorted[i - 1] : undefined
    const rank = prev && prev.totalScore === curr.totalScore ? rawRanks[i - 1]! : i + 1
    rawRanks.push(rank)
  }

  const leaderCount = rawRanks.filter((r) => r === 1).length

  return sorted.map((item, idx) => {
    const rank = rawRanks[idx]!
    const isFirstRank = item.prevRank === null
    const rankDelta = item.prevRank !== null ? item.prevRank - rank : null
    const maxClimb = Math.max(item.prevMaxClimb, rankDelta !== null && rankDelta > 0 ? rankDelta : 0)

    const scoreTierIdx = distinctScoresDesc.indexOf(item.totalScore)
    const nextHigherScore = scoreTierIdx > 0 ? distinctScoresDesc[scoreTierIdx - 1]! : item.totalScore
    const pointsToNextRank = rank === 1 ? 0 : Math.max(1, nextHigherScore - item.totalScore)

    return {
      participantId: item.participantId,
      displayName: item.displayName,
      joinOrder: item.joinOrder,
      totalScore: item.totalScore,
      quizScore: item.quizScore,
      pairsScore: item.pairsScore,
      flightScore: item.flightScore,
      councilScore: item.councilScore,
      bambooScore: item.bambooScore,
      bambooTechScore: item.bambooTechScore,
      rank,
      prevRank: item.prevRank,
      rankDelta,
      isFirstRank,
      pointsToNextRank,
      isLeader: rank === 1,
      isTiedLeader: rank === 1 && leaderCount > 1,
      maxCombo: item.maxCombo,
      maxClimb,
      earnedBadges: [...item.earnedBadges],
    }
  })
}

/**
 * Builds Podium groups for ranks 1, 2, 3, preserving all tied participants at each rank boundary.
 */
export function buildPodiumGroups(entries: ReadonlyArray<PublicRankEntry>): PodiumGroup[] {
  const groups: PodiumGroup[] = []
  for (const r of [1, 2, 3] as const) {
    const matched = entries.filter((e) => e.rank === r)
    if (matched.length > 0) {
      groups.push({ rank: r, entries: matched })
    }
  }
  return groups
}

export function findStageBiggestClimber(
  entries: ReadonlyArray<PublicRankEntry>,
): { displayName: string; climbed: number } | null {
  let best: PublicRankEntry | null = null
  for (const entry of entries) {
    if (entry.rankDelta !== null && entry.rankDelta > 0) {
      if (!best || (entry.rankDelta > (best.rankDelta ?? 0))) {
        best = entry
      }
    }
  }
  return best && best.rankDelta ? { displayName: best.displayName, climbed: best.rankDelta } : null
}

export function computeSpecialHonors(entries: ReadonlyArray<PublicRankEntry>): SpecialHonors {
  let bestCombo: PublicRankEntry | null = null
  let bestClimb: PublicRankEntry | null = null
  let bestBamboo: PublicRankEntry | null = null

  for (const e of entries) {
    if (e.maxCombo > 0 && (!bestCombo || e.maxCombo > bestCombo.maxCombo)) {
      bestCombo = e
    }
    if (e.maxClimb > 0 && (!bestClimb || e.maxClimb > bestClimb.maxClimb)) {
      bestClimb = e
    }
    if (e.bambooTechScore > 0 && (!bestBamboo || e.bambooTechScore > bestBamboo.bambooTechScore)) {
      bestBamboo = e
    }
  }

  return {
    longestCombo: bestCombo
      ? { participantId: bestCombo.participantId, displayName: bestCombo.displayName, value: bestCombo.maxCombo }
      : null,
    biggestClimber: bestClimb
      ? { participantId: bestClimb.participantId, displayName: bestClimb.displayName, value: bestClimb.maxClimb }
      : null,
    straightestBamboo: bestBamboo
      ? { participantId: bestBamboo.participantId, displayName: bestBamboo.displayName, techScore: bestBamboo.bambooTechScore }
      : null,
  }
}
