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
  QUIZ_TIMEOUT_PENALTY,
  QUIZ_WRONG_PENALTY,
  scoreQuizFirstTry,
  scoreQuizRetry,
  scoreQuizTimeout,
  scoreQuizWrongAttempt,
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

  it('awards +30 on retry, applies gentle -10 wrong / -15 timeout penalties, and protects minigame points from quiz wipeouts', () => {
    assert.equal(QUIZ_WRONG_PENALTY, 10)
    assert.equal(QUIZ_TIMEOUT_PENALTY, 15)

    const retry = scoreQuizRetry(50)
    assert.equal(retry.awardedPoints, 30)
    assert.equal(retry.newCombo, 1)
    assert.equal(retry.newTotalScore, 80)

    const wrongAtZero = scoreQuizWrongAttempt(0, 0)
    assert.equal(wrongAtZero.awardedPoints, 0)
    assert.equal(wrongAtZero.newTotalScore, 0)

    // Minigame points (100) are protected when quizScore is 0!
    const wrongWithOnlyMinigamePoints = scoreQuizWrongAttempt(100, 0)
    assert.equal(wrongWithOnlyMinigamePoints.awardedPoints, 0)
    assert.equal(wrongWithOnlyMinigamePoints.newTotalScore, 100)

    const wrongAtHundred = scoreQuizWrongAttempt(100, 100)
    assert.equal(wrongAtHundred.awardedPoints, -10)
    assert.equal(wrongAtHundred.newTotalScore, 90)

    const timeoutAtZero = scoreQuizTimeout(0, 0)
    assert.equal(timeoutAtZero.awardedPoints, 0)
    assert.equal(timeoutAtZero.newTotalScore, 0)

    const timeoutAtTen = scoreQuizTimeout(10, 10)
    assert.equal(timeoutAtTen.awardedPoints, -10)
    assert.equal(timeoutAtTen.newTotalScore, 0)

    const timeoutAtHundred = scoreQuizTimeout(100, 100)
    assert.equal(timeoutAtHundred.awardedPoints, -15)
    assert.equal(timeoutAtHundred.newTotalScore, 85)

    // Timeout with 100 minigame points and 5 quiz points only deducts up to 5 quiz points!
    const timeoutBoundedByQuiz = scoreQuizTimeout(105, 5)
    assert.equal(timeoutBoundedByQuiz.awardedPoints, -5)
    assert.equal(timeoutBoundedByQuiz.newTotalScore, 100)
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

    // Scoring: caught 1 of 2 spies after unlocking both clues -> +40 partial detective credit
    const partialOneSpy = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: [big.spyIds[0], 'non-spy'],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 500,
    })
    assert.equal(partialOneSpy.caughtSpies, false)
    assert.equal(partialOneSpy.outcomeKind, 'flight_partial')
    assert.equal(partialOneSpy.penaltyPercent, 0)
    assert.equal(partialOneSpy.awardedPoints, 40)
    assert.equal(partialOneSpy.newTotalScore, 540)

    // Scoring: unlocked clues but timed out before selecting 2 suspects -> +20 (2 clues) / +10 (1 clue)
    const partialClues2 = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: [],
      spyIds: big.spyIds,
      cluesCompleted: true,
      clue1Unlocked: true,
      clue2Unlocked: true,
      currentTotalScore: 500,
    })
    assert.equal(partialClues2.outcomeKind, 'flight_partial')
    assert.equal(partialClues2.awardedPoints, 20)
    assert.equal(partialClues2.newTotalScore, 520)

    const partialClue1 = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: [],
      spyIds: big.spyIds,
      cluesCompleted: false,
      clue1Unlocked: true,
      clue2Unlocked: false,
      currentTotalScore: 500,
    })
    assert.equal(partialClue1.outcomeKind, 'flight_partial')
    assert.equal(partialClue1.awardedPoints, 10)
    assert.equal(partialClue1.newTotalScore, 510)

    // Scoring: accused 2 innocent passengers (0/2 spies) -> fair deterministic -10% (capped at -100)
    const wrongBoth = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: ['innocent-1', 'innocent-2'],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 500,
    })
    assert.equal(wrongBoth.caughtSpies, false)
    assert.equal(wrongBoth.outcomeKind, 'flight_turbulence')
    assert.equal(wrongBoth.penaltyPercent, 10)
    assert.equal(wrongBoth.penaltyPoints, 50)
    assert.equal(wrongBoth.awardedPoints, -50)
    assert.equal(wrongBoth.newTotalScore, 450)

    // High score turbulence deduction caps at -100
    const wrongCapped = scoreFlightSubmission({
      roomId: 'r1',
      roundId: 'rd8',
      participantId: 'p2',
      submittedSuspectIds: ['innocent-1', 'innocent-2'],
      spyIds: big.spyIds,
      cluesCompleted: true,
      currentTotalScore: 1500,
    })
    assert.equal(wrongCapped.penaltyPoints, 100)
    assert.equal(wrongCapped.awardedPoints, -100)
    assert.equal(wrongCapped.newTotalScore, 1400)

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

  it('verifies hcm202-v2 includes all 11 new Nội lực × Ngoại lực questions verbatim with exact answer keys and unique flight unscramble tokens', () => {
    const v2 = loadBundledContent('hcm202-v2')
    const allQuestions = v2.stages.flatMap((s) => s.questions)
    assert.equal(v2.stages.length, 5)
    assert.equal(allQuestions.length, 15)

    const requiredNewQuestions: ReadonlyArray<{ prompt: string; correctIndex: number; answer: string }> = [
      {
        prompt:
          'Việt Nam nhận được hỗ trợ quốc tế để triển khai một dự án, nhưng kết quả thấp vì thiếu nhân lực và năng lực quản lý trong nước. Nếu áp dụng đúng tư tưởng độc lập, tự chủ, ưu tiên nào hợp lý nhất?',
        correctIndex: 2,
        answer: 'Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài',
      },
      {
        prompt:
          'Trong một cuộc đàm phán, Việt Nam kiên trì bảo vệ lợi ích của mình nhưng vẫn tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác. Cách tiếp cận này thể hiện rõ nhất:',
        correctIndex: 1,
        answer: 'Kết hợp độc lập, tự chủ với hợp tác có nguyên tắc',
      },
      {
        prompt:
          'Một quốc gia cho rằng “muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài”. Theo nội dung bài học, điểm sai nằm ở đâu?',
        correctIndex: 0,
        answer: 'Đồng nhất độc lập, tự chủ với biệt lập',
      },
      {
        prompt:
          'Trong hợp tác khu vực, Việt Nam vừa theo đuổi lợi ích phát triển của mình vừa tham gia xây dựng môi trường hòa bình, ổn định và hợp tác chung. Đây là ví dụ rõ nhất cho:',
        correctIndex: 1,
        answer: 'Kết hợp lợi ích quốc gia với lợi ích chung',
      },
      {
        prompt:
          'Một quốc gia có nội lực mạnh nhưng không tham gia hợp tác quốc tế trong các vấn đề mà một nước không thể tự giải quyết. Theo logic của bài học, hạn chế lớn nhất là:',
        correctIndex: 1,
        answer: 'Chưa phát huy sức mạnh thời đại',
      },
      {
        prompt:
          'Một quốc gia nhận viện trợ quốc tế và để đối tác quyết định toàn bộ phương hướng phát triển của mình. So với nguyên tắc trong bài, vấn đề quan trọng nhất là:',
        correctIndex: 2,
        answer: 'Không bảo đảm tính độc lập, tự chủ',
      },
      {
        prompt:
          'Một chính sách vừa huy động nguồn lực quốc tế, vừa đầu tư phát triển con người, công nghệ và năng lực quản lý trong nước. Nếu phải mô tả bằng chuỗi logic của bài học, chuỗi nào phù hợp nhất?',
        correctIndex: 2,
        answer:
          'Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước',
      },
      {
        prompt:
          'Một quốc gia đang đối mặt với một vấn đề xuyên biên giới. Quốc gia này có nguồn lực trong nước nhưng chưa đủ, đồng thời có thể nhận hỗ trợ từ nhiều nước. Tuy nhiên, các đối tác có lợi ích khác nhau. Chọn phương án nào phù hợp nhất?',
        correctIndex: 2,
        answer:
          'Xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ độc lập, tự chủ',
      },
      {
        prompt:
          'Giả sử một vấn đề có thể được giải quyết bằng nội lực trong nước, nhưng hợp tác quốc tế có thể giúp nâng cao hiệu quả và mở rộng nguồn lực. Theo tư tưởng trong bài, lựa chọn nào phù hợp hơn?',
        correctIndex: 2,
        answer: 'Chủ động hợp tác nhưng vẫn giữ vai trò chủ động của nội lực',
      },
      {
        prompt:
          'Một quốc gia có thể nhận nguồn lực quốc tế nhưng không muốn để nguồn lực đó thay thế năng lực bên trong. Đây là cách hiểu đúng nhất về:',
        correctIndex: 1,
        answer: 'Tự chủ trong hợp tác quốc tế',
      },
      {
        prompt:
          'Một quốc gia muốn hợp tác với nhiều nước nhưng chỉ lựa chọn những vấn đề phù hợp với lợi ích và mục tiêu của mình, đồng thời tôn trọng lợi ích chính đáng của đối tác. Điều này gần nhất với:',
        correctIndex: 0,
        answer: 'Hợp tác quốc tế trên cơ sở độc lập, tự chủ',
      },
    ]

    for (const req of requiredNewQuestions) {
      const found = allQuestions.find((q) => q.q === req.prompt)
      assert.ok(found, `Missing verbatim new question: ${req.prompt}`)
      assert.equal(found.c, req.correctIndex)
      assert.equal(found.a[found.c], req.answer)
    }

    // Verify pairs & flight minigames reuse the new curriculum cleanly
    assert.equal(v2.minigames.pairs.correctPairs.length, 4)
    for (const u of v2.minigames.flight!.unscramblePool) {
      assert.equal(new Set(u.tokens).size, u.tokens.length)
    }
  })
})
