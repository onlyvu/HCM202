import os from 'node:os'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { io as ioClient, type Socket } from 'socket.io-client'
import { createDatabaseAdapter } from '../apps/server/src/storage/db.ts'
import { runMigrations } from '../apps/server/src/storage/migrations.ts'
import { seedDatabase } from '../apps/server/src/storage/seed.ts'
import { GameEngine } from '../apps/server/src/engine.ts'
import { createAppServer } from '../apps/server/src/http.ts'

interface TierResult {
  dbVersion: string
  label: string
  rooms: number
  studentsPerRoom: number
  totalStudents: number
  reconnectedStudents: number
  ackP50Ms: number
  ackP95Ms: number
  ackP99Ms: number
  ackMaxMs: number
  projectorRevealMs: number
  finishBroadcastMs: number
  transactionQueueP95Ms: number
  burstCpuMs: number
  rssMiB: number
  dbAuditPassed: boolean
  durationMs: number
}

function percentile(sorted: ReadonlyArray<number>, p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return Math.round(sorted[idx]! * 100) / 100
}

async function runTier(roomsCount: number, studentsPerRoom: number): Promise<TierResult> {
  const tierStart = performance.now()
  const dbUrl = process.env.BENCH_DATABASE_URL ?? 'pglite://memory'
  const schema = `bench_${randomUUID().replaceAll('-', '')}`
  const admin = /^postgres(?:ql)?:/.test(dbUrl) ? await createDatabaseAdapter(dbUrl) : null
  const benchUrl = admin ? new URL(dbUrl) : null
  if (benchUrl) benchUrl.searchParams.set('options', `-c search_path=${schema}`)
  const db = await createDatabaseAdapter(benchUrl?.href ?? dbUrl)
  try {
    await admin?.exec(`CREATE SCHEMA ${schema}`)
    return await exerciseTier(db, roomsCount, studentsPerRoom, tierStart)
  } finally {
    await db.close()
    if (admin) {
      try {
        await admin.exec(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
      } finally {
        await admin.close()
      }
    }
  }
}

async function exerciseTier(
  db: Awaited<ReturnType<typeof createDatabaseAdapter>>,
  roomsCount: number,
  studentsPerRoom: number,
  tierStart: number,
): Promise<TierResult> {
  await runMigrations(db)
  const dbVersion = (await db.query<{ version: string }>('SELECT version()')).rows[0]!.version
  await seedDatabase(db, {
    defaultHostUsername: 'benchhost',
    defaultHostPassword: 'bench-password',
  })

  let measureBurst = false
  const transactionQueue: number[] = []
  const transact = db.transaction.bind(db)
  db.transaction = (work) => {
    const start = performance.now()
    const measure = measureBurst
    return transact((tx) => {
      if (measure) transactionQueue.push(performance.now() - start)
      return work(tx)
    })
  }

  const engine = new GameEngine({
    db,
    enableBackgroundTimers: true,
    countdownDurationMs: 200,
  })
  const app = createAppServer({
    engine,
    rateLimitScale: 1000,
  })

  await new Promise<void>((res) => app.httpServer.listen(0, '127.0.0.1', () => res()))
  const addr = app.httpServer.address()
  const port = typeof addr === 'object' && addr ? addr.port : 0
  const baseUrl = `http://127.0.0.1:${port}`

  const allSockets: Socket[] = []

  try {
    const hostSession = await engine.loginHost('benchhost', 'bench-password')

    // Get right answer index for Q1 (global_index = 0)
    const q1Res = await db.query<{ correct_index: number }>(
      'SELECT correct_index FROM questions WHERE game_version = $1 AND global_index = 0',
      ['hcm202-v1'],
    )
    const q1RightOption = Number(q1Res.rows[0]?.correct_index ?? 1)

    interface RoomCtx {
      roomId: string
      pin: string
      screenToken: string
      screenSocket: Socket
      q1RoundId: string
      q1Deadline: number
      q2RoundId: string
      students: Array<{
        participantId: string
        playerToken: string
        socket: Socket
        finishedPromise?: Promise<void>
      }>
      screenRevealPromise?: Promise<number>
      screenFinishedPromise?: Promise<void>
    }

    const roomCtxs: RoomCtx[] = []

    // 1. Create rooms & join students
    for (let r = 0; r < roomsCount; r++) {
      const created = await engine.createRoom(hostSession.hostId, {
        title: `Bench Room ${r + 1}`,
        capacity: Math.max(50, studentsPerRoom),
        questionDurationSec: 10,
        publicOrigin: baseUrl,
      })
      const screenToken = decodeURIComponent(created.snapshot.screenUrl.split('token=')[1] ?? '')

      const screenSocket = ioClient(baseUrl, {
        transports: ['websocket'],
        forceNew: true,
        auth: { role: 'screen', roomId: created.roomId, screenToken },
      })
      allSockets.push(screenSocket)
      await new Promise<void>((resolveConn) => screenSocket.once('connect', () => resolveConn()))

      const students: RoomCtx['students'] = []
      for (let s = 0; s < studentsPerRoom; s++) {
        const mssv = `BM${String(r + 1).padStart(2, '0')}${String(s + 1).padStart(4, '0')}`
        const joined = await engine.joinRoom({
          pin: created.pin,
          displayName: `SV Tải ${r + 1}-${s + 1}`,
          mssv,
          publicOrigin: baseUrl,
        })
        const sock = ioClient(baseUrl, {
          transports: ['websocket'],
          forceNew: true,
          auth: {
            role: 'player',
            roomId: created.roomId,
            playerToken: joined.playerToken,
          },
        })
        allSockets.push(sock)
        students.push({
          participantId: joined.participantId,
          playerToken: joined.playerToken,
          socket: sock,
        })
      }

      await Promise.all(
        students.map((st) =>
          st.socket.connected
            ? Promise.resolve()
            : new Promise<void>((resolveConn) => st.socket.once('connect', () => resolveConn())),
        ),
      )

      roomCtxs.push({
        roomId: created.roomId,
        pin: created.pin,
        screenToken,
        screenSocket,
        q1RoundId: '',
        q1Deadline: 0,
        q2RoundId: '',
        students,
      })
    }

    // 2. Start all rooms -> Stage 1 Intro -> Open Q1
    for (const rc of roomCtxs) {
      const s0 = await engine.getHostSnapshot(hostSession.hostId, rc.roomId)
      await engine.handleHostCommand(hostSession.hostId, {
        roomId: rc.roomId,
        commandId: `start-${rc.roomId}`,
        expectedVersion: s0.roomVersion,
        action: 'start',
      })
      const s1 = await engine.getHostSnapshot(hostSession.hostId, rc.roomId)
      await engine.handleHostCommand(hostSession.hostId, {
        roomId: rc.roomId,
        commandId: `skip-cd-${rc.roomId}`,
        expectedVersion: s1.roomVersion,
        action: 'next',
      })
      const s2 = await engine.getHostSnapshot(hostSession.hostId, rc.roomId)
      const q1Open = await engine.handleHostCommand(hostSession.hostId, {
        roomId: rc.roomId,
        commandId: `open-q1-${rc.roomId}`,
        expectedVersion: s2.roomVersion,
        action: 'next',
      })
      rc.q1RoundId = q1Open.snapshot.activeRound!.roundId
      rc.q1Deadline = q1Open.snapshot.activeRound!.deadline
    }

    // 3. Simulate 20% Wi-Fi drop & reconnect mid-round (PLAN §11: "20% thiết bị reconnect trong 5 giây")
    let reconnectedCount = 0
    const reconnectPromises: Promise<void>[] = []
    for (const rc of roomCtxs) {
      const dropTarget = Math.max(1, Math.floor(rc.students.length * 0.2))
      for (let i = 0; i < dropTarget; i++) {
        const st = rc.students[i]!
        reconnectedCount += 1
        st.socket.disconnect()
        const p = new Promise<void>((resolveSnap) => {
          st.socket.once('room.snapshot', () => resolveSnap())
          st.socket.connect()
        })
        reconnectPromises.push(p)
      }
    }
    let reconnectTimeout: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        Promise.all(reconnectPromises),
        new Promise<never>((_, reject) => {
          reconnectTimeout = setTimeout(() => reject(new Error('Reconnect exceeded 5 seconds')), 5_000)
        }),
      ])
    } finally {
      clearTimeout(reconnectTimeout)
    }

    // 4. Concentrated burst submission across ALL rooms & ALL students simultaneously!
    for (const rc of roomCtxs) {
      rc.screenRevealPromise = new Promise<number>((resolveRev) => {
        const handler = (env: { snapshot?: { phase?: string } }) => {
          if (env?.snapshot?.phase === 'reveal') {
            rc.screenSocket.off('room.snapshot', handler)
            resolveRev(performance.now())
          }
        }
        rc.screenSocket.on('room.snapshot', handler)
      })
    }

    const firstDeadline = Math.min(...roomCtxs.map((room) => room.q1Deadline))
    await delay(Math.max(0, firstDeadline - Date.now() - 1_600))
    assert.ok(
      roomCtxs.every((room) => room.q1Deadline - Date.now() <= 2_000 && room.q1Deadline > Date.now()),
      'The answer burst must begin in the last two seconds of every open round',
    )
    const burstStart = performance.now()
    const cpuStart = process.cpuUsage()
    measureBurst = true
    const ackLatencies: number[] = []

    await Promise.all(
      roomCtxs.flatMap((rc) =>
        rc.students.map(
          (st, idx) =>
            new Promise<void>((resolveAck, rejectAck) => {
              const t0 = performance.now()
              st.socket.timeout(5_000).emit(
                'player.answer',
                {
                  roomId: rc.roomId,
                  roundId: rc.q1RoundId,
                  optionIndex: q1RightOption,
                  commandId: `ans-${rc.roomId}-${idx}`,
                },
                (err: Error | null, ack?: { ok: boolean; message?: string }) => {
                  ackLatencies.push(performance.now() - t0)
                  if (err || !ack?.ok) {
                    rejectAck(err ?? new Error(`Ack failed: ${ack?.message}`))
                    return
                  }
                  resolveAck()
                },
              )
            }),
        ),
      ),
    )

    const revealTimestamps = await Promise.all(
      roomCtxs.map((rc) => rc.screenRevealPromise!),
    )
    measureBurst = false
    const cpuUsed = process.cpuUsage(cpuStart)
    const rssMiB = Math.round(process.memoryUsage.rss() / 1024 ** 2)
    // End-to-end latency from the answer burst to reveal on each projector.
    const maxProjectorRevealMs = Math.max(
      0,
      ...revealTimestamps.map((ts) => Math.max(0.1, ts - burstStart)),
    )

    // 5. Open Q2, let half submit provisionally, then trigger Host Early Finish & measure fanout to ALL online clients!
    for (const rc of roomCtxs) {
      const sRev = await engine.getHostSnapshot(hostSession.hostId, rc.roomId)
      const q2Open = await engine.handleHostCommand(hostSession.hostId, {
        roomId: rc.roomId,
        commandId: `open-q2-${rc.roomId}`,
        expectedVersion: sRev.roomVersion,
        action: 'next',
      })
      rc.q2RoundId = q2Open.snapshot.activeRound!.roundId

      // Half submit provisionally
      const half = Math.floor(rc.students.length / 2)
      await Promise.all(
        rc.students.slice(0, half).map(
          (st, idx) =>
            new Promise<void>((resAck) => {
              st.socket.emit(
                'player.answer',
                {
                  roomId: rc.roomId,
                  roundId: rc.q2RoundId,
                  optionIndex: 2,
                  commandId: `q2-${rc.roomId}-${idx}`,
                },
                () => resAck(),
              )
            }),
        ),
      )

      rc.screenFinishedPromise = new Promise<void>((resFin) => {
        const onSnap = (env: { snapshot?: { phase?: string } }) => {
          if (env?.snapshot?.phase === 'finished') {
            rc.screenSocket.off('room.snapshot', onSnap)
            resFin()
          }
        }
        rc.screenSocket.on('room.snapshot', onSnap)
      })

      for (const st of rc.students) {
        st.finishedPromise = new Promise<void>((resFin) => {
          const onSnap = (env: { snapshot?: { phase?: string } }) => {
            if (env?.snapshot?.phase === 'finished') {
              st.socket.off('room.snapshot', onSnap)
              resFin()
            }
          }
          st.socket.on('room.snapshot', onSnap)
        })
      }
    }

    const finishStart = performance.now()
    await Promise.all(
      roomCtxs.map(async (rc) => {
        const sCur = await engine.getHostSnapshot(hostSession.hostId, rc.roomId)
        await engine.handleHostCommand(hostSession.hostId, {
          roomId: rc.roomId,
          commandId: `finish-${rc.roomId}`,
          expectedVersion: sCur.roomVersion,
          action: 'finish',
        })
      }),
    )

    await Promise.all([
      ...roomCtxs.map((rc) => rc.screenFinishedPromise!),
      ...roomCtxs.flatMap((rc) => rc.students.map((st) => st.finishedPromise!)),
    ])
    const finishBroadcastMs = Math.round((performance.now() - finishStart) * 100) / 100

    // 6. Strict Database Integrity Audit (zero lost results, zero double scoring, discarded Q2 = 0 rows)
    const totalExpectedStudents = roomsCount * studentsPerRoom
    const rrCountRes = await db.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM round_results',
    )
    assert.equal(rrCountRes.rows[0]?.cnt, totalExpectedStudents)

    const mismatchRes = await db.query<{ cnt: number }>(`
      SELECT COUNT(*)::int AS cnt
      FROM participants p
      LEFT JOIN (
        SELECT participant_id, COALESCE(SUM(awarded_points), 0)::int AS sum_pts
        FROM round_results
        GROUP BY participant_id
      ) rr ON rr.participant_id = p.id
      WHERE p.total_score <> COALESCE(rr.sum_pts, 0) OR p.total_score <= 0
    `)
    assert.equal(mismatchRes.rows[0]?.cnt, 0)

    ackLatencies.sort((a, b) => a - b)
    transactionQueue.sort((a, b) => a - b)

    return {
      dbVersion,
      label: `${roomsCount}×${studentsPerRoom}`,
      rooms: roomsCount,
      studentsPerRoom,
      totalStudents: totalExpectedStudents,
      reconnectedStudents: reconnectedCount,
      ackP50Ms: percentile(ackLatencies, 50),
      ackP95Ms: percentile(ackLatencies, 95),
      ackP99Ms: percentile(ackLatencies, 99),
      ackMaxMs: Math.round((ackLatencies[ackLatencies.length - 1] ?? 0) * 100) / 100,
      projectorRevealMs: Math.round(maxProjectorRevealMs * 100) / 100,
      finishBroadcastMs,
      transactionQueueP95Ms: percentile(transactionQueue, 95),
      burstCpuMs: Math.round((cpuUsed.user + cpuUsed.system) / 1000),
      rssMiB,
      dbAuditPassed: true,
      durationMs: Math.round(performance.now() - tierStart),
    }
  } finally {
    for (const s of allSockets) {
      s.disconnect()
    }
    await app.close()
  }
}

console.log('Running HCM202 Real-Time Load Benchmarks (1x50, 1x250, 10x50)...')
const tiers: Array<[number, number]> = [
  [1, 50],
  [1, 250],
  [10, 50],
]

const results: TierResult[] = []
for (const [r, s] of tiers) {
  const res = await runTier(r, s)
  console.log(
    `[${res.label}] ack p50=${res.ackP50Ms}ms p95=${res.ackP95Ms}ms max=${res.ackMaxMs}ms | projector=${res.projectorRevealMs}ms | finish=${res.finishBroadcastMs}ms | DB audit=OK`,
  )
  console.log(
    `[${res.label}] transaction queue p95=${res.transactionQueueP95Ms}ms | burst CPU=${res.burstCpuMs}ms | RSS=${res.rssMiB}MiB`,
  )
  results.push(res)
}

const cpus = os.cpus()
const cpuModel = cpus[0]?.model?.trim() ?? 'Unknown CPU'
const totalRamGb = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10
const dbEngineLabel = results[0]?.dbVersion ?? 'Không xác định'

const reportMd = `# Báo cáo kiểm thử tải Real-time · HCM202 (Mốc F3)

## 1. Cấu hình môi trường đo thực tế

- **Hệ điều hành:** \`${os.platform()} ${os.release()} (${os.arch()})\`
- **CPU:** \`${cpuModel}\` (${cpus.length} luồng logic)
- **RAM hệ thống:** \`${totalRamGb} GB\`
- **Node.js:** \`${process.version}\`
- **Cơ sở dữ liệu:** \`${dbEngineLabel}\`
- **Lệnh tái lập:** \`npm run benchmark\` (tương đương \`node scripts/benchmark-load.ts\`)

## 2. Kịch bản thử tải (theo PLAN §8 & §11)

Ở mỗi nấc tải (\`1×50\`, \`1×250\`, \`10×50\` = 500 kết nối người chơi đồng thời + màn chiếu):
1. Khởi tạo phòng thật, kết nối WebSocket riêng cho từng sinh viên và màn chiếu.
2. Ngắt kết nối đột ngột **20% thiết bị** giữa câu hỏi và cho kết nối lại đồng bộ snapshot thành công.
3. Dồn lượt nộp trong hai giây cuối, đo độ trễ xác nhận cá nhân (\`player.answer\` ack) và thời gian cập nhật công bố tới màn chiếu.
4. Mở câu tiếp theo, cho 50% nộp bài tạm tính rồi giảng viên bấm **Kết thúc game sớm (\`finish\`)**, đo thời gian toàn bộ thiết bị online nhận trạng thái \`finished\`.
5. Đối chiếu trực tiếp cơ sở dữ liệu PostgreSQL: kiểm tra 0 mất lượt đã xác nhận, 0 cộng điểm hai lần, và vòng đang mở bị loại đồng bộ cho cả lớp.

## 3. Kết quả đo thực tế

| Nấc tải | Tổng SV | SV Reconnect (20%) | Ack p50 (ms) | Ack p95 (ms) *(Mục tiêu < 500ms)* | Ack p99 (ms) | Ack Max (ms) | Màn chiếu cập nhật (ms) *(Mục tiêu < 1000ms)* | Finish tới 100% online (ms) *(Mục tiêu < 2000ms)* | Đối chiếu DB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
${results
  .map(
    (r) =>
      `| **${r.label}** | ${r.totalStudents} | ${r.reconnectedStudents} | ${r.ackP50Ms} | **${r.ackP95Ms}** | ${r.ackP99Ms} | ${r.ackMaxMs} | **${r.projectorRevealMs}** | **${r.finishBroadcastMs}** | PASS |`,
  )
  .join('\n')}

## 4. Đánh giá kỹ thuật & Dự phòng mở rộng

| Nấc tải | Chờ vào giao dịch p95 (ms) | CPU tiến trình khi dồn lượt (ms) | RSS sau công bố (MiB) |
|---|---:|---:|---:|
${results.map((tier) => `| ${tier.label} | ${tier.transactionQueueP95Ms} | ${tier.burstCpuMs} | ${tier.rssMiB} |`).join('\n')}

- Số đo dùng WebSocket qua loopback. Server xác nhận lượt sau khi ghi giao dịch và phát công bố sau khi chốt điểm.
- Nghiệm thu qua Wi-Fi, 4G và PostgreSQL của trường cần chạy lại trên staging.
`

writeFileSync('docs/benchmark-report.md', reportMd, 'utf8')

for (const r of results) {
  assert.ok(r.ackP95Ms < 500, `[${r.label}] Expected p95 ack < 500ms, got ${r.ackP95Ms}ms`)
  assert.ok(
    r.projectorRevealMs < 1000,
    `[${r.label}] Expected projector reveal < 1000ms, got ${r.projectorRevealMs}ms`,
  )
  assert.ok(
    r.finishBroadcastMs < 2000,
    `[${r.label}] Expected finish broadcast < 2000ms, got ${r.finishBroadcastMs}ms`,
  )
}

console.log('All three load benchmark tiers passed targets and wrote docs/benchmark-report.md.')
