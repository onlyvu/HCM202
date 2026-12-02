export type Phase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'stage' | 'minigame' | 'finished'
export type Minigame = 'pairs' | 'council' | 'bamboo'
export interface Command {
  roomId: string
  commandId: string
  expectedVersion: number
}
export interface HostSummary {
  phase: Phase
  createdAt: number
  startedAt: number | null
  endedAt: number | null
  joined: number
  online: number
  competing: number
  completedRound: number
}
