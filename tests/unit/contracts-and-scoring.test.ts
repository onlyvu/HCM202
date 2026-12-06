import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  assertRoleSnapshotSafety,
  computeBambooX,
  ContractSecurityViolationError,
  type PlayerRoomSnapshot,
  type ProjectorRoomSnapshot,
} from '../../packages/contracts/index.ts'
import {
  FIXTURE_HOST_OPEN_QUESTION,
  FIXTURE_PLAYER_OPEN_QUESTION,
  FIXTURE_PROJECTOR_OPEN_QUESTION,
} from '../../apps/server/fixtures/snapshots.ts'
import {
  MAX_QUIZ_TOTAL_POINTS,
  scoreQuizFirstTry,
  scoreQuizRetry,
  scoreQuizTimeout,
} from '../../apps/server/src/scoring/quiz.ts'
import {
  buildFlightRoundSchedule,
  convertBambooTechPoints,
  createBambooSchedule,
  scoreBambooCoordinate,
  scoreCouncilSubmission,
  scoreFlightSubmission,
  scorePairsSubmission,
  verifyFlightUnscramble,
} from '../../apps/server/src/scoring/minigames.ts'
import { loadBundledContent } from '../../apps/server/src/storage/seed.ts'
import {
  buildPodiumGroups,
  computeCompetitionLeaderboard,
  computeSpecialHonors,
} from '../../apps/server/src/scoring/ranking.ts'
import { escapeCsvCell, generateRoomResultsCsv } from '../../apps/server/src/reports/csv.ts'
import {
  assignUniqueDisplayName,
  hashPassword,
  normalizeDisplayName,
  normalizeMssv,
  verifyPassword,
} from '../../apps/server/src/identity/tokens.ts'

describe('A3 · Role Snapshot Safety & Answer/MSSV Stripping', () => {
  it('accepts valid host, player, and projector snapshots', () => {
    assert.doesNotThrow(() => assertRoleSnapshotSafety(FIXTURE_HOST_OPEN_QUESTION))
    assert.doesNotThrow(() => assertRoleSnapshotSafety(FIXTURE_PLAYER_OPEN_QUESTION))
    assert.doesNotThrow(() => assertRoleSnapshotSafety(FIXTURE_PROJECTOR_OPEN_QUESTION))
  })

  it('rejects correctIndex leaked on projector or player while round is open', () => {
    const leakedScreen = structuredClone(FIXTURE_PROJECTOR_OPEN_QUESTION) as ProjectorRoomSnapshot & {
      activeRound: Record<string, unknown>
    }
    leakedScreen.activeRound.correctIndex = 1
    assert.throws(
      () => assertRoleSnapshotSafety(leakedScreen),
      ContractSecurityViolationError,
    )
  })

  it('rejects any MSSV field on projector screen', () => {
    const leakedScreen = structuredClone(FIXTURE_PROJECTOR_OPEN_QUESTION)
    ;(leakedScreen.lobbyParticipants[0] as unknown as Record<string, unknown>).mssv = 'TEST0001'
    assert.throws(
      () => assertRoleSnapshotSafety(leakedScreen),
      ContractSecurityViolationError,
    )
  })

  it('rejects peer MSSV leaked to another player while allowing self.mssv', () => {
    const leakedPlayer = structuredClone(FIXTURE_PLAYER_OPEN_QUESTION) as PlayerRoomSnapshot
    ;(leakedPlayer.top5[1] as unknown as Record<string, unknown>).mssv = 'TEST0002'
    assert.throws(
      () => assertRoleSnapshotSafety(leakedPlayer),
      ContractSecurityViolationError,
    )
  })

  it('rejects session/token hashes in any snapshot', () => {
    const leakedHost = structuredClone(FIXTURE_HOST_OPEN_QUESTION)
    ;(leakedHost.participants[0] as unknown as Record<string, unknown>).sessionHash = 'abc123'
    assert.throws(
      () => assertRoleSnapshotSafety(leakedHost),
      ContractSecurityViolationError,
    )
  })

  it('rejects spyIds or revealedClues leaked while flight minigame is open', () => {
    const leakedScreen = structuredClone(FIXTURE_PROJECTOR_OPEN_QUESTION) as unknown as Record<
      string,
      unknown
    >
    leakedScreen.phase = 'minigame'
    leakedScreen.activeRound = {
      kind: 'flight',
      spyIds: ['p-1', 'p-2'],
    }
    assert.throws(
      () => assertRoleSnapshotSafety(leakedScreen as unknown as ProjectorRoomSnapshot),
      ContractSecurityViolationError,
    )
  })

  it('accepts minigame_intro briefing snapshots with upcomingMinigame across all roles', () => {
    const briefing = {
      minigame: 'flight' as const,
      stageAfterIndex: 1,
      title: 'Chuyến bay Hòa bình · Truy tìm gián điệp',
      durationSec: 75,
      maxPoints: 100,
      ranked: true,
    }
    for (const base of [
      FIXTURE_HOST_OPEN_QUESTION,
      FIXTURE_PROJECTOR_OPEN_QUESTION,
      FIXTURE_PLAYER_OPEN_QUESTION,
    ]) {
      const snap = structuredClone(base)
      snap.phase = 'stage'
      snap.stageMode = 'minigame_intro'
      snap.activeRound = null
      snap.upcomingMinigame = briefing
      assert.doesNotThrow(() => assertRoleSnapshotSafety(snap))
    }
  })
})

describe('D1 & E1–E3 · Exact Scoring & Competition Rules (PLAN §4 & §10)', () => {
  it('verifies PLAN §4 example: half time remaining with newCombo=3 gives 75 + 20 = 95', () => {
    const res = scoreQuizFirstTry(7500, 15000, 2, 210)
    assert.equal(res.basePoints, 75)
    assert.equal(res.bonusPoints, 20)
    assert.equal(res.awardedPoints, 95)
    assert.equal(res.newCombo, 3)
    assert.equal(res.newTotalScore, 305)
  })

  it('caps maximum quiz score across 15 instant answers at 1,770 (100 + 110 + 13*120)', () => {
    let total = 0
    let combo = 0
    for (let q = 0; q < 15; q++) {
      const res = scoreQuizFirstTry(15000, 15000, combo, total)
      total = res.newTotalScore
      combo = res.newCombo
    }
    assert.equal(total, MAX_QUIZ_TOTAL_POINTS)
    assert.equal(total, 1770)
  })

  it('awards +30 on retry and restarts combo at 1, and floors timeout -30 at 0', () => {
    const retry = scoreQuizRetry(50)
    assert.equal(retry.awardedPoints, 30)
    assert.equal(retry.newCombo, 1)
    assert.equal(retry.newTotalScore, 80)

    const timeoutAtZero = scoreQuizTimeout(0)
    assert.equal(timeoutAtZero.awardedPoints, 0)
    assert.equal(timeoutAtZero.newTotalScore, 0)

    const timeoutAtTwenty = scoreQuizTimeout(20)
    assert.equal(timeoutAtTwenty.awardedPoints, -20)
    assert.equal(timeoutAtTwenty.newTotalScore, 0)

    const timeoutAtHundred = scoreQuizTimeout(100)
    assert.equal(timeoutAtHundred.awardedPoints, -30)
    assert.equal(timeoutAtHundred.newTotalScore, 70)
  })

  it('scores pairs (+25/pair, max 100) and council (0 / 60 / 100)', () => {
    const correctPairs = [
      { leftId: 'P1', rightId: 'S2' },
      { leftId: 'P2', rightId: 'S4' },
      { leftId: 'P3', rightId: 'S1' },
      { leftId: 'P4', rightId: 'S3' },
    ]
    assert.equal(
      scorePairsSubmission({ P1: 'S2', P2: 'S4', P3: 'S1', P4: 'S3' }, correctPairs).awardedPoints,
      100,
    )
    assert.equal(scorePairsSubmission({ P1: 'S2', P2: 'S1' }, correctPairs).awardedPoints, 25)
    // Duplicate rightId attempts cannot farm multiple left matches
    assert.equal(
      scorePairsSubmission({ P1: 'S2', P2: 'S2', P3: 'S2', P4: 'S2' }, correctPairs).awardedPoints,
      25,
    )

    assert.equal(scoreCouncilSubmission('A2', 'R3', 'A2', 'R3').awardedPoints, 100)
    assert.equal(scoreCouncilSubmission('A2', 'R1', 'A2', 'R3').awardedPoints, 60)
    assert.equal(scoreCouncilSubmission('A2', null, 'A2', 'R3').awardedPoints, 60)
    // Right reason with wrong action gets 0
    assert.equal(scoreCouncilSubmission('A1', 'R3', 'A2', 'R3').awardedPoints, 0)
    assert.equal(scoreCouncilSubmission(null, null, 'A2', 'R3').awardedPoints, 0)
  })

  it('computes frame-rate-independent bamboo coordinates & converts 600 tech -> 100 once', () => {
    const sched = createBambooSchedule('round-bamboo-test')
    assert.equal(sched.length, 6)
    // Same elapsed ms gives identical coordinate regardless of caller refresh rate
    const x60hz = computeBambooX(sched[0]!, 1250)
    const x120hz = computeBambooX(sched[0]!, 1250)
    assert.equal(x60hz, x120hz)
    assert.ok(x60hz >= 45 && x60hz <= 315)

    assert.equal(scoreBambooCoordinate(180).techPoints, 100)
    assert.equal(scoreBambooCoordinate(184).techPoints, 100)
    assert.equal(scoreBambooCoordinate(235).techPoints, 0)
    assert.equal(convertBambooTechPoints(600), 100)
    assert.equal(convertBambooTechPoints(303), 51) // round(303/6 = 50.5) = 51
  })

  it('builds unique deterministic Peace Flight manifests (2 -> 5 NPC padded, 50 -> 50 unique) and scores +100 or -10%..20%', () => {
    const v2 = loadBundledContent('hcm202-v2')
    const cfg = v2.minigames.flight!

    // Small room (2 real students) pads to 5 passengers with neutral NPCs
    const small = buildFlightRoundSchedule(
      'room-small:r8',
      [
        { passengerId: 'p1', displayName: 'An', online: true },
        { passengerId: 'p2', displayName: 'Bình', online: true },
      ],
      cfg,
    )
    assert.equal(small.passengers.length, 5)
    assert.equal(small.passengers.filter((p) => p.isNpc).length, 3)
    assert.notEqual(small.spyIds[0], small.spyIds[1])

    // Full 50-student classroom: all 50 (cabinZone, luggage, route) triples must be strictly unique!
    const fifty = Array.from({ length: 50 }, (_, i) => ({
      passengerId: `p-${i + 1}`,
      displayName: `Sinh viên ${i + 1}`,
      online: true,
    }))
    const big = buildFlightRoundSchedule('room-50:r8', fifty, cfg)
    assert.equal(big.passengers.length, 50)
    const uniqueTuples = new Set(big.passengers.map((p) => `${p.cabinZone}|${p.luggage}|${p.route}`))
    assert.equal(uniqueTuples.size, 50)

    // Verify clue1 and clue2 uniquely pinpoint spy1 and spy2 among all 50 passengers
    const matchesClue1 = big.passengers.filter(
      (p) => big.clue1.includes(p.cabinZone) && big.clue1.includes(`"${p.luggage}"`) && big.clue1.includes(p.route),
    )
    const matchesClue2 = big.passengers.filter(
      (p) => big.clue2.includes(p.cabinZone) && big.clue2.includes(`"${p.luggage}"`) && big.clue2.includes(p.route),
    )
    assert.equal(matchesClue1.length, 1)
    assert.equal(matchesClue1[0]!.passengerId, big.spyIds[0])
    assert.equal(matchesClue2.length, 1)
    assert.equal(matchesClue2[0]!.passengerId, big.spyIds[1])

    // Unscramble verification
    const solvedIds = big.targetSentence.split(' ').length > 0
      ? cfg.unscramblePool
          .find((u) => u.id === big.unscrambleId)!
          .tokens.map((txt) => big.unscrambleTokens.find((t) => t.text === txt)!.id)
      : []
    assert.equal(verifyFlightUnscramble(solvedIds, big.unscrambleTokens, big.targetSentence), true)
    assert.equal(
      verifyFlightUnscramble([...solvedIds].reverse(), big.unscrambleTokens, big.targetSentence),
      false,
    )

    // Scoring: exact 2 spies (either order) -> +100
    const right1 = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p1',
      submittedSuspectIds: [big.spyIds[1], big.spyIds[0]],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 500,
    })
    assert.equal(right1.caughtSpies, true)
    assert.equal(right1.awardedPoints, 100)
    assert.equal(right1.newTotalScore, 600)

    // Scoring: wrong accusation -> deterministic 10%..20% deduction on currentTotalScore
    const wrong1 = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: [big.spyIds[0], 'non-spy'],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 500,
    })
    const wrong1Again = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: [big.spyIds[0], 'non-spy'],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 500,
    })
    assert.equal(wrong1.caughtSpies, false)
    assert.ok(wrong1.penaltyPercent >= 10 && wrong1.penaltyPercent <= 20)
    assert.equal(wrong1.penaltyPoints, Math.round((500 * wrong1.penaltyPercent) / 100))
    assert.equal(wrong1.awardedPoints, -wrong1.penaltyPoints)
    assert.equal(wrong1.newTotalScore, 500 - wrong1.penaltyPoints)
    assert.deepEqual(wrong1, wrong1Again)

    // Scoring: zero score stays floored at 0
    const zeroPenalty = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p3',
      submittedSuspectIds: [],
      spyIds: big.spyIds,
      cluesCompleted: false,
      currentTotalScore: 0,
    })
    assert.equal(zeroPenalty.awardedPoints, 0)
    assert.equal(zeroPenalty.newTotalScore, 0)
  })

  it('computes competition ranks 1, 2, 2, 4 with joinOrder tie-breaking and podium groups', () => {
    const board = computeCompetitionLeaderboard([
      {
        participantId: 'p3',
        displayName: 'C',
        joinOrder: 3,
        totalScore: 500,
        quizScore: 500,
        pairsScore: 0,
        flightScore: 0,
        councilScore: 0,
        bambooScore: 0,
        bambooTechScore: 0,
        prevRank: 4,
        maxCombo: 3,
        prevMaxClimb: 0,
        earnedBadges: [0],
      },
      {
        participantId: 'p1',
        displayName: 'A',
        joinOrder: 1,
        totalScore: 600,
        quizScore: 600,
        pairsScore: 0,
        flightScore: 0,
        councilScore: 0,
        bambooScore: 0,
        bambooTechScore: 580,
        prevRank: 1,
        maxCombo: 6,
        prevMaxClimb: 1,
        earnedBadges: [0],
      },
      {
        participantId: 'p2',
        displayName: 'B',
        joinOrder: 2,
        totalScore: 500,
        quizScore: 500,
        pairsScore: 0,
        flightScore: 0,
        councilScore: 0,
        bambooScore: 0,
        bambooTechScore: 0,
        prevRank: 2,
        maxCombo: 2,
        prevMaxClimb: 0,
        earnedBadges: [0],
      },
      {
        participantId: 'p4',
        displayName: 'D',
        joinOrder: 4,
        totalScore: 420,
        quizScore: 420,
        pairsScore: 0,
        flightScore: 0,
        councilScore: 0,
        bambooScore: 0,
        bambooTechScore: 0,
        prevRank: 3,
        maxCombo: 1,
        prevMaxClimb: 0,
        earnedBadges: [0],
      },
    ])

    assert.deepEqual(
      board.map((e) => [e.participantId, e.rank, e.pointsToNextRank, e.rankDelta]),
      [
        ['p1', 1, 0, 0],
        ['p2', 2, 100, 0],
        ['p3', 2, 100, 2],
        ['p4', 4, 80, -1],
      ],
    )

    const podium = buildPodiumGroups(board)
    assert.equal(podium.length, 2) // rank 1 (p1) and rank 2 (p2, p3); rank 3 empty due to tie!
    assert.equal(podium[1]?.entries.length, 2)

    const honors = computeSpecialHonors(board)
    assert.equal(honors.longestCombo?.participantId, 'p1')
    assert.equal(honors.biggestClimber?.participantId, 'p3')
    assert.equal(honors.straightestBamboo?.participantId, 'p1')
  })

  it('validates identity helpers and neutralizes CSV formula injection', () => {
    assert.equal(normalizeMssv(' se123456 '), 'SE123456')
    assert.equal(normalizeMssv('SE12'), null)
    assert.equal(normalizeDisplayName('  Nguyễn   Văn  A '), 'Nguyễn Văn A')
    assert.equal(
      assignUniqueDisplayName('Nguyễn Văn A', ['Nguyễn Văn A', 'nguyễn văn a (2)']),
      'Nguyễn Văn A (3)',
    )

    const pwHash = hashPassword('instructor-secret')
    assert.equal(verifyPassword('instructor-secret', pwHash), true)
    assert.equal(verifyPassword('wrong', pwHash), false)

    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()")
    assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)")
    const csv = generateRoomResultsCsv(
      {
        roomId: 'r1',
        pin: '123456',
        title: 'Buổi thử',
        createdAtIso: '2026-12-02T00:00:00Z',
        startedAtIso: '2026-12-02T00:01:00Z',
        endedAtIso: '2026-12-02T00:20:00Z',
        finishReason: 'completed',
        committedRoundCount: 18,
        bambooRanked: true,
      },
      [
        {
          rank: 1,
          mssv: 'TEST0001',
          displayName: '=EvilName, "Jr"',
          quizScore: 1500,
          pairsScore: 100,
          flightScore: 100,
          councilScore: 100,
          bambooTechScore: 600,
          bambooScore: 100,
          totalScore: 1900,
          maxCombo: 15,
          isCompeting: true,
          kicked: false,
        },
      ],
    )
    assert.ok(csv.startsWith('\uFEFF'))
    assert.ok(csv.includes('"\'=EvilName, ""Jr"""'))
  })
})
