import type { DatabaseAdapter } from './db.ts'

export interface MigrationDef {
  id: string
  sql: string
}

export const MIGRATIONS: ReadonlyArray<MigrationDef> = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS hosts (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS host_sessions (
        id TEXT PRIMARY KEY,
        host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at BIGINT NOT NULL,
        created_at BIGINT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_host_sessions_host ON host_sessions(host_id);

      CREATE TABLE IF NOT EXISTS game_versions (
        version TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        is_locked BOOLEAN NOT NULL DEFAULT FALSE,
        content_hash TEXT NOT NULL,
        minigames_json JSONB NOT NULL,
        published_at BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stages (
        id TEXT PRIMARY KEY,
        game_version TEXT NOT NULL REFERENCES game_versions(version) ON DELETE RESTRICT,
        stage_index INTEGER NOT NULL,
        name TEXT NOT NULL,
        title TEXT NOT NULL,
        emoji TEXT NOT NULL,
        description TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        pos_x DOUBLE PRECISION NOT NULL,
        pos_y DOUBLE PRECISION NOT NULL,
        UNIQUE (game_version, stage_index)
      );

      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
        game_version TEXT NOT NULL REFERENCES game_versions(version) ON DELETE RESTRICT,
        stage_index INTEGER NOT NULL,
        question_index INTEGER NOT NULL,
        global_index INTEGER NOT NULL,
        prompt TEXT NOT NULL,
        correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
        explanation TEXT NOT NULL,
        UNIQUE (game_version, global_index),
        UNIQUE (stage_id, question_index)
      );

      CREATE TABLE IF NOT EXISTS options (
        id TEXT PRIMARY KEY,
        question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        option_index INTEGER NOT NULL CHECK (option_index BETWEEN 0 AND 3),
        option_text TEXT NOT NULL,
        UNIQUE (question_id, option_index)
      );

      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE RESTRICT,
        pin VARCHAR(6) NOT NULL,
        title TEXT NOT NULL,
        game_version TEXT NOT NULL REFERENCES game_versions(version) ON DELETE RESTRICT,
        capacity INTEGER NOT NULL DEFAULT 50 CHECK (capacity BETWEEN 1 AND 500),
        question_duration_sec INTEGER NOT NULL DEFAULT 15 CHECK (question_duration_sec BETWEEN 5 AND 120),
        phase TEXT NOT NULL DEFAULT 'lobby',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        lobby_locked BOOLEAN NOT NULL DEFAULT FALSE,
        room_version INTEGER NOT NULL DEFAULT 1,
        current_stage_index INTEGER NOT NULL DEFAULT 0,
        stage_mode TEXT,
        active_round_id TEXT,
        last_revealed_round_id TEXT,
        countdown_ends_at BIGINT,
        screen_token_hash TEXT NOT NULL,
        screen_token_raw TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        started_at BIGINT,
        ended_at BIGINT,
        finish_reason TEXT,
        last_committed_round_id TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_rooms_active_pin
        ON rooms(pin) WHERE is_active = TRUE;
      CREATE INDEX IF NOT EXISTS idx_rooms_host_created
        ON rooms(host_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS rounds (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        round_no INTEGER NOT NULL,
        kind TEXT NOT NULL,
        stage_index INTEGER NOT NULL,
        question_id TEXT REFERENCES questions(id),
        status TEXT NOT NULL DEFAULT 'pending',
        duration_ms INTEGER NOT NULL,
        opens_at BIGINT,
        deadline BIGINT,
        committed_at BIGINT,
        schedule_json JSONB,
        summary_json JSONB,
        UNIQUE (room_id, round_no)
      );

      CREATE INDEX IF NOT EXISTS idx_rounds_room_status ON rounds(room_id, status);

      CREATE TABLE IF NOT EXISTS participants (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        mssv VARCHAR(12) NOT NULL,
        display_name TEXT NOT NULL,
        join_order INTEGER NOT NULL,
        session_token_hash TEXT NOT NULL UNIQUE,
        recovery_code_hash TEXT,
        recovery_expires_at BIGINT,
        is_competing BOOLEAN NOT NULL DEFAULT FALSE,
        kicked BOOLEAN NOT NULL DEFAULT FALSE,
        total_score INTEGER NOT NULL DEFAULT 0 CHECK (total_score >= 0),
        quiz_score INTEGER NOT NULL DEFAULT 0,
        pairs_score INTEGER NOT NULL DEFAULT 0,
        council_score INTEGER NOT NULL DEFAULT 0,
        bamboo_tech_score INTEGER NOT NULL DEFAULT 0,
        bamboo_score INTEGER NOT NULL DEFAULT 0,
        combo INTEGER NOT NULL DEFAULT 0,
        max_combo INTEGER NOT NULL DEFAULT 0,
        max_climb INTEGER NOT NULL DEFAULT 0,
        current_rank INTEGER,
        prev_rank INTEGER,
        earned_badges_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        joined_at BIGINT NOT NULL,
        last_seen_at BIGINT NOT NULL,
        UNIQUE (room_id, mssv)
      );

      CREATE INDEX IF NOT EXISTS idx_participants_room_order ON participants(room_id, join_order ASC);

      CREATE TABLE IF NOT EXISTS command_receipts (
        actor_scope TEXT NOT NULL,
        command_id TEXT NOT NULL,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        response_json JSONB NOT NULL,
        created_at BIGINT NOT NULL,
        PRIMARY KEY (actor_scope, command_id)
      );

      CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        attempt_no INTEGER NOT NULL,
        option_index INTEGER NOT NULL CHECK (option_index BETWEEN 0 AND 3),
        is_correct BOOLEAN NOT NULL,
        received_at BIGINT NOT NULL,
        command_id TEXT NOT NULL,
        UNIQUE (round_id, participant_id, option_index)
      );

      CREATE INDEX IF NOT EXISTS idx_attempts_round_participant ON attempts(round_id, participant_id, attempt_no ASC);

      CREATE TABLE IF NOT EXISTS round_results (
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        outcome TEXT NOT NULL,
        base_points INTEGER NOT NULL DEFAULT 0,
        bonus_points INTEGER NOT NULL DEFAULT 0,
        penalty_points INTEGER NOT NULL DEFAULT 0,
        awarded_points INTEGER NOT NULL DEFAULT 0,
        tech_points INTEGER NOT NULL DEFAULT 0,
        combo_after INTEGER NOT NULL DEFAULT 0,
        committed_at BIGINT NOT NULL,
        PRIMARY KEY (round_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS minigame_submissions (
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        draft_version INTEGER NOT NULL DEFAULT 0,
        submitted BOOLEAN NOT NULL DEFAULT FALSE,
        payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at BIGINT NOT NULL,
        PRIMARY KEY (round_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS bamboo_drops (
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        segment_no INTEGER NOT NULL CHECK (segment_no BETWEEN 1 AND 6),
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        x_coord DOUBLE PRECISION NOT NULL,
        deviation_px DOUBLE PRECISION NOT NULL,
        tech_points INTEGER NOT NULL,
        dropped_at BIGINT NOT NULL,
        command_id TEXT NOT NULL,
        PRIMARY KEY (round_id, participant_id, segment_no)
      );

      CREATE TABLE IF NOT EXISTS rank_snapshots (
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        total_score INTEGER NOT NULL,
        rank INTEGER NOT NULL,
        prev_rank INTEGER,
        rank_delta INTEGER,
        created_at BIGINT NOT NULL,
        PRIMARY KEY (round_id, participant_id)
      );
    `,
  },
  {
    id: '002_bamboo_rank_policy',
    sql: 'ALTER TABLE rooms ADD COLUMN IF NOT EXISTS bamboo_ranked BOOLEAN NOT NULL DEFAULT TRUE',
  },
  {
    id: '003_admin_display_name',
    sql: "UPDATE hosts SET display_name = 'Quản trị viên HCM202' WHERE display_name = 'Giảng viên HCM202'",
  },
  {
    id: '004_flight_minigame_score',
    sql: 'ALTER TABLE participants ADD COLUMN IF NOT EXISTS flight_score INTEGER NOT NULL DEFAULT 0',
  },
]

export async function runMigrations(
  db: DatabaseAdapter,
  nowMs: number = Date.now(),
): Promise<string[]> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at BIGINT NOT NULL
    );
  `)

  const existing = await db.query<{ id: string }>('SELECT id FROM schema_migrations ORDER BY id ASC')
  const appliedSet = new Set(existing.rows.map((r) => r.id))
  const newlyApplied: string[] = []

  for (const mig of MIGRATIONS) {
    if (appliedSet.has(mig.id)) continue
    await db.exec(mig.sql)
    await db.query('INSERT INTO schema_migrations (id, applied_at) VALUES ($1, $2)', [mig.id, nowMs])
    newlyApplied.push(mig.id)
  }

  return newlyApplied
}
