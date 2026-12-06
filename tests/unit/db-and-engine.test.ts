import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as ioClient } from 'socket.io-client'
import { createDatabaseAdapter } from '../../apps/server/src/storage/db.ts'
import { MIGRATIONS, runMigrations } from '../../apps/server/src/storage/migrations.ts'
import { loadBundledContent, seedDatabase } from '../../apps/server/src/storage/seed.ts'
import { EngineError, GameEngine } from '../../apps/server/src/engine.ts'
import { createAppServer } from '../../apps/server/src/http.ts'

async function createTestEnv(initialNow = 1_800_000_000_000, bambooRanked = true) {
  let currentNow = initialNow
  const db = await createDatabaseAdapter('pglite://memory')
  await runMigrations(db, currentNow)
  await seedDatabase(db, {
    defaultHostUsername: 'host1',
    defaultHostPassword: 'pw1',
    nowMs: currentNow,
  })
  const engine = new GameEngine({
    db,
    now: () => currentNow,
    publicOrigin: 'https://hcm202.example.edu.vn',
    enableBackgroundTimers: false,
    bambooRanked,
  })
  return {
    db,
    engine,
    now: () => currentNow,
    advance: (ms: number) => {
      currentNow += ms
      return currentNow
    },
    setNow: (ms: number) => {
      currentNow = ms
    },
    cleanup: async () => {
      await engine.shutdown()
      await db.close()
    },
  }
}

describe('B1 · Migrations, Constraints, and Idempotent Versioned Seed', () => {
  it('keeps old v2 rooms playable with their stored v1 quiz rounds after the v2 refresh', async () => {
    const env = await createTestEnv()
    try {
      const host = await env.engine.loginHost('host1', 'pw1')
      const legacy = await env.engine.createRoom(host.hostId, { contentVersion: 'hcm202-v2' })
      await env.db.query(
        "UPDATE rounds SET question_id = replace(question_id, 'hcm202-v2:', 'hcm202-v1:') WHERE room_id = $1",
        [legacy.roomId],
      )
      const current = await env.engine.createRoom(host.hostId, { contentVersion: 'hcm202-v2' })

      for (const [room, expected] of [
        [legacy, loadBundledContent('hcm202-v2-legacy')],
        [current, loadBundledContent('hcm202-v2')],
      ] as const) {
        await env.engine.joinRoom({ pin: room.pin, displayName: 'Sinh viên thử', mssv: 'QA0001' })
        const advance = async (action: 'start' | 'next', commandId: string) => {
          const snapshot = await env.engine.getHostSnapshot(host.hostId, room.roomId)
          const result = await env.engine.handleHostCommand(host.hostId, {
            roomId: room.roomId,
            expectedVersion: snapshot.roomVersion,
            commandId,
            action,
          })
          assert.equal(result.ack.ok, true)
          return result.snapshot
        }

        await advance('start', 'content-start')
        env.advance(3000)
        await env.engine.processDueTimers()
        const question = (await advance('next', 'content-question')).activeRound
        assert.equal(question?.kind, 'question')
        assert.equal(question.prompt, expected.stages[0]?.questions[0]?.q)
      }
    } finally {
      await env.cleanup()
    }
  })

  it('migrates empty DB and seeds twice idempotently while locking hcm202-v1', async () => {
    const db = await createDatabaseAdapter('pglite://memory')
    try {
      const firstMig = await runMigrations(db, 1000)
      assert.deepEqual(firstMig, [
        '001_initial_schema',
        '002_bamboo_rank_policy',
        '003_admin_display_name',
        '004_flight_minigame_score',
      ])
      const secondMig = await runMigrations(db, 2000)
      assert.equal(secondMig.length, 0)

      const seed1 = await seedDatabase(db, { nowMs: 1000 })
      assert.equal(seed1.seededVersion, true)
      assert.equal(seed1.seededHost, true)

      const seed2 = await seedDatabase(db, { nowMs: 2000 })
      assert.equal(seed2.seededVersion, false)
      assert.equal(seed2.seededHost, false)

      const account = await db.query<{ display_name: string }>('SELECT display_name FROM hosts')
      assert.equal(account.rows[0]?.display_name, 'Quản trị viên HCM202')

      await db.query("UPDATE hosts SET display_name = 'Giảng viên HCM202'")
      await db.query("INSERT INTO hosts (id, username, display_name, password_hash, created_at) VALUES ('custom', 'custom', 'Nhóm 5', 'fixture', 1000)")
      await db.exec(MIGRATIONS[2]!.sql)
      const labels = await db.query<{ display_name: string }>('SELECT display_name FROM hosts ORDER BY id')
      assert.deepEqual(labels.rows.map(({ display_name }) => display_name), ['Nhóm 5', 'Quản trị viên HCM202'])

      const counts = await Promise.all([
        db.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM stages WHERE game_version = $1', ['hcm202-v1']),
        db.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM questions WHERE game_version = $1', ['hcm202-v1']),
        db.query<{ cnt: number }>(
          'SELECT COUNT(*)::int AS cnt FROM options o JOIN questions q ON q.id = o.question_id WHERE q.game_version = $1',
          ['hcm202-v1'],
        ),
        db.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM stages WHERE game_version = $1', ['hcm202-v2']),
        db.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM questions WHERE game_version = $1', ['hcm202-v2']),
        db.query<{ cnt: number }>(
          'SELECT COUNT(*)::int AS cnt FROM options o JOIN questions q ON q.id = o.question_id WHERE q.game_version = $1',
          ['hcm202-v2'],
        ),
        db.query<{ is_locked: boolean }>('SELECT is_locked FROM game_versions WHERE version = $1', [
          'hcm202-v1',
        ]),
        db.query<{ is_locked: boolean }>('SELECT is_locked FROM game_versions WHERE version = $1', [
          'hcm202-v2',
        ]),
      ])
      assert.equal(counts[0].rows[0]?.cnt, 5)
      assert.equal(counts[1].rows[0]?.cnt, 15)
      assert.equal(counts[2].rows[0]?.cnt, 60)
      assert.equal(counts[3].rows[0]?.cnt, 5)
      assert.equal(counts[4].rows[0]?.cnt, 15)
      assert.equal(counts[5].rows[0]?.cnt, 60)
      assert.equal(counts[6].rows[0]?.is_locked, true)
      assert.equal(counts[7].rows[0]?.is_locked, true)
    } finally {
      await db.close()
    }
  })
})

describe('B2 & B3 · Auth, Room Ownership, Duplicate MSSV, One-Time Recovery, Lobby Controls', () => {
  it('enforces host ownership, token expiry, MSSV anti-hijack, 1-time recovery, capacity, lock & kick', async () => {
    const env = await createTestEnv()
    try {
      // Seed second host to test cross-room isolation
      await seedDatabase(env.db, {
        defaultHostUsername: 'host2',
        defaultHostPassword: 'pw2',
        nowMs: env.now(),
      })

      const h1 = await env.engine.loginHost('host1', 'pw1')
      const h2 = await env.engine.loginHost('host2', 'pw2')

      // Verify raw token is NOT stored in DB
      const rawCheck = await env.db.query(
        'SELECT token_hash FROM host_sessions WHERE token_hash = $1',
        [h1.rawSessionToken],
      )
      assert.equal(rawCheck.rows.length, 0)

      const roomA = await env.engine.createRoom(h1.hostId, {
        title: 'Lớp Sáng Thứ Tư',
        capacity: 2,
      })
      assert.equal(roomA.snapshot.joinUrl, `https://hcm202.example.edu.vn/join?pin=${roomA.pin}`)

      // Host 2 cannot access or command Host 1's room
      await assert.rejects(
        () => env.engine.getHostSnapshot(h2.hostId, roomA.roomId),
        (err: unknown) => err instanceof EngineError && err.code === 'FORBIDDEN',
      )
      await assert.rejects(
        () =>
          env.engine.handleHostCommand(h2.hostId, {
            roomId: roomA.roomId,
            commandId: 'evil-cmd',
            expectedVersion: 1,
            action: 'start',
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'FORBIDDEN',
      )

      // Join 2 students with identical Vietnamese names -> second gets (2) suffix
      const p1 = await env.engine.joinRoom({
        pin: roomA.pin,
        displayName: '  Nguyễn   Thị Minh Ánh ',
        mssv: ' se100001 ',
      })
      assert.equal(p1.snapshot.self.displayName, 'Nguyễn Thị Minh Ánh')
      assert.equal(p1.snapshot.self.mssv, 'SE100001')

      const p2 = await env.engine.joinRoom({
        pin: roomA.pin,
        displayName: 'Nguyễn Thị Minh Ánh',
        mssv: 'SE100002',
      })
      assert.equal(p2.snapshot.self.displayName, 'Nguyễn Thị Minh Ánh (2)')

      // Room full (capacity = 2)
      await assert.rejects(
        () =>
          env.engine.joinRoom({
            pin: roomA.pin,
            displayName: 'Lê Hoàng Nam',
            mssv: 'SE100003',
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'ROOM_FULL',
      )

      // Cannot hijack p1's MSSV without session token
      await assert.rejects(
        () =>
          env.engine.joinRoom({
            pin: roomA.pin,
            displayName: 'Kẻ Chiếm Phiên',
            mssv: 'SE100001',
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'DUPLICATE_MSSV',
      )

      // Same device presenting valid playerToken resumes cleanly without increasing joined count
      const p1Resumed = await env.engine.joinRoom({
        pin: roomA.pin,
        displayName: 'Nguyễn Thị Minh Ánh',
        mssv: 'SE100001',
        existingPlayerToken: p1.playerToken,
      })
      assert.equal(p1Resumed.resumed, true)
      assert.equal(p1Resumed.snapshot.progress.joined, 2)

      // Host issues 1-time device recovery code for p1
      const rec = await env.engine.issueRecoveryCode(h1.hostId, roomA.roomId, p1.participantId)
      const p1NewPhone = await env.engine.joinRoom({
        pin: roomA.pin,
        displayName: 'Nguyễn Thị Minh Ánh',
        mssv: 'SE100001',
        recoveryCode: rec.recoveryCode,
      })
      assert.equal(p1NewPhone.resumed, true)
      assert.notEqual(p1NewPhone.playerToken, p1.playerToken)
      // Old token invalidated & recovery code cannot be used a second time
      assert.equal(await env.engine.authenticatePlayer(roomA.roomId, p1.playerToken), null)
      await assert.rejects(
        () =>
          env.engine.joinRoom({
            pin: roomA.pin,
            displayName: 'Nguyễn Thị Minh Ánh',
            mssv: 'SE100001',
            recoveryCode: rec.recoveryCode,
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'INVALID_RECOVERY_CODE',
      )

      // Kick p2 before start -> frees capacity, blocks p2 from rejoining
      const hostSnap1 = await env.engine.getHostSnapshot(h1.hostId, roomA.roomId)
      const kickRes = await env.engine.handleHostCommand(h1.hostId, {
        roomId: roomA.roomId,
        commandId: 'kick-p2',
        expectedVersion: hostSnap1.roomVersion,
        action: 'kick',
        targetParticipantId: p2.participantId,
      })
      assert.equal(kickRes.ack.ok, true)
      await assert.rejects(
        () =>
          env.engine.joinRoom({
            pin: roomA.pin,
            displayName: 'Nguyễn Thị Minh Ánh',
            mssv: 'SE100002',
            existingPlayerToken: p2.playerToken,
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'KICKED',
      )

      // Lock lobby blocks new student
      const lockRes = await env.engine.handleHostCommand(h1.hostId, {
        roomId: roomA.roomId,
        commandId: 'lock-1',
        expectedVersion: kickRes.snapshot.roomVersion,
        action: 'lock_lobby',
      })
      assert.equal(lockRes.ack.ok, true)
      await assert.rejects(
        () =>
          env.engine.joinRoom({
            pin: roomA.pin,
            displayName: 'Lê Hoàng Nam',
            mssv: 'SE100003',
          }),
        (err: unknown) => err instanceof EngineError && err.code === 'ROOM_LOCKED',
      )

      // Token expiry check after 13 hours
      env.advance(13 * 3600 * 1000)
      assert.equal(await env.engine.authenticateHost(h1.rawSessionToken), null)
    } finally {
      await env.cleanup()
    }
  })
})

describe('C1, C3, C4 · State Machine, Concurrent Host Tabs, Deadline Boundary, Early Finish & Restart Recovery', () => {
  it('handles two host tabs clicking simultaneously, exact deadline boundary, and early finish discarding open round', async () => {
    const env = await createTestEnv()
    try {
      const host = await env.engine.loginHost('host1', 'pw1')
      const { roomId, pin } = await env.engine.createRoom(host.hostId, {
        title: 'Phòng Kiểm Thử Biên',
        questionDurationSec: 15,
      })

      const s1 = await env.engine.joinRoom({
        pin,
        displayName: 'Sinh viên Một',
        mssv: 'SV000001',
      })
      const s2 = await env.engine.joinRoom({
        pin,
        displayName: 'Sinh viên Hai',
        mssv: 'SV000002',
      })

      const snapLobby = await env.engine.getHostSnapshot(host.hostId, roomId)
      const startRes = await env.engine.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'cmd-start',
        expectedVersion: snapLobby.roomVersion,
        action: 'start',
      })
      assert.equal(startRes.ack.ok, true)
      assert.equal(startRes.snapshot.phase, 'countdown')

      // Duplicate commandId returns exact same ack idempotently
      const dupStart = await env.engine.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'cmd-start',
        expectedVersion: snapLobby.roomVersion,
        action: 'start',
      })
      assert.equal(dupStart.ack.ok, true)
      assert.equal(dupStart.ack.roomVersion, startRes.ack.roomVersion)

      // Advance 3s countdown -> lands in Stage 1 intro
      env.advance(3000)
      await env.engine.processDueTimers()
      const snapStage = await env.engine.getHostSnapshot(host.hostId, roomId)
      assert.equal(snapStage.phase, 'stage')
      assert.equal(snapStage.stageMode, 'intro')

      // Two host tabs click `next` with same expectedVersion -> first opens Q1, second gets STALE_VERSION!
      const [tab1, tab2] = await Promise.all([
        env.engine.handleHostCommand(host.hostId, {
          roomId,
          commandId: 'tab1-next',
          expectedVersion: snapStage.roomVersion,
          action: 'next',
        }),
        env.engine.handleHostCommand(host.hostId, {
          roomId,
          commandId: 'tab2-next',
          expectedVersion: snapStage.roomVersion,
          action: 'next',
        }),
      ])
      const okCount = [tab1, tab2].filter((r) => r.ack.ok).length
      const staleCount = [tab1, tab2].filter((r) => r.ack.code === 'STALE_VERSION').length
      assert.equal(okCount, 1)
      assert.equal(staleCount, 1)

      const snapQ1 = await env.engine.getHostSnapshot(host.hostId, roomId)
      assert.equal(snapQ1.phase, 'question')
      const q1RoundId = snapQ1.activeRound!.roundId
      const q1Deadline = snapQ1.activeRound!.deadline

      // s1 answers right at deadline - 1ms (valid!)
      env.setNow(q1Deadline - 1)
      const ackS1 = await env.engine.submitQuizAnswer(s1.participantId, {
        roomId,
        roundId: q1RoundId,
        optionIndex: 1, // Q1 right answer is index 1
        commandId: 's1-q1',
      })
      assert.equal(ackS1.ok, true)
      assert.equal(ackS1.data, undefined)
      const pending = await env.engine.getPlayerSnapshot(roomId, s1.participantId)
      assert.equal(pending.myRoundState?.kind, 'question')
      if (pending.myRoundState?.kind === 'question') {
        assert.equal(pending.myRoundState.submittedOptionIndex, 1)
        assert.equal(pending.myRoundState.answeredCorrect, false)
        assert.equal(pending.myRoundState.awardedPoints, null)
      }

      // s2 submits AT exact deadline (receivedAt === deadline) -> rejected as ROUND_EXPIRED & triggers close!
      env.setNow(q1Deadline)
      const ackS2Late = await env.engine.submitQuizAnswer(s2.participantId, {
        roomId,
        roundId: q1RoundId,
        optionIndex: 1,
        commandId: 's2-q1-late',
      })
      assert.equal(ackS2Late.ok, false)
      assert.equal(ackS2Late.code, 'ROUND_EXPIRED')

      // Q1 is now committed in `reveal`: s1 got 50 pts (0ms left), s2 timed out at 0 (floored at 0)
      const snapReveal1 = await env.engine.getHostSnapshot(host.hostId, roomId)
      assert.equal(snapReveal1.phase, 'reveal')
      assert.equal(snapReveal1.committedQuizCount, 1)

      // Q2: s1 submits, then the admin closes before s2 submits.
      const openQ2 = await env.engine.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'open-q2',
        expectedVersion: snapReveal1.roomVersion,
        action: 'next',
      })
      const q2RoundId = openQ2.snapshot.activeRound!.roundId
      const ackS1Q2 = await env.engine.submitQuizAnswer(s1.participantId, {
        roomId,
        roundId: q2RoundId,
        optionIndex: 2, // Q2 right answer is index 2
        commandId: 's1-q2',
      })
      assert.equal(ackS1Q2.ok, true)
      const closeQ2 = {
        roomId,
        commandId: 'close-q2',
        expectedVersion: openQ2.snapshot.roomVersion,
        action: 'close_question' as const,
      }
      const [closed, stale] = await Promise.all([
        env.engine.handleHostCommand(host.hostId, closeQ2),
        env.engine.handleHostCommand(host.hostId, { ...closeQ2, commandId: 'other-tab' }),
      ])
      assert.equal(closed.ack.ok, true)
      assert.equal(closed.snapshot.phase, 'reveal')
      assert.equal(stale.ack.code, 'STALE_VERSION')
      assert.deepEqual((await env.engine.handleHostCommand(host.hostId, closeQ2)).ack, closed.ack)
      assert.equal(closed.snapshot.revealedRound?.kind, 'question')
      if (closed.snapshot.revealedRound?.kind === 'question') {
        assert.equal(closed.snapshot.revealedRound.unansweredCount, 1)
      }
      assert.equal((await env.engine.getPlayerSnapshot(roomId, s1.participantId)).self.totalScore, 160)
      const lateQ2 = await env.engine.submitQuizAnswer(s2.participantId, {
        roomId, roundId: q2RoundId, optionIndex: 2, commandId: 'late-after-manual-close',
      })
      assert.equal(lateQ2.code, 'ROUND_NOT_OPEN')

      const openQ3 = await env.engine.handleHostCommand(host.hostId, {
        roomId, commandId: 'open-q3', expectedVersion: closed.snapshot.roomVersion, action: 'next',
      })
      const draftQ3 = await env.engine.submitQuizAnswer(s1.participantId, {
        roomId, roundId: openQ3.snapshot.activeRound!.roundId, optionIndex: 0, commandId: 's1-q3',
      })
      assert.equal(draftQ3.ok, true)

      // Host ends game early while Q3 is still OPEN -> Q3 must be discarded for EVERYONE!
      const finish1 = await env.engine.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'finish-early-1',
        expectedVersion: openQ3.snapshot.roomVersion,
        action: 'finish',
      })
      assert.equal(finish1.ack.ok, true)
      assert.equal(finish1.snapshot.phase, 'finished')
      assert.equal(finish1.snapshot.finishReason, 'host_early')
      assert.equal(finish1.snapshot.committedQuizCount, 2)

      // Only the two closed questions contribute to the final score.
      const p1Final = await env.engine.getPlayerSnapshot(roomId, s1.participantId)
      assert.equal(p1Final.self.totalScore, 160)
      assert.equal(p1Final.self.rank, 1)
      assert.equal(p1Final.phase, 'finished')
      assert.equal(p1Final.finishReason, 'host_early')

      // Calling finish a second time with a new commandId returns identical finished report
      const finish2 = await env.engine.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'finish-early-2',
        expectedVersion: 999,
        action: 'finish',
      })
      assert.equal(finish2.ack.ok, true)
      assert.equal(finish2.snapshot.committedQuizCount, 2)
    } finally {
      await env.cleanup()
    }
  })

  it('recovers active open round across full server + disk DB restart without double-scoring', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hcm202-pg-restart-'))
    const pgUrl = `pglite://${join(tempDir, 'pgdata')}`
    let clockMs = 1_800_000_000_000

    try {
      // Boot #1
      const db1 = await createDatabaseAdapter(pgUrl)
      await runMigrations(db1, clockMs)
      await seedDatabase(db1, {
        defaultHostUsername: 'host1',
        defaultHostPassword: 'pw1',
        nowMs: clockMs,
      })
      const eng1 = new GameEngine({
        db: db1,
        now: () => clockMs,
        enableBackgroundTimers: false,
      })

      const host = await eng1.loginHost('host1', 'pw1')
      const { roomId, pin } = await eng1.createRoom(host.hostId, { questionDurationSec: 15 })
      const p1 = await eng1.joinRoom({ pin, displayName: 'Trần Văn Kiên', mssv: 'SV200001' })
      const p2 = await eng1.joinRoom({ pin, displayName: 'Lê Thu Hà', mssv: 'SV200002' })

      const s0 = await eng1.getHostSnapshot(host.hostId, roomId)
      await eng1.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'c1',
        expectedVersion: s0.roomVersion,
        action: 'start',
      })
      clockMs += 3000
      await eng1.processDueTimers()
      const s1 = await eng1.getHostSnapshot(host.hostId, roomId)
      const qOpen = await eng1.handleHostCommand(host.hostId, {
        roomId,
        commandId: 'c2',
        expectedVersion: s1.roomVersion,
        action: 'next',
      })
      const q1Id = qOpen.snapshot.activeRound!.roundId

      // p1 answers right instantly (+100), p2 offline -> crash/restart server!
      await eng1.submitQuizAnswer(p1.participantId, {
        roomId,
        roundId: q1Id,
        optionIndex: 1,
        commandId: 'p1-ans',
      })
      await eng1.shutdown()
      await db1.close()

      // Advance clock past deadline while server is down
      clockMs += 20_000

      // Boot #2 on same persisted DB
      const db2 = await createDatabaseAdapter(pgUrl)
      const eng2 = new GameEngine({
        db: db2,
        now: () => clockMs,
        enableBackgroundTimers: false,
      })
      await eng2.recoverActiveRooms()
      // Calling recoverActiveRooms twice must NEVER double-score!
      await eng2.recoverActiveRooms()

      const recoveredSnap = await eng2.getPlayerSnapshot(roomId, p1.participantId)
      assert.equal(recoveredSnap.phase, 'reveal')
      assert.equal(recoveredSnap.self.totalScore, 100)
      assert.equal(recoveredSnap.self.rank, 1)

      await eng2.shutdown()
      await db2.close()
    } finally {
      rmSync(tempDir, { recursive: true, force: true })
    }
  })
})

describe('D1–E4 & F1 · Full 19-Round Journey (15 Quiz + 4 Minigames) & HTTP/Socket Isolation', () => {
  for (const bambooRanked of [true, false]) it(`plays 19 rounds with 50 students (bamboo ranked: ${bambooRanked})`, async () => {
    const env = await createTestEnv(undefined, bambooRanked)
    const app = createAppServer({ engine: env.engine, rateLimitScale: 10 })
    await new Promise<void>((res) => app.httpServer.listen(0, '127.0.0.1', () => res()))
    const addr = app.httpServer.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    const baseUrl = `http://127.0.0.1:${port}`

    try {
      // Login via HTTP and verify HttpOnly cookie
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'host1', password: 'pw1' }),
      })
      assert.equal(loginRes.status, 200)
      const hostCookie = loginRes.headers.getSetCookie()[0]!
      assert.ok(hostCookie.includes('HttpOnly'))
      assert.ok(hostCookie.includes('SameSite=Lax'))

      // Create room via HTTP
      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
        body: JSON.stringify({ title: 'Lớp Toàn Trình HCM202', capacity: 50, questionDurationSec: 15 }),
      })
      assert.equal(createRes.status, 201)
      const created = (await createRes.json()) as { roomId: string; pin: string }

      // Join a full classroom:
      // - Player 1: Perfect instant answers on all 15 questions (1,770) + 100 pairs + 100 council + 100 bamboo = 2,070!
      // - Player 2 & Player 3: Tied scores to verify 1, 2, 2 competition ranking & CSV parity!
      const p1 = await env.engine.joinRoom({
        pin: created.pin,
        displayName: 'Nguyễn Minh Quân',
        mssv: 'SV300001',
      })
      const p2 = await env.engine.joinRoom({
        pin: created.pin,
        displayName: 'Phạm Bảo Ngọc',
        mssv: 'SV300002',
      })
      const p3 = await env.engine.joinRoom({
        pin: created.pin,
        displayName: 'Hoàng Gia Huy',
        mssv: 'SV300003',
      })
      const tiedPlayers = [p2, p3]
      for (let number = 4; number <= 50; number += 1) {
        tiedPlayers.push(await env.engine.joinRoom({
          pin: created.pin,
          displayName: `Sinh viên mô phỏng ${number}`,
          mssv: `SV${300000 + number}`,
        }))
      }

      // Connect a student socket and verify student socket CANNOT run host.command
      const p1Socket = ioClient(baseUrl, {
        auth: { role: 'player', roomId: created.roomId, playerToken: p1.playerToken },
        transports: ['websocket'],
      })
      await new Promise<void>((resolveConn) => p1Socket.on('connect', () => resolveConn()))
      const forbiddenHostAck = await new Promise<{ ok: boolean; code?: string }>((resAck) => {
        p1Socket.emit(
          'host.command',
          { roomId: created.roomId, commandId: 'hack', expectedVersion: 1, action: 'start' },
          (ack: { ok: boolean; code?: string }) => resAck(ack),
        )
      })
      assert.equal(forbiddenHostAck.ok, false)
      assert.equal(forbiddenHostAck.code, 'FORBIDDEN')
      p1Socket.disconnect()

      const host = await env.engine.authenticateHost(
        hostCookie.split(';')[0]!.split('=')[1]!,
      )
      assert.ok(host)

      const stepHost = async (action: 'start' | 'next', cmdId: string) => {
        const s = await env.engine.getHostSnapshot(host.hostId, created.roomId)
        const r = await env.engine.handleHostCommand(host.hostId, {
          roomId: created.roomId,
          commandId: cmdId,
          expectedVersion: s.roomVersion,
          action,
        })
        assert.equal(r.ack.ok, true, `Failed host action ${action} (${cmdId}): ${r.ack.message}`)
        return r.snapshot
      }

      await stepHost('start', 'start-game')
      env.advance(3000)
      await env.engine.processDueTimers()

      // Read hcm202-v2 stages JSON for right answers
      const contentCheck = await env.db.query<{
        global_index: number
        correct_index: number
      }>('SELECT global_index, correct_index FROM questions WHERE game_version = $1 ORDER BY global_index ASC', [
        'hcm202-v2',
      ])
      const correctByGlobal = new Map(
        contentCheck.rows.map((r) => [Number(r.global_index), Number(r.correct_index)]),
      )

      let cmdSeq = 1
      for (let stageIdx = 0; stageIdx < 5; stageIdx++) {
        // Currently at stage intro -> advance to Q1 of stage
        let snap = await stepHost('next', `s${stageIdx}-open-q0`)

        for (let qInStage = 0; qInStage < 3; qInStage++) {
          assert.equal(snap.phase, 'question')
          const rd = snap.activeRound!
          assert.equal(rd.kind, 'question')
          const rightOpt = correctByGlobal.get(rd.globalQuestionIndex)!
          const wrongOpt = (rightOpt + 1) % 4

          // P1 answers right immediately (0ms elapsed -> full 100 base + combo)
          await env.engine.submitQuizAnswer(p1.participantId, {
            roomId: created.roomId,
            roundId: rd.roundId,
            optionIndex: rightOpt,
            commandId: `c-${cmdSeq++}`,
          })

          // A wrong submission locks the whole question while others can still answer.
          const firstWrong = {
            roomId: created.roomId,
            roundId: rd.roundId,
            optionIndex: wrongOpt,
            commandId: 'c-' + cmdSeq++,
          }
          const player = tiedPlayers[0]!
          const ack = await env.engine.submitQuizAnswer(player.participantId, firstWrong)
          assert.equal(ack.ok, true)
          assert.deepEqual(await env.engine.submitQuizAnswer(player.participantId, firstWrong), ack)
          const retry = await env.engine.submitQuizAnswer(player.participantId, {
            ...firstWrong, optionIndex: rightOpt, commandId: 'c-' + cmdSeq++,
          })
          assert.equal(retry.code, 'ALREADY_ANSWERED')
          if (qInStage === 0) {
            const pending = await env.engine.getPlayerSnapshot(created.roomId, player.participantId)
            assert.equal(pending.phase, 'question')
            assert.equal(pending.progress.completedRound, 2)
            assert.equal(pending.myRoundState?.kind, 'question')
            if (pending.myRoundState?.kind === 'question') {
              assert.equal(pending.myRoundState.submittedOptionIndex, wrongOpt)
              assert.deepEqual(pending.myRoundState.lockedWrongOptions, [])
            }
          }
          const otherAcks = await Promise.all(tiedPlayers.slice(1).map((p) =>
            env.engine.submitQuizAnswer(p.participantId, {
              ...firstWrong, commandId: 'c-' + cmdSeq++,
            }),
          ))
          assert.ok(otherAcks.every((submission) => submission.ok))

          const revSnap = await env.engine.getHostSnapshot(host.hostId, created.roomId)
          assert.equal(revSnap.phase, 'reveal')
          assert.equal(revSnap.revealedRound?.kind, 'question')
          if (revSnap.revealedRound?.kind === 'question') {
            assert.equal(revSnap.revealedRound.correctCount, 1)
            assert.equal(revSnap.revealedRound.timeoutCount, 0)
            assert.equal(revSnap.revealedRound.retryCorrectCount, 0)
            assert.equal(revSnap.revealedRound.firstChoiceCounts[rightOpt], 1)
            assert.equal(revSnap.revealedRound.firstChoiceCounts[wrongOpt], 49)
          }

          snap = await stepHost('next', `s${stageIdx}-after-q${qInStage}`)
        }

        // After Q3 of stage -> must be at stage milestone!
        assert.equal(snap.phase, 'stage')
        assert.equal(snap.stageMode, 'milestone')

        // Next from milestone opens minigame briefing page (for stages 0, 1, 2, 4) or next stage intro (for stage 3)
        snap = await stepHost('next', `s${stageIdx}-after-milestone`)
        const expectedMiniByStage: Record<number, 'pairs' | 'flight' | 'council' | 'bamboo'> = {
          0: 'pairs',
          1: 'flight',
          2: 'council',
          4: 'bamboo',
        }
        const expectedMini = expectedMiniByStage[stageIdx]
        if (expectedMini) {
          assert.equal(snap.phase, 'stage')
          assert.equal(snap.stageMode, 'minigame_intro')
          assert.equal(snap.activeRound, null)
          assert.equal(snap.upcomingMinigame?.minigame, expectedMini)
          // Host confirms start from briefing page -> opens timed minigame round!
          snap = await stepHost('next', `s${stageIdx}-start-minigame`)
        } else {
          assert.equal(snap.phase, 'stage')
          assert.equal(snap.stageMode, 'intro')
          assert.equal(snap.currentStageIndex, stageIdx + 1)
          assert.equal(snap.upcomingMinigame, null)
        }

        if (stageIdx === 0) {
          assert.equal(snap.phase, 'minigame')
          assert.equal(snap.activeRound?.kind, 'pairs')
          const rdId = snap.activeRound!.roundId

          // Test out-of-order draft rejection on P1
          await env.engine.submitMinigameDraft(p1.participantId, {
            roomId: created.roomId,
            roundId: rdId,
            commandId: `c-${cmdSeq++}`,
            draftVersion: 2,
            submit: false,
            pairs: { P1: 'S2' },
          })
          const staleDraft = await env.engine.submitMinigameDraft(p1.participantId, {
            roomId: created.roomId,
            roundId: rdId,
            commandId: `c-${cmdSeq++}`,
            draftVersion: 1,
            submit: false,
            pairs: {},
          })
          assert.equal(staleDraft.ok, false)
          assert.equal(staleDraft.code, 'STALE_DRAFT')

          // P1 submits all 4 right (+100)
          await env.engine.submitMinigameDraft(p1.participantId, {
            roomId: created.roomId,
            roundId: rdId,
            commandId: `c-${cmdSeq++}`,
            draftVersion: 3,
            submit: true,
            pairs: { P1: 'S2', P2: 'S4', P3: 'S1', P4: 'S3' },
          })
          // The rest save a draft of two correct pairs and let the timer submit it.
          for (const tp of tiedPlayers) {
            await env.engine.submitMinigameDraft(tp.participantId, {
              roomId: created.roomId,
              roundId: rdId,
              commandId: `c-${cmdSeq++}`,
              draftVersion: 1,
              submit: false,
              pairs: { P1: 'S2', P2: 'S4' },
            })
          }
          env.advance(45_000)
          await env.engine.processDueTimers()
          snap = await stepHost('next', 'after-pairs-reveal')
        } else if (stageIdx === 1) {
          // Minigame 2: Peace Flight Spy Hunt (50 passengers, 2 spies!)
          assert.equal(snap.phase, 'minigame')
          assert.equal(snap.activeRound?.kind, 'flight')
          const flightRound = snap.activeRound!
          assert.equal(flightRound.passengers.length, 50)

          const v2Cfg = loadBundledContent('hcm202-v2').minigames.flight!
          const tokenTextSet = new Set(flightRound.unscrambleTokens.map((t) => t.text))
          const matchedPool = v2Cfg.unscramblePool.find((u) =>
            u.tokens.every((t) => tokenTextSet.has(t)),
          )!
          const usedTokenIds = new Set<string>()
          const solvedWordIds = matchedPool.tokens.map((txt) => {
            const found = flightRound.unscrambleTokens.find(
              (t) => t.text === txt && !usedTokenIds.has(t.id),
            )!
            usedTokenIds.add(found.id)
            return found.id
          })
          const matchedQuiz = v2Cfg.quizPool.find((q) => q.prompt === flightRound.quizPrompt)!

          // P1 cannot skip to quiz before solving unscramble
          const skipQuiz = await env.engine.submitFlightAction(p1.participantId, {
            roomId: created.roomId,
            roundId: flightRound.roundId,
            commandId: `c-${cmdSeq++}`,
            action: 'solve_quiz',
            optionIndex: matchedQuiz.correctIndex,
          })
          assert.equal(skipQuiz.ok, false)
          assert.equal(skipQuiz.code, 'PUZZLE_LOCKED')

          // P1 solves Challenge 1 (unscramble) -> unlocks Clue 1
          const uAck = await env.engine.submitFlightAction(p1.participantId, {
            roomId: created.roomId,
            roundId: flightRound.roundId,
            commandId: `c-${cmdSeq++}`,
            action: 'solve_unscramble',
            wordIds: solvedWordIds,
          })
          assert.equal(uAck.ok, true)
          assert.equal(uAck.data?.clue1Unlocked, true)
          assert.ok(uAck.data?.unlockedClue1)

          // P1 solves Challenge 2 (HCM quiz) -> unlocks Clue 2
          const qAck = await env.engine.submitFlightAction(p1.participantId, {
            roomId: created.roomId,
            roundId: flightRound.roundId,
            commandId: `c-${cmdSeq++}`,
            action: 'solve_quiz',
            optionIndex: matchedQuiz.correctIndex,
          })
          assert.equal(qAck.ok, true)
          assert.equal(qAck.data?.clue2Unlocked, true)
          assert.ok(qAck.data?.unlockedClue2)

          // Deduce both spies uniquely from unlockedClue1 & unlockedClue2
          const c1 = uAck.data!.unlockedClue1!
          const c2 = qAck.data!.unlockedClue2!
          const spy1 = flightRound.passengers.find(
            (p) => c1.includes(p.cabinZone) && c1.includes(`"${p.luggage}"`) && c1.includes(p.route),
          )!
          const spy2 = flightRound.passengers.find(
            (p) => c2.includes(p.cabinZone) && c2.includes(`"${p.luggage}"`) && c2.includes(p.route),
          )!
          assert.ok(spy1 && spy2 && spy1.passengerId !== spy2.passengerId)

          const accuseAck = await env.engine.submitFlightAction(p1.participantId, {
            roomId: created.roomId,
            roundId: flightRound.roundId,
            commandId: `c-${cmdSeq++}`,
            action: 'save_suspects',
            suspectIds: [spy1.passengerId, spy2.passengerId],
            submit: true,
          })
          assert.equal(accuseAck.ok, true)
          assert.equal(accuseAck.data?.submitted, true)

          // Tied players time out on Flight (50 Pairs points -> deterministic -10% = -5, keeping 49-way tie!)
          env.advance(105_000)
          await env.engine.processDueTimers()
          snap = await stepHost('next', 'after-flight-reveal')
        } else if (stageIdx === 2) {
          assert.equal(snap.phase, 'minigame')
          assert.equal(snap.activeRound?.kind, 'council')
          const rdId = snap.activeRound!.roundId

          // P1 submits A2 + R3 (+100). The rest submit A2 only (+60).
          await env.engine.submitMinigameDraft(p1.participantId, {
            roomId: created.roomId,
            roundId: rdId,
            commandId: `c-${cmdSeq++}`,
            draftVersion: 1,
            submit: true,
            actionId: 'A2',
            reasonId: 'R3',
          })
          for (const tp of tiedPlayers) {
            await env.engine.submitMinigameDraft(tp.participantId, {
              roomId: created.roomId,
              roundId: rdId,
              commandId: `c-${cmdSeq++}`,
              draftVersion: 1,
              submit: true,
              actionId: 'A2',
              reasonId: null,
            })
          }
          snap = await stepHost('next', 'after-council-reveal')
        } else if (stageIdx === 4) {
          assert.equal(snap.phase, 'minigame')
          assert.equal(snap.activeRound?.kind, 'bamboo')
          const bamRound = snap.activeRound!

          // Find exact elapsed ms where each segment is at center 180 so P1 scores 600/600 tech -> 100!
          for (let segNo = 1; segNo <= 6; segNo++) {
            const spec = bamRound.schedule[segNo - 1]!
            // At (elapsed + phaseOffsetMs) * speed / 1000 === 540 * k, u === 135 -> x === 180!
            const periodSec = 540 / spec.speedPxPerSec
            const minElapsed = segNo === 1 ? 10 : env.now() - bamRound.opensAt + 400
            let k = 1
            while (k * periodSec * 1000 - spec.phaseOffsetMs < minElapsed) {
              k += 1
            }
            const targetElapsedMs = Math.round(k * periodSec * 1000 - spec.phaseOffsetMs)
            env.setNow(bamRound.opensAt + targetElapsedMs)

            const dropAck = await env.engine.submitBambooDrop(p1.participantId, {
              roomId: created.roomId,
              roundId: bamRound.roundId,
              segmentNo: segNo,
              commandId: `p1-bam-${segNo}`,
            })
            assert.equal(dropAck.ok, true)
            assert.equal(dropAck.data?.techPoints, 100)

            // Double-tap 10ms later must be blocked by DROP_COOLDOWN (if < 6)
            if (segNo < 6) {
              env.advance(10)
              const dblTap = await env.engine.submitBambooDrop(p1.participantId, {
                roomId: created.roomId,
                roundId: bamRound.roundId,
                segmentNo: segNo + 1,
                commandId: `p1-bam-dbl-${segNo}`,
              })
              assert.equal(dblTap.ok, false)
              assert.equal(dblTap.code, 'DROP_COOLDOWN')
            }
          }

          // The remaining students drop three segments before the round times out.
          for (let segNo = 1; segNo <= 3; segNo++) {
            env.advance(500)
            for (const tp of tiedPlayers) {
              const ack = await env.engine.submitBambooDrop(tp.participantId, {
                roomId: created.roomId,
                roundId: bamRound.roundId,
                segmentNo: segNo,
                commandId: `${tp.participantId}-bam-${segNo}`,
              })
              assert.equal(ack.ok, true)
            }
          }

          // Verify reconnect after drop 3 restores exact 3 drops!
          const p2MidBamboo = await env.engine.getPlayerSnapshot(created.roomId, p2.participantId)
          assert.equal(p2MidBamboo.myRoundState?.kind, 'bamboo')
          if (p2MidBamboo.myRoundState?.kind === 'bamboo') {
            assert.equal(p2MidBamboo.myRoundState.drops.length, 3)
          }

          // Projector hides top5 during bamboo!
          const screenDuringBamboo = await env.engine.getProjectorSnapshot(
            created.roomId,
            (await env.engine.getHostSnapshot(host.hostId, created.roomId)).screenUrl.split(
              'token=',
            )[1],
          )
          assert.equal(screenDuringBamboo.top5.length, 0)

          // Advance past 60s bamboo deadline -> closes bamboo into reveal (still hiding top5 on screen)
          env.setNow(bamRound.deadline + 10)
          await env.engine.processDueTimers()

          const screenBambooReveal = await env.engine.getProjectorSnapshot(
            created.roomId,
            (await env.engine.getHostSnapshot(host.hostId, created.roomId)).screenUrl.split(
              'token=',
            )[1],
          )
          assert.equal(screenBambooReveal.phase, 'reveal')
          assert.equal(screenBambooReveal.top5.length, 0)

          // Host clicks next -> Finished & Podium revealed!
          snap = await stepHost('next', 'reveal-final-podium')
          assert.equal(snap.phase, 'finished')
          assert.equal(snap.finishReason, 'completed')
          const finalProjector = await env.engine.getProjectorSnapshot(
            created.roomId,
            new URL(snap.screenUrl).searchParams.get('token'),
          )
          assert.equal(finalProjector.podium.find((group) => group.rank === 2)?.entries.length, 49)
        }
      }

      // Verify final scores, ties (1, 2, 2), badges, and CSV parity!
      const p1End = await env.engine.getPlayerSnapshot(created.roomId, p1.participantId)
      const p2End = await env.engine.getPlayerSnapshot(created.roomId, p2.participantId)
      const p3End = await env.engine.getPlayerSnapshot(created.roomId, p3.participantId)

      assert.equal(p1End.self.quizScore, 1770)
      assert.equal(p1End.self.pairsScore, 100)
      assert.equal(p1End.self.flightScore, 100)
      assert.equal(p1End.self.councilScore, 100)
      assert.equal(p1End.self.bambooTechScore, 600)
      const bambooScore = bambooRanked ? 100 : 0
      assert.equal(p1End.bambooRanked, bambooRanked)
      assert.equal(p1End.self.bambooScore, bambooScore)
      assert.equal(p1End.self.totalScore, 2070 + bambooScore)
      assert.equal(p1End.self.rank, 1)
      assert.deepEqual(p1End.self.earnedBadges, [0, 1, 2, 3, 4])
      assert.equal(p1End.self.straightestBambooWinner, true)

      // P2 and P3 have identical scores -> both Rank #2! Quiz never goes negative & protects minigame points!
      assert.equal(p2End.self.quizScore, 0)
      assert.equal(p2End.self.pairsScore, 50)
      assert.equal(p2End.self.flightScore, -5)
      assert.equal(p2End.self.councilScore, 60)
      assert.equal(p2End.self.totalScore, p3End.self.totalScore)
      assert.equal(p2End.self.rank, 2)
      assert.equal(p3End.self.rank, 2)

      // Download CSV via HTTP and verify UTF-8 BOM + exact score parity
      const csvRes = await fetch(`${baseUrl}/api/rooms/${created.roomId}/export.csv`, {
        headers: { Cookie: hostCookie },
      })
      assert.equal(csvRes.status, 200)
      const csvText = await csvRes.text()
      assert.equal(csvText.trimEnd().split(/\r?\n/).length, 51)
      assert.ok(csvText.trimEnd().endsWith(bambooRanked ? ',Tính điểm' : ',Luyện tập'))
      assert.ok(csvText.includes(`SV300001,Nguyễn Minh Quân,1770,100,100,100,600,${bambooScore},${2070 + bambooScore}`))
      assert.ok(csvText.includes(`2,SV300002,Phạm Bảo Ngọc,0,50,'-5,60,${p2End.self.bambooTechScore},${p2End.self.bambooScore},${p2End.self.totalScore}`))
      assert.ok(csvText.includes(`2,SV300003,Hoàng Gia Huy,0,50,'-5,60,${p3End.self.bambooTechScore},${p3End.self.bambooScore},${p3End.self.totalScore}`))
    } finally {
      await app.close()
      await env.cleanup()
    }
  })

  it('applies deterministic 10%-20% turbulence penalty on positive scores and pads small rooms to 5 passengers', async () => {
    const env = await createTestEnv()
    try {
      const host = await env.engine.loginHost('host1', 'pw1')
      const { roomId, pin } = await env.engine.createRoom(host.hostId, {
        title: 'Phòng Chuyến Bay 2 Sinh Viên',
        questionDurationSec: 15,
      })
      const p1 = await env.engine.joinRoom({ pin, displayName: 'Lê An', mssv: 'SV400001' })
      const p2 = await env.engine.joinRoom({ pin, displayName: 'Trần Bình', mssv: 'SV400002' })

      const stepHost = async (action: 'start' | 'next', cmdId: string) => {
        const s = await env.engine.getHostSnapshot(host.hostId, roomId)
        const r = await env.engine.handleHostCommand(host.hostId, {
          roomId,
          commandId: cmdId,
          expectedVersion: s.roomVersion,
          action,
        })
        assert.equal(r.ack.ok, true)
        return r.snapshot
      }

      const contentCheck = await env.db.query<{ global_index: number; correct_index: number }>(
        'SELECT global_index, correct_index FROM questions WHERE game_version = $1 ORDER BY global_index ASC',
        ['hcm202-v2'],
      )
      const correctByGlobal = new Map(
        contentCheck.rows.map((r) => [Number(r.global_index), Number(r.correct_index)]),
      )

      await stepHost('start', 'st-1')
      env.advance(3000)
      await env.engine.processDueTimers()

      let seq = 1
      for (let stageIdx = 0; stageIdx <= 1; stageIdx++) {
        let snap = await stepHost('next', `f-s${stageIdx}-q0`)
        for (let q = 0; q < 3; q++) {
          const rd = snap.activeRound!
          assert.equal(rd.kind, 'question')
          const rightOpt = correctByGlobal.get(rd.globalQuestionIndex)!
          await env.engine.submitQuizAnswer(p1.participantId, {
            roomId,
            roundId: rd.roundId,
            optionIndex: rightOpt,
            commandId: `fq-${seq++}`,
          })
          await env.engine.submitQuizAnswer(p2.participantId, {
            roomId,
            roundId: rd.roundId,
            optionIndex: rightOpt,
            commandId: `fq-${seq++}`,
          })
          snap = await stepHost('next', `f-s${stageIdx}-after-q${q}`)
        }
        // Milestone -> Minigame Briefing -> Timed Minigame
        snap = await stepHost('next', `f-s${stageIdx}-briefing`)
        assert.equal(snap.phase, 'stage')
        assert.equal(snap.stageMode, 'minigame_intro')
        assert.equal(snap.upcomingMinigame?.minigame, stageIdx === 0 ? 'pairs' : 'flight')
        snap = await stepHost('next', `f-s${stageIdx}-mini`)
        if (stageIdx === 0) {
          assert.equal(snap.activeRound?.kind, 'pairs')
          const rdId = snap.activeRound!.roundId
          for (const pid of [p1.participantId, p2.participantId]) {
            await env.engine.submitMinigameDraft(pid, {
              roomId,
              roundId: rdId,
              commandId: `fp-${seq++}`,
              draftVersion: 1,
              submit: true,
              pairs: { P1: 'S2', P2: 'S4', P3: 'S1', P4: 'S3' },
            })
          }
          await stepHost('next', 'f-after-pairs')
        } else {
          assert.equal(snap.activeRound?.kind, 'flight')
          const fr = snap.activeRound!
          assert.equal(fr.passengers.length, 5)
          assert.equal(fr.passengers.filter((x) => x.isNpc).length, 3)

          const beforeP1 = (await env.engine.getPlayerSnapshot(roomId, p1.participantId)).self.totalScore
          const beforeP2 = (await env.engine.getPlayerSnapshot(roomId, p2.participantId)).self.totalScore
          assert.ok(beforeP1 > 500 && beforeP2 > 500)

          const v2Cfg = loadBundledContent('hcm202-v2').minigames.flight!
          const tokenTextSet = new Set(fr.unscrambleTokens.map((t) => t.text))
          const matchedPool = v2Cfg.unscramblePool.find((u) =>
            u.tokens.every((t) => tokenTextSet.has(t)),
          )!
          const usedIds = new Set<string>()
          const solvedWordIds = matchedPool.tokens.map((txt) => {
            const found = fr.unscrambleTokens.find((t) => t.text === txt && !usedIds.has(t.id))!
            usedIds.add(found.id)
            return found.id
          })
          const matchedQuiz = v2Cfg.quizPool.find((q) => q.prompt === fr.quizPrompt)!

          // Both solve Challenge 1 & 2
          const u1 = await env.engine.submitFlightAction(p1.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fu1-${seq++}`,
            action: 'solve_unscramble',
            wordIds: solvedWordIds,
          })
          const q1 = await env.engine.submitFlightAction(p1.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fq1-${seq++}`,
            action: 'solve_quiz',
            optionIndex: matchedQuiz.correctIndex,
          })
          await env.engine.submitFlightAction(p2.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fu2-${seq++}`,
            action: 'solve_unscramble',
            wordIds: solvedWordIds,
          })
          await env.engine.submitFlightAction(p2.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fq2-${seq++}`,
            action: 'solve_quiz',
            optionIndex: matchedQuiz.correctIndex,
          })

          const c1 = u1.data!.unlockedClue1!
          const c2 = q1.data!.unlockedClue2!
          const spy1 = fr.passengers.find(
            (p) => c1.includes(p.cabinZone) && c1.includes(`"${p.luggage}"`) && c1.includes(p.route),
          )!
          const spy2 = fr.passengers.find(
            (p) => c2.includes(p.cabinZone) && c2.includes(`"${p.luggage}"`) && c2.includes(p.route),
          )!
          const nonSpies = fr.passengers.filter(
            (p) => p.passengerId !== spy1.passengerId && p.passengerId !== spy2.passengerId,
          )

          // P1 accuses right spies (+100); P2 accuses 2 innocent passengers (-10%..-20%)
          await env.engine.submitFlightAction(p1.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fa1-${seq++}`,
            action: 'save_suspects',
            suspectIds: [spy1.passengerId, spy2.passengerId],
            submit: true,
          })
          await env.engine.submitFlightAction(p2.participantId, {
            roomId,
            roundId: fr.roundId,
            commandId: `fa2-${seq++}`,
            action: 'save_suspects',
            suspectIds: [nonSpies[0]!.passengerId, nonSpies[1]!.passengerId],
            submit: true,
          })

          const afterP1 = await env.engine.getPlayerSnapshot(roomId, p1.participantId)
          const afterP2 = await env.engine.getPlayerSnapshot(roomId, p2.participantId)
          assert.equal(afterP1.phase, 'reveal')
          assert.equal(afterP1.self.flightScore, 100)
          assert.equal(afterP1.self.totalScore, beforeP1 + 100)

          assert.ok(afterP2.self.flightScore < 0)
          const deducted = beforeP2 - afterP2.self.totalScore
          assert.equal(deducted, -afterP2.self.flightScore)
          assert.ok(deducted >= Math.round(beforeP2 * 0.1) && deducted <= Math.round(beforeP2 * 0.2))

          // Strict DB total_score === SUM(round_results.awarded_points) audit!
          const audit = await env.db.query<{ cnt: number }>(`
            SELECT COUNT(*)::int AS cnt
            FROM participants p
            LEFT JOIN (
              SELECT participant_id, COALESCE(SUM(awarded_points), 0)::int AS sum_pts
              FROM round_results
              GROUP BY participant_id
            ) rr ON rr.participant_id = p.id
            WHERE p.room_id = $1 AND p.total_score <> COALESCE(rr.sum_pts, 0)
          `, [roomId])
          assert.equal(audit.rows[0]?.cnt, 0)
        }
      }
    } finally {
      await env.cleanup()
    }
  })

  it('allows lobby emote resolution only in lobby without exposing MSSV or bumping roomVersion', async () => {
    const env = await createTestEnv()
    try {
      const host = await env.engine.loginHost('host1', 'pw1')
      const room = await env.engine.createRoom(host.hostId, { title: 'Sảnh 2D Emote' })
      const p1 = await env.engine.joinRoom({
        pin: room.pin,
        displayName: 'Trần Minh Khôi',
        mssv: 'SE202001',
      })

      const snapBefore = await env.engine.getHostSnapshot(host.hostId, room.roomId)
      const actor = await env.engine.resolveLobbyEmoteActor(room.roomId, p1.participantId)
      assert.ok(actor)
      assert.equal(actor.displayName, 'Trần Minh Khôi')
      assert.equal('mssv' in (actor as Record<string, unknown>), false)
      assert.equal(JSON.stringify(actor).includes('SE202001'), false)

      const snapAfter = await env.engine.getHostSnapshot(host.hostId, room.roomId)
      assert.equal(snapAfter.roomVersion, snapBefore.roomVersion)

      // Once room starts (leaves lobby), lobby emotes are rejected (returns null)
      await env.engine.handleHostCommand(host.hostId, {
        roomId: room.roomId,
        commandId: 'start-emote-test',
        expectedVersion: snapAfter.roomVersion,
        action: 'start',
      })
      const afterStart = await env.engine.resolveLobbyEmoteActor(room.roomId, p1.participantId)
      assert.equal(afterStart, null)
    } finally {
      await env.cleanup()
    }
  })

  it('allows host close_round on an active minigame to commit & score partial drafts instead of discarding', async () => {
    const env = await createTestEnv()
    try {
      const host = await env.engine.loginHost('host1', 'pw1')
      const { roomId, pin } = await env.engine.createRoom(host.hostId, {
        title: 'Phòng Chốt Sớm Minigame',
        questionDurationSec: 15,
      })
      const p1 = await env.engine.joinRoom({ pin, displayName: 'Nguyễn An', mssv: 'SV600001' })
      const p2 = await env.engine.joinRoom({ pin, displayName: 'Trần Bình', mssv: 'SV600002' })

      const stepHost = async (action: 'start' | 'next' | 'close_round', cmdId: string) => {
        const s = await env.engine.getHostSnapshot(host.hostId, roomId)
        const r = await env.engine.handleHostCommand(host.hostId, {
          roomId,
          commandId: cmdId,
          expectedVersion: s.roomVersion,
          action,
        })
        assert.equal(r.ack.ok, true)
        return r.snapshot
      }

      await stepHost('start', 'cm-start')
      env.advance(3000)
      await env.engine.processDueTimers()

      // Finish Stage 1 (3 questions quickly via close_round)
      for (let q = 0; q < 3; q++) {
        await stepHost('next', `cm-open-q${q}`)
        await stepHost('close_round', `cm-close-q${q}`)
      }
      // Reveal Q3 -> Milestone -> Pairs Briefing -> Pairs Minigame
      await stepHost('next', 'cm-milestone')
      await stepHost('next', 'cm-briefing')
      const pairsSnap = await stepHost('next', 'cm-open-pairs')
      assert.equal(pairsSnap.phase, 'minigame')
      assert.equal(pairsSnap.activeRound?.kind, 'pairs')
      const rdId = pairsSnap.activeRound!.roundId

      // P1 saves a 2-pair draft (unsubmitted), P2 saves a 3-pair draft (unsubmitted)
      await env.engine.submitMinigameDraft(p1.participantId, {
        roomId,
        roundId: rdId,
        commandId: 'cm-p1-draft',
        draftVersion: 1,
        submit: false,
        pairs: { P1: 'S2', P2: 'S4' },
      })
      await env.engine.submitMinigameDraft(p2.participantId, {
        roomId,
        roundId: rdId,
        commandId: 'cm-p2-draft',
        draftVersion: 1,
        submit: false,
        pairs: { P1: 'S2', P2: 'S4', P3: 'S1' },
      })

      // Host closes minigame early -> both partial drafts are scored & committed!
      const revealSnap = await stepHost('close_round', 'cm-close-pairs')
      assert.equal(revealSnap.phase, 'reveal')
      assert.equal(revealSnap.revealedRound?.kind, 'pairs')

      const p1Snap = await env.engine.getPlayerSnapshot(roomId, p1.participantId)
      const p2Snap = await env.engine.getPlayerSnapshot(roomId, p2.participantId)
      assert.equal(p1Snap.self.pairsScore, 50)
      assert.equal(p1Snap.self.totalScore, 50)
      assert.equal(p2Snap.self.pairsScore, 75)
      assert.equal(p2Snap.self.totalScore, 75)
    } finally {
      await env.cleanup()
    }
  })
})
