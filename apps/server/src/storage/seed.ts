import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseAdapter } from './db.ts'
import { hashPassword } from '../identity/tokens.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const STAGES_PATH = resolve(__dirname, '../../content/hcm202-v1.json')
const MINIGAMES_V1_PATH = resolve(__dirname, '../../content/hcm202-minigames-v1.json')
const MINIGAMES_V2_PATH = resolve(__dirname, '../../content/hcm202-minigames-v2.json')

export interface FlightMinigameConfigJson {
  minigame: 'flight'
  stageAfterIndex: number
  durationSec: number
  title: string
  instructions: string
  cabinZones: string[]
  luggageItems: string[]
  routes: string[]
  npcPassengers: string[]
  unscramblePool: Array<{
    id: string
    tokens: string[]
  }>
  quizPool: Array<{
    id: string
    prompt: string
    options: [string, string, string, string]
    correctIndex: number
    explanation: string
  }>
}

export interface RawStageJson {
  name: string
  title: string
  emoji: string
  desc: string
  token: string
  pos: [number, number]
  questions: Array<{
    q: string
    a: [string, string, string, string]
    c: number
    e: string
  }>
}

export interface MinigameBundleJson {
  version: string
  pairs: {
    minigame: 'pairs'
    stageAfterIndex: number
    durationSec: number
    title: string
    instructions: string
    leftItems: Array<{ id: string; text: string }>
    rightItems: Array<{ id: string; text: string }>
    correctPairs: Array<{ leftId: string; rightId: string; explanation: string }>
    highlightNote: string
  }
  flight?: FlightMinigameConfigJson
  council: {
    minigame: 'council'
    stageAfterIndex: number
    durationSec: number
    title: string
    scenario: string
    actions: Array<{ id: string; text: string }>
    reasons: Array<{ id: string; text: string }>
    correctActionId: string
    correctReasonId: string
    explanation: string
  }
  bamboo: {
    minigame: 'bamboo'
    stageAfterIndex: number
    durationSec: number
    title: string
    instructions: string
  }
}

export function loadBundledContent(version: 'hcm202-v1' | 'hcm202-v2' = 'hcm202-v1'): {
  stages: RawStageJson[]
  minigames: MinigameBundleJson
  contentHash: string
} {
  const stagesRaw = readFileSync(STAGES_PATH, 'utf8')
  const minigamesRaw = readFileSync(
    version === 'hcm202-v2' ? MINIGAMES_V2_PATH : MINIGAMES_V1_PATH,
    'utf8',
  )
  const contentHash = createHash('sha256')
    .update(stagesRaw)
    .update('\n---\n')
    .update(minigamesRaw)
    .digest('hex')
  return {
    stages: JSON.parse(stagesRaw) as RawStageJson[],
    minigames: JSON.parse(minigamesRaw) as MinigameBundleJson,
    contentHash,
  }
}

export interface SeedOptions {
  defaultHostUsername?: string
  defaultHostPassword?: string
  defaultHostDisplayName?: string
  nowMs?: number
}

/**
 * Idempotently seeds `hcm202-v1` and `hcm202-v2` content (locking versions on publish)
 * and default instructor account.
 * If a locked version already exists in DB, verifies content_hash integrity and refuses tampering.
 */
export async function seedDatabase(
  db: DatabaseAdapter,
  options: SeedOptions = {},
): Promise<{ seededVersion: boolean; seededHost: boolean }> {
  const nowMs = options.nowMs ?? Date.now()
  const v1 = loadBundledContent('hcm202-v1')
  const v2 = loadBundledContent('hcm202-v2')
  const versionId = 'hcm202-v1'
  const versionV2Id = 'hcm202-v2'

  let seededVersion = false
  let seededHost = false

  await db.transaction(async (tx) => {
    const existingVer = await tx.query<{
      version: string
      is_locked: boolean
      content_hash: string
    }>('SELECT version, is_locked, content_hash FROM game_versions WHERE version = $1', [versionId])

    if (existingVer.rows.length > 0) {
      const row = existingVer.rows[0]!
      if (row.is_locked && row.content_hash !== v1.contentHash) {
        throw new Error(
          `Locked game_version "${versionId}" cannot be mutated (hash mismatch). Create a new version ID instead.`,
        )
      }
    } else {
      await tx.query(
        `INSERT INTO game_versions (version, title, is_locked, content_hash, minigames_json, published_at)
         VALUES ($1, $2, TRUE, $3, $4::jsonb, $5)`,
        [
          versionId,
          'Hành trình kết nối năm châu · Tư tưởng Hồ Chí Minh',
          v1.contentHash,
          JSON.stringify(v1.minigames),
          nowMs,
        ],
      )

      let globalQ = 0
      for (let sIdx = 0; sIdx < v1.stages.length; sIdx++) {
        const st = v1.stages[sIdx]!
        const stageId = `${versionId}:s${sIdx}`
        await tx.query(
          `INSERT INTO stages (id, game_version, stage_index, name, title, emoji, description, token_symbol, pos_x, pos_y)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            stageId,
            versionId,
            sIdx,
            st.name,
            st.title,
            st.emoji,
            st.desc,
            st.token,
            st.pos[0],
            st.pos[1],
          ],
        )

        for (let qIdx = 0; qIdx < st.questions.length; qIdx++) {
          const q = st.questions[qIdx]!
          const qId = `${stageId}:q${qIdx}`
          await tx.query(
            `INSERT INTO questions (id, stage_id, game_version, stage_index, question_index, global_index, prompt, correct_index, explanation)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [qId, stageId, versionId, sIdx, qIdx, globalQ++, q.q, q.c, q.e],
          )

          for (let oIdx = 0; oIdx < q.a.length; oIdx++) {
            const optId = `${qId}:o${oIdx}`
            await tx.query(
              `INSERT INTO options (id, question_id, option_index, option_text)
               VALUES ($1, $2, $3, $4)`,
              [optId, qId, oIdx, q.a[oIdx]!],
            )
          }
        }
      }
      seededVersion = true
    }

    // Seed hcm202-v2 (shares the 5 stages & 15 questions from hcm202-v1, adds flight minigame)
    const existingV2 = await tx.query<{
      version: string
      is_locked: boolean
      content_hash: string
    }>('SELECT version, is_locked, content_hash FROM game_versions WHERE version = $1', [versionV2Id])

    if (existingV2.rows.length > 0) {
      const row = existingV2.rows[0]!
      if (row.is_locked && row.content_hash !== v2.contentHash) {
        throw new Error(
          `Locked game_version "${versionV2Id}" cannot be mutated (hash mismatch). Create a new version ID instead.`,
        )
      }
    } else {
      await tx.query(
        `INSERT INTO game_versions (version, title, is_locked, content_hash, minigames_json, published_at)
         VALUES ($1, $2, TRUE, $3, $4::jsonb, $5)`,
        [
          versionV2Id,
          'Hành trình kết nối năm châu · Tư tưởng Hồ Chí Minh (Chuyến bay Hòa bình)',
          v2.contentHash,
          JSON.stringify(v2.minigames),
          nowMs,
        ],
      )
      seededVersion = true
    }

    const hostUser = (options.defaultHostUsername ?? process.env.HOST_USERNAME ?? 'giangvien')
      .trim()
      .toLowerCase()
    const hostPass = options.defaultHostPassword ?? process.env.HOST_PASSWORD ?? 'hcm202-host-dev'
    const hostDisplay =
      options.defaultHostDisplayName ?? process.env.HOST_DISPLAY_NAME ?? 'Quản trị viên HCM202'

    const existingHost = await tx.query<{ id: string }>(
      'SELECT id FROM hosts WHERE username = $1',
      [hostUser],
    )
    if (existingHost.rows.length === 0) {
      if (process.env.NODE_ENV === 'production' &&
        (!hostUser || hostPass.length < 12 || hostPass === 'hcm202-host-dev' || hostPass.startsWith('CHANGE_ME_'))) {
        throw new Error('Set HOST_USERNAME and a unique HOST_PASSWORD of at least 12 characters before seeding production.')
      }
      await tx.query(
        `INSERT INTO hosts (id, username, display_name, password_hash, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [`host:${hostUser}`, hostUser, hostDisplay, hashPassword(hostPass), nowMs],
      )
      seededHost = true
    }
  })

  return { seededVersion, seededHost }
}
