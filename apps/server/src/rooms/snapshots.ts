import type { DatabaseAdapter, Queryable } from '../storage/db.ts'
import type { MinigameBundleJson } from '../storage/seed.ts'
import {
  assertRoleSnapshotSafety,
  type ActiveRoundPublicView,
  type EarlyFinishScope,
  type FinishReason,
  type HostParticipantEntry,
  type HostRoomSnapshot,
  type MinigameBriefingView,
  type Phase,
  type PlayerBambooRoundState,
  type PlayerCouncilRoundState,
  type PlayerFlightRoundState,
  type PlayerPairsRoundState,
  type PlayerQuestionRoundState,
  type PlayerRoomSnapshot,
  type PlayerRoundState,
  type ProjectorRoomSnapshot,
  type PublicRankEntry,
  type RevealedRoundView,
  type RoomProgress,
  type RoundReportSummary,
  type StageSummary,
  BAMBOO_CONSTANTS,
} from '../../../../packages/contracts/index.ts'
import type { PresenceTracker } from './presence.ts'
import {
  computeFlightPenaltyPercent,
  type FlightRoundSchedule,
} from '../scoring/minigames.ts'
import {
  buildPodiumGroups,
  computeCompetitionLeaderboard,
  computeSpecialHonors,
  findStageBiggestClimber,
} from '../scoring/ranking.ts'

export function toNum(val: unknown): number {
  if (typeof val === 'number') return val
  if (typeof val === 'bigint') return Number(val)
  if (typeof val === 'string' && val.length > 0) return Number(val)
  return 0
}

export function toNullableNum(val: unknown): number | null {
  if (val === null || val === undefined) return null
  return toNum(val)
}

export interface RoomRow {
  id: string
  host_id: string
  pin: string
  title: string
  game_version: string
  capacity: number
  question_duration_sec: number
  bamboo_ranked: boolean
  phase: Phase
  is_active: boolean
  lobby_locked: boolean
  room_version: number
  current_stage_index: number
  stage_mode: 'intro' | 'milestone' | 'minigame_intro' | null
  active_round_id: string | null
  last_revealed_round_id: string | null
  countdown_ends_at: string | number | null
  screen_token_hash: string
  screen_token_raw: string
  created_at: string | number
  started_at: string | number | null
  ended_at: string | number | null
  finish_reason: FinishReason | null
  last_committed_round_id: string | null
}

export interface RoundRow {
  id: string
  room_id: string
  round_no: number
  kind: 'question' | 'pairs' | 'flight' | 'council' | 'bamboo'
  stage_index: number
  question_id: string | null
  status: 'pending' | 'open' | 'committed' | 'discarded'
  duration_ms: number
  opens_at: string | number | null
  deadline: string | number | null
  committed_at: string | number | null
  schedule_json: unknown
  summary_json: unknown
}

export interface ParticipantRow {
  id: string
  room_id: string
  mssv: string
  display_name: string
  join_order: number
  session_token_hash: string
  recovery_code_hash: string | null
  recovery_expires_at: string | number | null
  is_competing: boolean
  kicked: boolean
  total_score: number
  quiz_score: number
  pairs_score: number
  flight_score: number
  council_score: number
  bamboo_tech_score: number
  bamboo_score: number
  combo: number
  max_combo: number
  max_climb: number
  current_rank: number | null
  prev_rank: number | null
  earned_badges_json: unknown
  joined_at: string | number
  last_seen_at: string | number
}

export interface CachedContentVersion {
  version: string
  stages: StageSummary[]
  questionsById: Map<
    string,
    {
      id: string
      stageIndex: number
      questionIndex: number
      globalIndex: number
      prompt: string
      options: [string, string, string, string]
      correctIndex: number
      explanation: string
    }
  >
  questionsByStage: Map<number, string[]>
  minigames: MinigameBundleJson
}

export async function loadVersionFromDb(
  db: DatabaseAdapter | Queryable,
  version: string,
): Promise<CachedContentVersion> {
  const verRes = await db.query<{ version: string; minigames_json: MinigameBundleJson | string }>(
    'SELECT version, minigames_json FROM game_versions WHERE version = $1',
    [version],
  )
  if (verRes.rows.length === 0) {
    throw new Error(`Game version "${version}" not found in DB. Did you run seed?`)
  }
  const rawMini = verRes.rows[0]!.minigames_json
  const minigames: MinigameBundleJson =
    typeof rawMini === 'string' ? (JSON.parse(rawMini) as MinigameBundleJson) : rawMini

  let stageSourceVersion = version
  let stRes = await db.query<{
    id: string
    stage_index: number
    name: string
    title: string
    emoji: string
    description: string
    token_symbol: string
    pos_x: number
    pos_y: number
  }>(
    'SELECT id, stage_index, name, title, emoji, description, token_symbol, pos_x, pos_y FROM stages WHERE game_version = $1 ORDER BY stage_index ASC',
    [stageSourceVersion],
  )
  if (stRes.rows.length === 0 && version !== 'hcm202-v1') {
    stageSourceVersion = 'hcm202-v1'
    stRes = await db.query<{
      id: string
      stage_index: number
      name: string
      title: string
      emoji: string
      description: string
      token_symbol: string
      pos_x: number
      pos_y: number
    }>(
      'SELECT id, stage_index, name, title, emoji, description, token_symbol, pos_x, pos_y FROM stages WHERE game_version = $1 ORDER BY stage_index ASC',
      [stageSourceVersion],
    )
  }

  const stages: StageSummary[] = stRes.rows.map((s) => ({
    index: Number(s.stage_index),
    name: s.name,
    title: s.title,
    emoji: s.emoji,
    desc: s.description,
    token: s.token_symbol,
    pos: [Number(s.pos_x), Number(s.pos_y)],
  }))

  const qRes = await db.query<{
    id: string
    stage_index: number
    question_index: number
    global_index: number
    prompt: string
    correct_index: number
    explanation: string
  }>(
    'SELECT id, stage_index, question_index, global_index, prompt, correct_index, explanation FROM questions WHERE game_version = $1 ORDER BY global_index ASC',
    [stageSourceVersion],
  )

  const optRes = await db.query<{
    question_id: string
    option_index: number
    option_text: string
  }>(
    `SELECT o.question_id, o.option_index, o.option_text
     FROM options o
     JOIN questions q ON q.id = o.question_id
     WHERE q.game_version = $1
     ORDER BY o.question_id, o.option_index ASC`,
    [stageSourceVersion],
  )

  const optionsByQ = new Map<string, string[]>()
  for (const o of optRes.rows) {
    const arr = optionsByQ.get(o.question_id) ?? []
    arr[Number(o.option_index)] = o.option_text
    optionsByQ.set(o.question_id, arr)
  }

  const questionsById = new Map<
    string,
    {
      id: string
      stageIndex: number
      questionIndex: number
      globalIndex: number
      prompt: string
      options: [string, string, string, string]
      correctIndex: number
      explanation: string
    }
  >()
  const questionsByStage = new Map<number, string[]>()

  for (const q of qRes.rows) {
    const opts = optionsByQ.get(q.id) ?? ['', '', '', '']
    const sIdx = Number(q.stage_index)
    questionsById.set(q.id, {
      id: q.id,
      stageIndex: sIdx,
      questionIndex: Number(q.question_index),
      globalIndex: Number(q.global_index),
      prompt: q.prompt,
      options: [opts[0] ?? '', opts[1] ?? '', opts[2] ?? '', opts[3] ?? ''],
      correctIndex: Number(q.correct_index),
      explanation: q.explanation,
    })
    const list = questionsByStage.get(sIdx) ?? []
    list.push(q.id)
    questionsByStage.set(sIdx, list)
  }

  return { version, stages, questionsById, questionsByStage, minigames }
}

export interface RoomSnapshotBundle {
  host: HostRoomSnapshot
  screen: ProjectorRoomSnapshot
  buildPlayer: (participantId: string) => PlayerRoomSnapshot | null
}

export async function buildRoomSnapshots(
  db: DatabaseAdapter | Queryable,
  room: RoomRow,
  content: CachedContentVersion,
  presence: PresenceTracker,
  publicOrigin: string,
  nowMs: number,
): Promise<RoomSnapshotBundle> {
  const [pRes, roundsRes] = await Promise.all([
    db.query<ParticipantRow>(
      'SELECT * FROM participants WHERE room_id = $1 ORDER BY join_order ASC',
      [room.id],
    ),
    db.query<RoundRow>('SELECT * FROM rounds WHERE room_id = $1 ORDER BY round_no ASC', [room.id]),
  ])

  const allParticipants = pRes.rows
  const nonKicked = allParticipants.filter((p) => !p.kicked)
  const kickedCount = allParticipants.length - nonKicked.length
  const competingRows = nonKicked.filter((p) => p.is_competing)
  const activeAudienceRows = room.phase === 'lobby' ? nonKicked : competingRows

  const onlineCount = presence.countOnlineInRoom(
    room.id,
    activeAudienceRows.map((p) => p.id),
    nowMs,
  )

  const committedRounds = roundsRes.rows.filter((r) => r.status === 'committed')
  const committedQuizCount = committedRounds.filter((r) => r.kind === 'question').length
  const committedMinigameCount = committedRounds.filter((r) => r.kind !== 'question').length
  const committedRoundCount = committedRounds.length

  const activeRoundRow = room.active_round_id
    ? (roundsRes.rows.find((r) => r.id === room.active_round_id) ?? null)
    : null
  const revealedRoundRow = room.last_revealed_round_id
    ? (roundsRes.rows.find((r) => r.id === room.last_revealed_round_id) ?? null)
    : null

  // Per-participant active/revealed round state
  const targetRound = activeRoundRow ?? revealedRoundRow
  const attemptsByParticipant = new Map<
    string,
    Array<{ option_index: number; is_correct: boolean; received_at: number }>
  >()
  const resultByParticipant = new Map<
    string,
    {
      outcome: string
      base_points: number
      bonus_points: number
      penalty_points: number
      awarded_points: number
      tech_points: number
    }
  >()
  const submissionByParticipant = new Map<
    string,
    { draft_version: number; submitted: boolean; payload: Record<string, unknown> }
  >()
  const bambooDropsByParticipant = new Map<
    string,
    Array<{ segmentNo: number; x: number; deviationPx: number; techPoints: number; droppedAt: number }>
  >()

  if (targetRound) {
    if (targetRound.kind === 'question') {
      const attRes = await db.query<{
        participant_id: string
        option_index: number
        is_correct: boolean
        received_at: string | number
      }>(
        'SELECT participant_id, option_index, is_correct, received_at FROM attempts WHERE round_id = $1 ORDER BY attempt_no ASC',
        [targetRound.id],
      )
      for (const a of attRes.rows) {
        const list = attemptsByParticipant.get(a.participant_id) ?? []
        list.push({
          option_index: Number(a.option_index),
          is_correct: Boolean(a.is_correct),
          received_at: toNum(a.received_at),
        })
        attemptsByParticipant.set(a.participant_id, list)
      }
    } else if (
      targetRound.kind === 'pairs' ||
      targetRound.kind === 'flight' ||
      targetRound.kind === 'council'
    ) {
      const subRes = await db.query<{
        participant_id: string
        draft_version: number
        submitted: boolean
        payload_json: Record<string, unknown> | string
      }>(
        'SELECT participant_id, draft_version, submitted, payload_json FROM minigame_submissions WHERE round_id = $1',
        [targetRound.id],
      )
      for (const s of subRes.rows) {
        const payload =
          typeof s.payload_json === 'string'
            ? (JSON.parse(s.payload_json) as Record<string, unknown>)
            : (s.payload_json ?? {})
        submissionByParticipant.set(s.participant_id, {
          draft_version: Number(s.draft_version),
          submitted: Boolean(s.submitted),
          payload,
        })
      }
    } else if (targetRound.kind === 'bamboo') {
      const dropRes = await db.query<{
        participant_id: string
        segment_no: number
        x_coord: number
        deviation_px: number
        tech_points: number
        dropped_at: string | number
      }>(
        'SELECT participant_id, segment_no, x_coord, deviation_px, tech_points, dropped_at FROM bamboo_drops WHERE round_id = $1 ORDER BY segment_no ASC',
        [targetRound.id],
      )
      for (const d of dropRes.rows) {
        const list = bambooDropsByParticipant.get(d.participant_id) ?? []
        list.push({
          segmentNo: Number(d.segment_no),
          x: Number(d.x_coord),
          deviationPx: Number(d.deviation_px),
          techPoints: Number(d.tech_points),
          droppedAt: toNum(d.dropped_at),
        })
        bambooDropsByParticipant.set(d.participant_id, list)
      }
    }

    if (targetRound.status === 'committed') {
      const rrRes = await db.query<{
        participant_id: string
        outcome: string
        base_points: number
        bonus_points: number
        penalty_points: number
        awarded_points: number
        tech_points: number
      }>(
        'SELECT participant_id, outcome, base_points, bonus_points, penalty_points, awarded_points, tech_points FROM round_results WHERE round_id = $1',
        [targetRound.id],
      )
      for (const r of rrRes.rows) {
        resultByParticipant.set(r.participant_id, {
          outcome: r.outcome,
          base_points: Number(r.base_points),
          bonus_points: Number(r.bonus_points),
          penalty_points: Number(r.penalty_points),
          awarded_points: Number(r.awarded_points),
          tech_points: Number(r.tech_points),
        })
      }
    }
  }

  let completedRound = 0
  let completedBambooTrees = 0
  let flightCluesUnlockedCount = 0

  const participantRoundStates = new Map<
    string,
    'idle' | 'retrying' | 'completed' | 'timeout'
  >()

  for (const p of competingRows) {
    if (!targetRound) {
      participantRoundStates.set(p.id, 'idle')
      continue
    }
    if (targetRound.kind === 'question') {
      const atts = attemptsByParticipant.get(p.id) ?? []
      if (atts.length > 0) {
        completedRound += 1
        participantRoundStates.set(p.id, 'completed')
      } else if (targetRound.status === 'committed') {
        participantRoundStates.set(p.id, 'timeout')
      } else {
        participantRoundStates.set(p.id, 'idle')
      }
    } else if (
      targetRound.kind === 'pairs' ||
      targetRound.kind === 'flight' ||
      targetRound.kind === 'council'
    ) {
      const sub = submissionByParticipant.get(p.id)
      if (targetRound.kind === 'flight' && Boolean(sub?.payload?.clue1Unlocked)) {
        flightCluesUnlockedCount += 1
      }
      if (sub?.submitted || targetRound.status === 'committed') {
        if (sub?.submitted) completedRound += 1
        participantRoundStates.set(p.id, sub?.submitted ? 'completed' : 'timeout')
      } else {
        participantRoundStates.set(p.id, 'idle')
      }
    } else if (targetRound.kind === 'bamboo') {
      const drops = bambooDropsByParticipant.get(p.id) ?? []
      if (drops.length >= BAMBOO_CONSTANTS.segments) {
        completedRound += 1
        completedBambooTrees += 1
        participantRoundStates.set(p.id, 'completed')
      } else if (targetRound.status === 'committed') {
        participantRoundStates.set(p.id, drops.length > 0 ? 'completed' : 'timeout')
      } else {
        participantRoundStates.set(p.id, 'idle')
      }
    }
  }

  // Build activeRound public view (NO answers leaked!)
  let activeRoundView: ActiveRoundPublicView | null = null
  if (activeRoundRow && (room.phase === 'question' || room.phase === 'minigame')) {
    const opensAt = toNum(activeRoundRow.opens_at)
    const deadline = toNum(activeRoundRow.deadline)
    if (activeRoundRow.kind === 'question' && activeRoundRow.question_id) {
      const q = content.questionsById.get(activeRoundRow.question_id)!
      activeRoundView = {
        kind: 'question',
        roundId: activeRoundRow.id,
        roundNo: Number(activeRoundRow.round_no),
        stageIndex: q.stageIndex,
        questionInStage: q.questionIndex,
        globalQuestionIndex: q.globalIndex,
        prompt: q.prompt,
        options: [...q.options] as [string, string, string, string],
        opensAt,
        deadline,
        durationMs: Number(activeRoundRow.duration_ms),
      }
    } else if (activeRoundRow.kind === 'pairs') {
      const m = content.minigames.pairs
      activeRoundView = {
        kind: 'pairs',
        roundId: activeRoundRow.id,
        roundNo: Number(activeRoundRow.round_no),
        minigame: 'pairs',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        instructions: m.instructions,
        opensAt,
        deadline,
        durationMs: Number(activeRoundRow.duration_ms),
        leftItems: m.leftItems.map((i) => ({ ...i })),
        rightItems: m.rightItems.map((i) => ({ ...i })),
      }
    } else if (activeRoundRow.kind === 'flight' && content.minigames.flight) {
      const m = content.minigames.flight
      const rawSched = activeRoundRow.schedule_json
      const sched = (
        typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? null)
      ) as FlightRoundSchedule | null
      if (sched) {
        activeRoundView = {
          kind: 'flight',
          roundId: activeRoundRow.id,
          roundNo: Number(activeRoundRow.round_no),
          minigame: 'flight',
          stageAfterIndex: m.stageAfterIndex,
          title: m.title,
          instructions: m.instructions,
          opensAt,
          deadline,
          durationMs: Number(activeRoundRow.duration_ms),
          passengers: sched.passengers.map((pass) => ({ ...pass })),
          unscrambleTokens: sched.unscrambleTokens.map((t) => ({ ...t })),
          quizPrompt: sched.quizPrompt,
          quizOptions: [...sched.quizOptions] as [string, string, string, string],
          cluesUnlockedCount: flightCluesUnlockedCount,
        }
      }
    } else if (activeRoundRow.kind === 'council') {
      const m = content.minigames.council
      activeRoundView = {
        kind: 'council',
        roundId: activeRoundRow.id,
        roundNo: Number(activeRoundRow.round_no),
        minigame: 'council',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        scenario: m.scenario,
        opensAt,
        deadline,
        durationMs: Number(activeRoundRow.duration_ms),
        actions: m.actions.map((a) => ({ ...a })),
        reasons: m.reasons.map((r) => ({ ...r })),
      }
    } else if (activeRoundRow.kind === 'bamboo') {
      const m = content.minigames.bamboo
      const rawSched = activeRoundRow.schedule_json
      const schedule = (
        typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? [])
      ) as BambooPublicViewSchedule
      activeRoundView = {
        kind: 'bamboo',
        roundId: activeRoundRow.id,
        roundNo: Number(activeRoundRow.round_no),
        minigame: 'bamboo',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        instructions: m.instructions,
        opensAt,
        deadline,
        durationMs: Number(activeRoundRow.duration_ms),
        schedule,
        completedTreesCount: completedBambooTrees,
      }
    }
  }

  // Build revealedRound view ONLY when phase === 'reveal'
  let revealedRoundView: RevealedRoundView | null = null
  if (revealedRoundRow && room.phase === 'reveal' && revealedRoundRow.status === 'committed') {
    const rawSum = revealedRoundRow.summary_json
    const summary = (
      typeof rawSum === 'string' ? JSON.parse(rawSum) : (rawSum ?? {})
    ) as Record<string, unknown>
    const opensAt = toNum(revealedRoundRow.opens_at)
    const deadline = toNum(revealedRoundRow.deadline)

    if (revealedRoundRow.kind === 'question' && revealedRoundRow.question_id) {
      const q = content.questionsById.get(revealedRoundRow.question_id)!
      revealedRoundView = {
        kind: 'question',
        roundId: revealedRoundRow.id,
        roundNo: Number(revealedRoundRow.round_no),
        stageIndex: q.stageIndex,
        questionInStage: q.questionIndex,
        globalQuestionIndex: q.globalIndex,
        prompt: q.prompt,
        options: [...q.options] as [string, string, string, string],
        opensAt,
        deadline,
        durationMs: Number(revealedRoundRow.duration_ms),
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        firstChoiceCounts: (summary.firstChoiceCounts as [number, number, number, number]) ?? [
          0, 0, 0, 0,
        ],
        unansweredCount: Number(summary.unansweredCount ?? 0),
        retryCorrectCount: Number(summary.retryCorrectCount ?? 0),
        correctCount: Number(summary.correctCount ?? 0),
        timeoutCount: Number(summary.timeoutCount ?? 0),
      }
    } else if (revealedRoundRow.kind === 'pairs') {
      const m = content.minigames.pairs
      revealedRoundView = {
        kind: 'pairs',
        roundId: revealedRoundRow.id,
        roundNo: Number(revealedRoundRow.round_no),
        minigame: 'pairs',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        instructions: m.instructions,
        opensAt,
        deadline,
        durationMs: Number(revealedRoundRow.duration_ms),
        leftItems: m.leftItems.map((i) => ({ ...i })),
        rightItems: m.rightItems.map((i) => ({ ...i })),
        correctPairs: m.correctPairs.map((c) => ({ ...c })),
        highlightNote: m.highlightNote,
        pairCorrectCounts: (summary.pairCorrectCounts as Record<string, number>) ?? {},
        perfectCount: Number(summary.perfectCount ?? 0),
      }
    } else if (revealedRoundRow.kind === 'flight' && content.minigames.flight) {
      const m = content.minigames.flight
      const rawSched = revealedRoundRow.schedule_json
      const sched = (
        typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? null)
      ) as FlightRoundSchedule | null
      if (sched) {
        revealedRoundView = {
          kind: 'flight',
          roundId: revealedRoundRow.id,
          roundNo: Number(revealedRoundRow.round_no),
          minigame: 'flight',
          stageAfterIndex: m.stageAfterIndex,
          title: m.title,
          instructions: m.instructions,
          opensAt,
          deadline,
          durationMs: Number(revealedRoundRow.duration_ms),
          passengers: sched.passengers.map((pass) => ({ ...pass })),
          unscrambleTokens: sched.unscrambleTokens.map((t) => ({ ...t })),
          quizPrompt: sched.quizPrompt,
          quizOptions: [...sched.quizOptions] as [string, string, string, string],
          cluesUnlockedCount: flightCluesUnlockedCount,
          spyIds: [...sched.spyIds] as [string, string],
          targetSentence: sched.targetSentence,
          correctQuizIndex: sched.correctQuizIndex,
          quizExplanation: sched.quizExplanation,
          revealedClues: [sched.clue1, sched.clue2],
          caughtCount: Number(summary.caughtCount ?? 0),
          turbulenceCount: Number(summary.turbulenceCount ?? 0),
          suspectVoteCounts: (summary.suspectVoteCounts as Record<string, number>) ?? {},
        }
      }
    } else if (revealedRoundRow.kind === 'council') {
      const m = content.minigames.council
      revealedRoundView = {
        kind: 'council',
        roundId: revealedRoundRow.id,
        roundNo: Number(revealedRoundRow.round_no),
        minigame: 'council',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        scenario: m.scenario,
        opensAt,
        deadline,
        durationMs: Number(revealedRoundRow.duration_ms),
        actions: m.actions.map((a) => ({ ...a })),
        reasons: m.reasons.map((r) => ({ ...r })),
        correctActionId: m.correctActionId,
        correctReasonId: m.correctReasonId,
        explanation: m.explanation,
        actionCounts: (summary.actionCounts as Record<string, number>) ?? {},
        reasonCounts: (summary.reasonCounts as Record<string, number>) ?? {},
        fullScoreCount: Number(summary.fullScoreCount ?? 0),
        actionOnlyCount: Number(summary.actionOnlyCount ?? 0),
      }
    } else if (revealedRoundRow.kind === 'bamboo') {
      const m = content.minigames.bamboo
      const rawSched = revealedRoundRow.schedule_json
      const schedule = (
        typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? [])
      ) as BambooPublicViewSchedule
      revealedRoundView = {
        kind: 'bamboo',
        roundId: revealedRoundRow.id,
        roundNo: Number(revealedRoundRow.round_no),
        minigame: 'bamboo',
        stageAfterIndex: m.stageAfterIndex,
        title: m.title,
        instructions: m.instructions,
        opensAt,
        deadline,
        durationMs: Number(revealedRoundRow.duration_ms),
        schedule,
        completedTreesCount: Number(summary.completedTreesCount ?? completedBambooTrees),
        averageTechPoints: Number(summary.averageTechPoints ?? 0),
        perfectDropsCount: Number(summary.perfectDropsCount ?? 0),
      }
    }
  }

  // Leaderboard across competing participants (only ranked once >= 1 round is committed!)
  const parseBadges = (raw: unknown): number[] => {
    if (Array.isArray(raw)) return raw.map(Number)
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed.map(Number) : []
      } catch {
        return []
      }
    }
    return []
  }

  const fullLeaderboard: PublicRankEntry[] =
    committedRoundCount > 0
      ? computeCompetitionLeaderboard(
          competingRows.map((p) => ({
            participantId: p.id,
            displayName: p.display_name,
            joinOrder: Number(p.join_order),
            totalScore: Number(p.total_score),
            quizScore: Number(p.quiz_score),
            pairsScore: Number(p.pairs_score),
            flightScore: Number(p.flight_score ?? 0),
            councilScore: Number(p.council_score),
            bambooScore: Number(p.bamboo_score),
            bambooTechScore: Number(p.bamboo_tech_score),
            prevRank: p.prev_rank !== null ? Number(p.prev_rank) : null,
            maxCombo: Number(p.max_combo),
            prevMaxClimb: Number(p.max_climb),
            earnedBadges: parseBadges(p.earned_badges_json),
          })),
        )
      : []

  const rankByParticipant = new Map<string, PublicRankEntry>()
  for (const r of fullLeaderboard) {
    rankByParticipant.set(r.participantId, r)
  }

  const top5 = fullLeaderboard.slice(0, 5)
  const stageClimber = findStageBiggestClimber(fullLeaderboard)
  const honors =
    room.phase === 'finished' && committedRoundCount > 0
      ? computeSpecialHonors(fullLeaderboard)
      : null
  const podium =
    room.phase === 'finished' && committedRoundCount > 0 ? buildPodiumGroups(fullLeaderboard) : []

  // PLAN §10: Keep final ranks hidden on projector during bamboo round & bamboo reveal until finished!
  const hideRanksOnProjector =
    (room.phase === 'minigame' && activeRoundView?.kind === 'bamboo') ||
    (room.phase === 'reveal' && revealedRoundView?.kind === 'bamboo')

  const progress: RoomProgress = {
    joined: nonKicked.length,
    competing: competingRows.length,
    online: onlineCount,
    kicked: kickedCount,
    completedRound,
    retryingRound: 0,
    completedBambooTrees,
  }

  const cleanOrigin = publicOrigin.replace(/\/+$/, '')
  const joinUrl = `${cleanOrigin}/join?pin=${room.pin}`
  const screenUrl = `${cleanOrigin}/screen/${room.id}?token=${encodeURIComponent(room.screen_token_raw)}`
  const eventId = `rv-${room.id}-${room.room_version}`

  const pendingMiniRow = roundsRes.rows.find(
    (r) =>
      r.kind !== 'question' &&
      Number(r.stage_index) === Number(room.current_stage_index) &&
      r.status === 'pending',
  )

  let upcomingMinigame: MinigameBriefingView | null = null
  if (
    room.phase === 'stage' &&
    (room.stage_mode === 'milestone' || room.stage_mode === 'minigame_intro') &&
    pendingMiniRow &&
    pendingMiniRow.kind !== 'question'
  ) {
    const kind = pendingMiniRow.kind
    const title =
      kind === 'pairs'
        ? content.minigames.pairs.title
        : kind === 'flight'
          ? (content.minigames.flight?.title ?? 'Chuyến bay Hòa bình · Truy tìm gián điệp')
          : kind === 'council'
            ? content.minigames.council.title
            : content.minigames.bamboo.title
    const durationSec = Math.max(1, Math.round(Number(pendingMiniRow.duration_ms) / 1000))
    upcomingMinigame = {
      minigame: kind,
      stageAfterIndex: Number(room.current_stage_index),
      title,
      durationSec,
      maxPoints: 100,
      ranked: kind === 'bamboo' ? Boolean(room.bamboo_ranked) : true,
    }
  }

  const baseFields = {
    roomId: room.id,
    pin: room.pin,
    title: room.title,
    contentVersion: room.game_version,
    joinUrl,
    roomVersion: Number(room.room_version),
    eventId,
    serverTime: nowMs,
    phase: room.phase,
    lobbyLocked: Boolean(room.lobby_locked),
    capacity: Number(room.capacity),
    questionDurationSec: Number(room.question_duration_sec),
    bambooRanked: room.bamboo_ranked,
    createdAt: toNum(room.created_at),
    startedAt: toNullableNum(room.started_at),
    endedAt: toNullableNum(room.ended_at),
    finishReason: room.finish_reason,
    countdownEndsAt: toNullableNum(room.countdown_ends_at),
    stages: content.stages,
    currentStageIndex: Number(room.current_stage_index),
    stageMode: room.stage_mode,
    upcomingMinigame,
    committedQuizCount,
    totalQuizCount: 15,
    committedRoundCount,
    progress,
    activeRound: activeRoundView,
    revealedRound: revealedRoundView,
  }

  // Host participants view (includes MSSV & online/disconnect details)
  const hostParticipants: HostParticipantEntry[] = allParticipants.map((p) => {
    const ranked = rankByParticipant.get(p.id)
    const online = !p.kicked && presence.isParticipantOnline(room.id, p.id, nowMs)
    const discSec =
      !p.kicked && !online
        ? presence.getDisconnectedSeconds(room.id, p.id, toNum(p.last_seen_at), nowMs)
        : null
    return {
      participantId: p.id,
      displayName: p.display_name,
      mssv: p.mssv,
      joinOrder: Number(p.join_order),
      totalScore: Number(p.total_score),
      quizScore: Number(p.quiz_score),
      pairsScore: Number(p.pairs_score),
      flightScore: Number(p.flight_score ?? 0),
      councilScore: Number(p.council_score),
      bambooScore: Number(p.bamboo_score),
      bambooTechScore: Number(p.bamboo_tech_score),
      rank: ranked?.rank ?? (p.current_rank !== null ? Number(p.current_rank) : 0),
      prevRank: ranked?.prevRank ?? null,
      rankDelta: ranked?.rankDelta ?? null,
      isFirstRank: ranked?.isFirstRank ?? true,
      pointsToNextRank: ranked?.pointsToNextRank ?? 0,
      isLeader: ranked?.isLeader ?? false,
      isTiedLeader: ranked?.isTiedLeader ?? false,
      maxCombo: Number(p.max_combo),
      maxClimb: Number(p.max_climb),
      earnedBadges: parseBadges(p.earned_badges_json),
      online,
      kicked: Boolean(p.kicked),
      isCompeting: Boolean(p.is_competing),
      lastSeenAt: toNum(p.last_seen_at),
      disconnectedSeconds: discSec,
      roundState: participantRoundStates.get(p.id) ?? 'idle',
    }
  })

  hostParticipants.sort((a, b) => {
    if (a.kicked !== b.kicked) return a.kicked ? 1 : -1
    if (committedRoundCount > 0 && a.isCompeting && b.isCompeting) {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore
    }
    return a.joinOrder - b.joinOrder
  })

  let discardingOpenRoundTitle: string | null = null
  if (activeRoundView) {
    if (activeRoundView.kind === 'question') {
      discardingOpenRoundTitle = `Chặng ${activeRoundView.stageIndex + 1} · Câu ${activeRoundView.questionInStage + 1}/3`
    } else {
      discardingOpenRoundTitle = activeRoundView.title
    }
  }

  const earlyFinishScope: EarlyFinishScope = {
    committedQuizCount,
    committedMinigameCount,
    committedRoundCount,
    discardingOpenRoundTitle,
    hasAnyCommittedRound: committedRoundCount > 0,
  }

  const roundReports: RoundReportSummary[] = committedRounds.map((r) => {
    const rawSum = r.summary_json
    const sum = (typeof rawSum === 'string' ? JSON.parse(rawSum) : (rawSum ?? {})) as Record<
      string,
      unknown
    >
    let title = `Vòng ${r.round_no}`
    if (r.kind === 'question' && r.question_id) {
      const q = content.questionsById.get(r.question_id)
      if (q) title = `Chặng ${q.stageIndex + 1} · Câu ${q.questionIndex + 1}/3`
    } else if (r.kind === 'pairs') {
      title = content.minigames.pairs.title
    } else if (r.kind === 'flight') {
      title = content.minigames.flight?.title ?? 'Chuyến bay Hòa bình · Truy tìm gián điệp'
    } else if (r.kind === 'council') {
      title = content.minigames.council.title
    } else if (r.kind === 'bamboo') {
      title = content.minigames.bamboo.title
    }
    return {
      roundId: r.id,
      roundNo: Number(r.round_no),
      kind: r.kind,
      title,
      committedAt: toNum(r.committed_at),
      completedCount: Number(sum.completedCount ?? 0),
      correctOrFullCount: Number(
        sum.correctCount ??
          sum.perfectCount ??
          sum.caughtCount ??
          sum.fullScoreCount ??
          sum.completedTreesCount ??
          0,
      ),
      retryCount: Number(sum.retryCorrectCount ?? 0),
      timeoutCount: Number(sum.timeoutCount ?? 0),
    }
  })

  const hostSnapshot: HostRoomSnapshot = {
    ...baseFields,
    role: 'host',
    summary: {
      phase: room.phase,
      createdAt: toNum(room.created_at),
      startedAt: toNullableNum(room.started_at),
      endedAt: toNullableNum(room.ended_at),
      joined: nonKicked.length,
      online: onlineCount,
      competing: competingRows.length,
      completedRound,
    },
    screenUrl,
    participants: hostParticipants,
    earlyFinishScope,
    top5,
    stageClimber,
    podium,
    honors,
    roundReports,
  }

  const screenSnapshot: ProjectorRoomSnapshot = {
    ...baseFields,
    role: 'screen',
    lobbyParticipants: nonKicked.map((p) => ({
      participantId: p.id,
      displayName: p.display_name,
      online: presence.isParticipantOnline(room.id, p.id, nowMs),
    })),
    top5: hideRanksOnProjector ? [] : top5,
    stageClimber: hideRanksOnProjector ? null : stageClimber,
    podium,
    honors,
  }

  assertRoleSnapshotSafety(hostSnapshot)
  assertRoleSnapshotSafety(screenSnapshot)

  const participantById = new Map(allParticipants.map((p) => [p.id, p]))

  const buildPlayer = (participantId: string): PlayerRoomSnapshot | null => {
    const pRow = participantById.get(participantId)
    if (!pRow) return null
    const ranked = rankByParticipant.get(pRow.id)

    let myRoundState: PlayerRoundState | null = null
    const displayCombo = Number(pRow.combo)

    if (targetRound) {
      if (targetRound.kind === 'question') {
        const atts = attemptsByParticipant.get(pRow.id) ?? []
        const committedRes = resultByParticipant.get(pRow.id)
        const isCommitted = targetRound.status === 'committed'
        const qState: PlayerQuestionRoundState = {
          kind: 'question',
          roundId: targetRound.id,
          submittedOptionIndex: atts[0]?.option_index ?? null,
          lockedWrongOptions: isCommitted ? atts.filter((a) => !a.is_correct).map((a) => a.option_index) : [],
          answeredCorrect: isCommitted && atts.some((a) => a.is_correct),
          retryUsed: isCommitted && atts.length > 1,
          timedOut: committedRes?.outcome === 'timeout' && atts.length === 0,
          awardedPoints: committedRes?.awarded_points ?? null,
          basePoints: committedRes?.base_points ?? null,
          bonusPoints: committedRes?.bonus_points ?? null,
          penaltyPoints: committedRes?.penalty_points ?? null,
        }
        myRoundState = qState
      } else if (targetRound.kind === 'pairs') {
        const sub = submissionByParticipant.get(pRow.id)
        const committedRes = resultByParticipant.get(pRow.id)
        const pairsMap = (sub?.payload?.pairs as Record<string, string>) ?? {}
        const pState: PlayerPairsRoundState = {
          kind: 'pairs',
          roundId: targetRound.id,
          draftVersion: sub?.draft_version ?? 0,
          pairs: pairsMap,
          submitted: sub?.submitted ?? false,
          correctCount: committedRes ? Math.round(committedRes.awarded_points / 25) : null,
          awardedPoints: committedRes?.awarded_points ?? null,
        }
        myRoundState = pState
      } else if (targetRound.kind === 'flight') {
        const sub = submissionByParticipant.get(pRow.id)
        const committedRes = resultByParticipant.get(pRow.id)
        const rawSched = targetRound.schedule_json
        const sched = (
          typeof rawSched === 'string' ? JSON.parse(rawSched) : (rawSched ?? null)
        ) as FlightRoundSchedule | null
        const clue1Unlocked = Boolean(sub?.payload?.clue1Unlocked)
        const clue2Unlocked = Boolean(sub?.payload?.clue2Unlocked)
        const unscrambleOrder = Array.isArray(sub?.payload?.unscrambleOrder)
          ? (sub.payload.unscrambleOrder as unknown[]).map(String)
          : []
        const lockedWrongQuizOptions = Array.isArray(sub?.payload?.lockedWrongQuizOptions)
          ? (sub.payload.lockedWrongQuizOptions as unknown[]).map(Number)
          : []
        const suspectIds = Array.isArray(sub?.payload?.suspectIds)
          ? (sub.payload.suspectIds as unknown[]).map(String)
          : []
        const step: 1 | 2 | 3 = clue1Unlocked ? (clue2Unlocked ? 3 : 2) : 1
        const caughtSpies = committedRes ? committedRes.outcome === 'flight_clear' : null
        const penaltyPercent =
          committedRes &&
          (committedRes.outcome === 'flight_wrong' || committedRes.outcome === 'flight_timeout')
            ? computeFlightPenaltyPercent(room.id, targetRound.id, pRow.id)
            : null
        const fState: PlayerFlightRoundState = {
          kind: 'flight',
          roundId: targetRound.id,
          step,
          unscrambleOrder,
          clue1Unlocked,
          unlockedClue1: clue1Unlocked && sched ? sched.clue1 : null,
          lockedWrongQuizOptions,
          clue2Unlocked,
          unlockedClue2: clue2Unlocked && sched ? sched.clue2 : null,
          suspectIds,
          submitted: sub?.submitted ?? false,
          caughtSpies,
          penaltyPercent,
          awardedPoints: committedRes?.awarded_points ?? null,
        }
        myRoundState = fState
      } else if (targetRound.kind === 'council') {
        const sub = submissionByParticipant.get(pRow.id)
        const committedRes = resultByParticipant.get(pRow.id)
        const cState: PlayerCouncilRoundState = {
          kind: 'council',
          roundId: targetRound.id,
          draftVersion: sub?.draft_version ?? 0,
          actionId: (sub?.payload?.actionId as string) ?? null,
          reasonId: (sub?.payload?.reasonId as string) ?? null,
          submitted: sub?.submitted ?? false,
          awardedPoints: committedRes?.awarded_points ?? null,
        }
        myRoundState = cState
      } else if (targetRound.kind === 'bamboo') {
        const drops = bambooDropsByParticipant.get(pRow.id) ?? []
        const committedRes = resultByParticipant.get(pRow.id)
        const lastDrop = drops[drops.length - 1]
        const totalTech = drops.reduce((acc, d) => acc + d.techPoints, 0)
        const bState: PlayerBambooRoundState = {
          kind: 'bamboo',
          roundId: targetRound.id,
          drops,
          nextAllowedDropAt: lastDrop ? lastDrop.droppedAt + BAMBOO_CONSTANTS.fallCooldownMs : 0,
          completed: drops.length >= BAMBOO_CONSTANTS.segments,
          totalTechPoints: totalTech,
          convertedPoints: committedRes?.awarded_points ?? null,
        }
        myRoundState = bState
      }
    }

    const playerSnap: PlayerRoomSnapshot = {
      ...baseFields,
      role: 'player',
      self: {
        participantId: pRow.id,
        displayName: pRow.display_name,
        mssv: pRow.mssv,
        joinOrder: Number(pRow.join_order),
        isCompeting: Boolean(pRow.is_competing),
        kicked: Boolean(pRow.kicked),
        totalScore: Number(pRow.total_score),
        quizScore: Number(pRow.quiz_score),
        pairsScore: Number(pRow.pairs_score),
        flightScore: Number(pRow.flight_score ?? 0),
        councilScore: Number(pRow.council_score),
        bambooScore: Number(pRow.bamboo_score),
        bambooTechScore: Number(pRow.bamboo_tech_score),
        combo: displayCombo,
        maxCombo: Number(pRow.max_combo),
        earnedBadges: parseBadges(pRow.earned_badges_json),
        rank: committedRoundCount > 0 ? (ranked?.rank ?? null) : null,
        prevRank: committedRoundCount > 0 ? (ranked?.prevRank ?? null) : null,
        rankDelta: committedRoundCount > 0 ? (ranked?.rankDelta ?? null) : null,
        isFirstRank: ranked?.isFirstRank ?? true,
        pointsToNextRank: ranked?.pointsToNextRank ?? 0,
        isLeader: ranked?.isLeader ?? false,
        isTiedLeader: ranked?.isTiedLeader ?? false,
        straightestBambooWinner: honors?.straightestBamboo?.participantId === pRow.id,
      },
      myRoundState,
      top5: hideRanksOnProjector ? [] : top5,
      stageClimber: hideRanksOnProjector ? null : stageClimber,
      podium,
      honors,
    }

    assertRoleSnapshotSafety(playerSnap)
    return playerSnap
  }

  return {
    host: hostSnapshot,
    screen: screenSnapshot,
    buildPlayer,
  }
}

type BambooPublicViewSchedule = Array<{
  segmentNo: number
  speedPxPerSec: number
  initialDir: 1 | -1
  phaseOffsetMs: number
}>
