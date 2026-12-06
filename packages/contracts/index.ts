export type UtcMs = number

export const PHASES = [
  'lobby',
  'countdown',
  'stage',
  'question',
  'minigame',
  'reveal',
  'finished',
] as const
export type Phase = (typeof PHASES)[number]

export const MINIGAMES = ['pairs', 'flight', 'council', 'bamboo'] as const
export type Minigame = (typeof MINIGAMES)[number]

export const ROLES = ['host', 'player', 'screen'] as const
export type Role = (typeof ROLES)[number]

export const FINISH_REASONS = ['completed', 'host_early'] as const
export type FinishReason = (typeof FINISH_REASONS)[number]

export const ERROR_CODES = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'RATE_LIMITED',
  'INVALID_PAYLOAD',
  'INVALID_PIN',
  'INVALID_NAME',
  'INVALID_MSSV',
  'ROOM_LOCKED',
  'ROOM_FULL',
  'ROOM_ALREADY_STARTED',
  'ROOM_FINISHED',
  'DUPLICATE_MSSV',
  'INVALID_RECOVERY_CODE',
  'KICKED',
  'STALE_VERSION',
  'WRONG_PHASE',
  'ROUND_NOT_OPEN',
  'ROUND_EXPIRED',
  'OPTION_LOCKED',
  'ALREADY_ANSWERED',
  'STALE_DRAFT',
  'INVALID_SEGMENT_ORDER',
  'DROP_COOLDOWN',
  'PUZZLE_LOCKED',
  'INTERNAL_ERROR',
] as const
export type ErrorCode = (typeof ERROR_CODES)[number]

export interface ApiErrorPayload {
  ok: false
  code: ErrorCode
  message: string
  serverTime: UtcMs
}

export interface Command {
  roomId: string
  commandId: string
  expectedVersion: number
}

export interface HostCommand extends Command {
  action: 'start' | 'next' | 'lock_lobby' | 'unlock_lobby' | 'kick' | 'close_question' | 'close_round' | 'finish'
  targetParticipantId?: string
}

export interface PlayerAnswerCommand {
  roomId: string
  roundId: string
  optionIndex: number
  commandId: string
}

export interface PlayerMinigameDraftCommand {
  roomId: string
  roundId: string
  commandId: string
  draftVersion: number
  submit: boolean
  pairs?: Record<string, string>
  actionId?: string | null
  reasonId?: string | null
}

export interface PlayerBambooDropCommand {
  roomId: string
  roundId: string
  segmentNo: number
  commandId: string
}

export interface PlayerFlightActionCommand {
  roomId: string
  roundId: string
  commandId: string
  action: 'solve_unscramble' | 'solve_quiz' | 'save_suspects'
  wordIds?: string[]
  optionIndex?: number
  suspectIds?: string[]
  submit?: boolean
}

export const LOBBY_EMOTES = ['wave', 'dove', 'olive', 'lantern'] as const
export type LobbyEmote = (typeof LOBBY_EMOTES)[number]

export interface PlayerLobbyEmoteCommand {
  roomId: string
  emote: LobbyEmote
}

export interface LobbyEmoteBroadcast {
  id: string
  roomId: string
  participantId: string
  displayName: string
  emote: LobbyEmote
  sentAt: UtcMs
}

export interface CommandAck<T = unknown> {
  ok: boolean
  commandId: string
  code?: ErrorCode
  message?: string
  roomVersion: number
  serverTime: UtcMs
  data?: T
}

export interface StageSummary {
  index: number
  name: string
  title: string
  emoji: string
  desc: string
  token: string
  pos: [number, number]
}

export interface HostSummary {
  phase: Phase
  createdAt: UtcMs
  startedAt: UtcMs | null
  endedAt: UtcMs | null
  joined: number
  online: number
  competing: number
  completedRound: number
}

export interface RoomProgress {
  joined: number
  competing: number
  online: number
  kicked: number
  completedRound: number
  retryingRound: number
  completedBambooTrees: number
}

export interface PublicQuestionView {
  kind: 'question'
  roundId: string
  roundNo: number
  stageIndex: number
  questionInStage: number
  globalQuestionIndex: number
  prompt: string
  options: [string, string, string, string]
  opensAt: UtcMs
  deadline: UtcMs
  durationMs: number
}

export interface RevealedQuestionView extends PublicQuestionView {
  correctIndex: number
  explanation: string
  firstChoiceCounts: [number, number, number, number]
  unansweredCount: number
  retryCorrectCount: number
  correctCount: number
  timeoutCount: number
}

export interface PairsPublicView {
  kind: 'pairs'
  roundId: string
  roundNo: number
  minigame: 'pairs'
  stageAfterIndex: number
  title: string
  instructions: string
  opensAt: UtcMs
  deadline: UtcMs
  durationMs: number
  leftItems: Array<{ id: string; text: string }>
  rightItems: Array<{ id: string; text: string }>
}

export interface PairsRevealedView extends PairsPublicView {
  correctPairs: Array<{ leftId: string; rightId: string; explanation: string }>
  highlightNote: string
  pairCorrectCounts: Record<string, number>
  perfectCount: number
}

export interface FlightPassengerPublic {
  passengerId: string
  displayName: string
  seatCode: string
  cabinZone: string
  luggage: string
  route: string
  isNpc: boolean
  online: boolean
}

export interface FlightPublicView {
  kind: 'flight'
  roundId: string
  roundNo: number
  minigame: 'flight'
  stageAfterIndex: number
  title: string
  instructions: string
  opensAt: UtcMs
  deadline: UtcMs
  durationMs: number
  passengers: FlightPassengerPublic[]
  unscrambleTokens: Array<{ id: string; text: string }>
  quizPrompt: string
  quizOptions: [string, string, string, string]
  cluesUnlockedCount: number
}

export interface FlightRevealedView extends FlightPublicView {
  spyIds: [string, string]
  targetSentence: string
  correctQuizIndex: number
  quizExplanation: string
  revealedClues: [string, string]
  caughtCount: number
  turbulenceCount: number
  suspectVoteCounts: Record<string, number>
}

export interface CouncilPublicView {
  kind: 'council'
  roundId: string
  roundNo: number
  minigame: 'council'
  stageAfterIndex: number
  title: string
  scenario: string
  opensAt: UtcMs
  deadline: UtcMs
  durationMs: number
  actions: Array<{ id: string; text: string }>
  reasons: Array<{ id: string; text: string }>
}

export interface CouncilRevealedView extends CouncilPublicView {
  correctActionId: string
  correctReasonId: string
  explanation: string
  actionCounts: Record<string, number>
  reasonCounts: Record<string, number>
  fullScoreCount: number
  actionOnlyCount: number
}

export interface BambooSegmentSchedule {
  segmentNo: number
  speedPxPerSec: number
  initialDir: 1 | -1
  phaseOffsetMs: number
}

export interface BambooPublicView {
  kind: 'bamboo'
  roundId: string
  roundNo: number
  minigame: 'bamboo'
  stageAfterIndex: number
  title: string
  instructions: string
  opensAt: UtcMs
  deadline: UtcMs
  durationMs: number
  schedule: BambooSegmentSchedule[]
  completedTreesCount: number
}

export interface BambooRevealedView extends BambooPublicView {
  averageTechPoints: number
  perfectDropsCount: number
}

export type ActiveRoundPublicView =
  | PublicQuestionView
  | PairsPublicView
  | FlightPublicView
  | CouncilPublicView
  | BambooPublicView

export type RevealedRoundView =
  | RevealedQuestionView
  | PairsRevealedView
  | FlightRevealedView
  | CouncilRevealedView
  | BambooRevealedView

export interface PublicRankEntry {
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
  rank: number
  prevRank: number | null
  rankDelta: number | null
  isFirstRank: boolean
  pointsToNextRank: number
  isLeader: boolean
  isTiedLeader: boolean
  maxCombo: number
  maxClimb: number
  earnedBadges: number[]
}

export interface HostParticipantEntry extends PublicRankEntry {
  mssv: string
  online: boolean
  kicked: boolean
  isCompeting: boolean
  lastSeenAt: UtcMs
  disconnectedSeconds: number | null
  roundState: 'idle' | 'retrying' | 'completed' | 'timeout'
}

export interface PodiumGroup {
  rank: 1 | 2 | 3
  entries: PublicRankEntry[]
}

export interface SpecialHonors {
  longestCombo: { participantId: string; displayName: string; value: number } | null
  biggestClimber: { participantId: string; displayName: string; value: number } | null
  straightestBamboo: { participantId: string; displayName: string; techScore: number } | null
}

export interface PlayerQuestionRoundState {
  kind: 'question'
  roundId: string
  submittedOptionIndex: number | null
  lockedWrongOptions: number[]
  answeredCorrect: boolean
  retryUsed: boolean
  timedOut: boolean
  awardedPoints: number | null
  basePoints: number | null
  bonusPoints: number | null
  penaltyPoints: number | null
}

export interface PlayerPairsRoundState {
  kind: 'pairs'
  roundId: string
  draftVersion: number
  pairs: Record<string, string>
  submitted: boolean
  correctCount: number | null
  awardedPoints: number | null
}

export interface PlayerFlightRoundState {
  kind: 'flight'
  roundId: string
  step: 1 | 2 | 3
  unscrambleOrder: string[]
  clue1Unlocked: boolean
  unlockedClue1: string | null
  lockedWrongQuizOptions: number[]
  clue2Unlocked: boolean
  unlockedClue2: string | null
  suspectIds: string[]
  submitted: boolean
  caughtSpies: boolean | null
  penaltyPercent: number | null
  awardedPoints: number | null
}

export interface PlayerCouncilRoundState {
  kind: 'council'
  roundId: string
  draftVersion: number
  actionId: string | null
  reasonId: string | null
  submitted: boolean
  awardedPoints: number | null
}

export interface BambooDropRecord {
  segmentNo: number
  x: number
  deviationPx: number
  techPoints: number
  droppedAt: UtcMs
}

export interface PlayerBambooRoundState {
  kind: 'bamboo'
  roundId: string
  drops: BambooDropRecord[]
  nextAllowedDropAt: UtcMs
  completed: boolean
  totalTechPoints: number
  convertedPoints: number | null
}

export type PlayerRoundState =
  | PlayerQuestionRoundState
  | PlayerPairsRoundState
  | PlayerFlightRoundState
  | PlayerCouncilRoundState
  | PlayerBambooRoundState

export interface PlayerSelfView {
  participantId: string
  displayName: string
  mssv: string
  joinOrder: number
  isCompeting: boolean
  kicked: boolean
  totalScore: number
  quizScore: number
  pairsScore: number
  flightScore: number
  councilScore: number
  bambooScore: number
  bambooTechScore: number
  combo: number
  maxCombo: number
  earnedBadges: number[]
  rank: number | null
  prevRank: number | null
  rankDelta: number | null
  isFirstRank: boolean
  pointsToNextRank: number
  isLeader: boolean
  isTiedLeader: boolean
  straightestBambooWinner: boolean
}

export interface EarlyFinishScope {
  committedQuizCount: number
  committedMinigameCount: number
  committedRoundCount: number
  discardingOpenRoundTitle: string | null
  hasAnyCommittedRound: boolean
}

export interface RoundReportSummary {
  roundId: string
  roundNo: number
  kind: 'question' | 'pairs' | 'flight' | 'council' | 'bamboo'
  title: string
  committedAt: UtcMs
  completedCount: number
  correctOrFullCount: number
  retryCount: number
  timeoutCount: number
}

export interface MinigameBriefingView {
  minigame: Minigame
  stageAfterIndex: number
  title: string
  durationSec: number
  maxPoints: number
  ranked: boolean
}

export interface BaseRoomSnapshot {
  role: Role
  roomId: string
  pin: string
  title: string
  contentVersion: string
  joinUrl: string
  roomVersion: number
  eventId: string
  serverTime: UtcMs
  phase: Phase
  lobbyLocked: boolean
  capacity: number
  questionDurationSec: number
  bambooRanked: boolean
  createdAt: UtcMs
  startedAt: UtcMs | null
  endedAt: UtcMs | null
  finishReason: FinishReason | null
  countdownEndsAt: UtcMs | null
  stages: StageSummary[]
  currentStageIndex: number
  stageMode: 'intro' | 'milestone' | 'minigame_intro' | null
  upcomingMinigame: MinigameBriefingView | null
  committedQuizCount: number
  totalQuizCount: number
  committedRoundCount: number
  progress: RoomProgress
  activeRound: ActiveRoundPublicView | null
  revealedRound: RevealedRoundView | null
}

export interface ProjectorLobbyTag {
  participantId: string
  displayName: string
  online: boolean
}

export interface ProjectorRoomSnapshot extends BaseRoomSnapshot {
  role: 'screen'
  lobbyParticipants: ProjectorLobbyTag[]
  top5: PublicRankEntry[]
  stageClimber: { displayName: string; climbed: number } | null
  podium: PodiumGroup[]
  honors: SpecialHonors | null
}

export interface PlayerRoomSnapshot extends BaseRoomSnapshot {
  role: 'player'
  self: PlayerSelfView
  myRoundState: PlayerRoundState | null
  top5: PublicRankEntry[]
  stageClimber: { displayName: string; climbed: number } | null
  podium: PodiumGroup[]
  honors: SpecialHonors | null
}

export interface HostRoomSnapshot extends BaseRoomSnapshot {
  role: 'host'
  summary: HostSummary
  screenUrl: string
  participants: HostParticipantEntry[]
  earlyFinishScope: EarlyFinishScope
  top5: PublicRankEntry[]
  stageClimber: { displayName: string; climbed: number } | null
  podium: PodiumGroup[]
  honors: SpecialHonors | null
  roundReports: RoundReportSummary[]
}

export type AnyRoomSnapshot =
  | HostRoomSnapshot
  | ProjectorRoomSnapshot
  | PlayerRoomSnapshot

export interface RoomBroadcastEnvelope<TPayload = unknown> {
  event:
    | 'lobby.updated'
    | 'phase.changed'
    | 'progress.updated'
    | 'results.revealed'
    | 'ranks.updated'
    | 'game.finished'
  roomId: string
  roomVersion: number
  eventId: string
  serverTime: UtcMs
  payload: TPayload
}

const SECRET_KEYS_ALWAYS_FORBIDDEN = new Set([
  'passwordHash',
  'sessionHash',
  'tokenHash',
  'screenTokenHash',
  'recoveryCodeHash',
  'rawToken',
])

const ANSWER_KEYS_FORBIDDEN_WHILE_OPEN = new Set([
  'correctIndex',
  'correctPairs',
  'correctActionId',
  'correctReasonId',
  'spyIds',
  'targetSentence',
  'correctQuizIndex',
  'revealedClues',
])

export const BAMBOO_CONSTANTS = {
  segments: 6,
  segWidth: 70,
  segHeight: 44,
  canvasWidth: 360,
  canvasHeight: 480,
  cx: 180,
  lo: 45,
  hi: 315,
  span: 270,
  ground: 440,
  top: 50,
  tol: 4,
  maxDev: 55,
  fallCooldownMs: 320,
} as const

/**
 * Frame-rate independent horizontal coordinate x in [45, 315] at elapsed ms since round open.
 * Starts at center (180 = 45 + 135) at elapsed + phaseOffsetMs = 0 and reflects smoothly off [45, 315].
 */
export function computeBambooX(seg: BambooSegmentSchedule, elapsedRoundMs: number): number {
  const { lo, span } = BAMBOO_CONSTANTS
  const period = span * 2 // 540
  const effectiveSec = Math.max(0, elapsedRoundMs + seg.phaseOffsetMs) / 1000
  const dist = effectiveSec * seg.speedPxPerSec
  const u = (((135 + seg.initialDir * dist) % period) + period) % period
  return u <= span ? lo + u : lo + (period - u)
}

export class ContractSecurityViolationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ContractSecurityViolationError'
  }
}

/**
 * Verifies that a role-scoped snapshot or broadcast payload never leaks:
 * 1) Authentication hashes or raw secret tokens in any role.
 * 2) Unrevealed answer keys while a round is still open (`question` or `minigame`).
 * 3) Any `mssv` field on `screen` (projector) or peer entries on `player`.
 */
export function assertRoleSnapshotSafety(snapshot: AnyRoomSnapshot): void {
  const isRoundOpen = snapshot.phase === 'question' || snapshot.phase === 'minigame'

  const walk = (node: unknown, path: string): void => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${path}[${idx}]`))
      return
    }
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = path ? `${path}.${key}` : key
      if (SECRET_KEYS_ALWAYS_FORBIDDEN.has(key)) {
        throw new ContractSecurityViolationError(`Forbidden secret key "${key}" at ${nextPath}`)
      }
      if (isRoundOpen && ANSWER_KEYS_FORBIDDEN_WHILE_OPEN.has(key)) {
        throw new ContractSecurityViolationError(
          `Forbidden answer key "${key}" leaked while round is open at ${nextPath}`,
        )
      }
      if (key === 'mssv') {
        if (snapshot.role === 'screen') {
          throw new ContractSecurityViolationError(`MSSV leaked to projector screen at ${nextPath}`)
        }
        if (snapshot.role === 'player' && nextPath !== 'self.mssv') {
          throw new ContractSecurityViolationError(
            `Peer MSSV leaked to player snapshot at ${nextPath}`,
          )
        }
      }
      walk(val, nextPath)
    }
  }

  walk(snapshot, '')
}
