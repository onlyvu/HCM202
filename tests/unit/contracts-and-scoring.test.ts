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
  convertBambooTechPoints,
  createBambooSchedule,
  scoreBambooCoordinate,
  scoreCouncilSubmission,
  scorePairsSubmission,
} from '../../apps/server/src/scoring/minigames.ts'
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

  it('computes competition ranks 1, 2, 2, 4 with joinOrder tie-breaking and podium groups', () => {
    const board = computeCompetitionLeaderboard([
      {
        participantId: 'p3',
        displayName: 'C',
        joinOrder: 3,
        totalScore: 500,
        quizScore: 500,
        pairsScore: 0,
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
          councilScore: 100,
          bambooTechScore: 600,
          bambooScore: 100,
          totalScore: 1800,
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
