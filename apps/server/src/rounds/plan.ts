import type { Minigame } from '../../../../packages/contracts/index.ts'

export type PlannedRoundSpec =
  | {
      roundNo: number
      kind: 'question'
      stageIndex: number
      questionInStage: number
      globalQuestionIndex: number
    }
  | {
      roundNo: number
      kind: Minigame
      stageIndex: number
      minigame: Minigame
    }

/**
 * Canonical round sequence across 5 stages:
 * Stage 1 (Q1-Q3) -> Pairs
 * Stage 2 (Q4-Q6) -> Flight (hcm202-v2)
 * Stage 3 (Q7-Q9) -> Council
 * Stage 4 (Q10-Q12)
 * Stage 5 (Q13-Q15) -> Bamboo
 */
export function buildCanonicalRoundPlan(options: { includeFlight?: boolean } = {}): PlannedRoundSpec[] {
  const includeFlight = options.includeFlight ?? false
  const plan: PlannedRoundSpec[] = []
  let roundNo = 1
  let globalQ = 0

  for (let stageIndex = 0; stageIndex < 5; stageIndex++) {
    for (let qIdx = 0; qIdx < 3; qIdx++) {
      plan.push({
        roundNo: roundNo++,
        kind: 'question',
        stageIndex,
        questionInStage: qIdx,
        globalQuestionIndex: globalQ++,
      })
    }
    if (stageIndex === 0) {
      plan.push({ roundNo: roundNo++, kind: 'pairs', stageIndex, minigame: 'pairs' })
    } else if (stageIndex === 1 && includeFlight) {
      plan.push({ roundNo: roundNo++, kind: 'flight', stageIndex, minigame: 'flight' })
    } else if (stageIndex === 2) {
      plan.push({ roundNo: roundNo++, kind: 'council', stageIndex, minigame: 'council' })
    } else if (stageIndex === 4) {
      plan.push({ roundNo: roundNo++, kind: 'bamboo', stageIndex, minigame: 'bamboo' })
    }
  }

  return plan
}
