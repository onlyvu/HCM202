import React, { useCallback, useEffect, useState } from 'react'
import type {
  CommandAck,
  HostCommand,
  HostRoomSnapshot,
} from '../../../../../packages/contracts/index.ts'
import {
  apiFetch,
  createCommandId,
  HttpApiError,
  useRoomRealtime,
} from '../../realtime/client.ts'
import { globalServerClock } from '../../realtime/clock.ts'
import { QrCodeCard } from '../../ui/QrCodeCard.tsx'
import { AnswerGrid } from '../../ui/AnswerGrid.tsx'
import { TimerBar } from '../../ui/TimerBar.tsx'
import { RankList } from '../../ui/RankList.tsx'
import { ConnectionBanner } from '../../ui/ConnectionBanner.tsx'
import { RehearsalStudio } from './RehearsalStudio.tsx'

export function formatDurationClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// =============================================================================
// /admin Dashboard (Host Login, Create Room, Active/History Rooms & Rehearsal)
// =============================================================================

interface HostProfile {
  hostId: string
  username: string
  displayName: string
}

interface HostRoomListItem {
  roomId: string
  pin: string
  title: string
  phase: string
  isActive: boolean
  createdAt: number
  startedAt: number | null
  endedAt: number | null
  finishReason: string | null
  joinedCount: number
  competingCount: number
}

export interface HostAdminScreenProps {
  onOpenRoom: (roomId: string) => void
}

export function HostAdminScreen({ onOpenRoom }: HostAdminScreenProps) {
  const [host, setHost] = useState<HostProfile | null>(null)
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true)
  const [username, setUsername] = useState<string>('giangvien')
  const [password, setPassword] = useState<string>('')
  const [loginError, setLoginError] = useState<string>('')
  const [adminTab, setAdminTab] = useState<'rooms' | 'rehearsal'>('rooms')

  const [rooms, setRooms] = useState<HostRoomListItem[]>([])
  const [newTitle, setNewTitle] = useState<string>('Lớp HCM202 · Hành trình kết nối năm châu')
  const [newCapacity, setNewCapacity] = useState<number>(50)
  const [newDuration, setNewDuration] = useState<number>(15)
  const [creating, setCreating] = useState<boolean>(false)
  const [createError, setCreateError] = useState<string>('')

  const loadRooms = useCallback(async () => {
    try {
      const res = await apiFetch<{ ok: true; rooms: HostRoomListItem[] }>('/api/rooms')
      setRooms(res.rooms)
    } catch {
      // Ignore if logged out
    }
  }, [])

  useEffect(() => {
    apiFetch<{ ok: true; host: HostProfile }>('/api/auth/me')
      .then((res) => {
        setHost(res.host)
        void loadRooms()
      })
      .catch(() => setHost(null))
      .finally(() => setCheckingAuth(false))
  }, [loadRooms])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError('')
    try {
      const res = await apiFetch<{ ok: true; host: HostProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      setHost(res.host)
      await loadRooms()
    } catch (err) {
      setLoginError(err instanceof HttpApiError ? err.message : 'Đăng nhập không thành công.')
    }
  }

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setHost(null)
    setRooms([])
  }

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError('')
    setCreating(true)
    try {
      const res = await apiFetch<{ ok: true; roomId: string }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          capacity: newCapacity,
          questionDurationSec: newDuration,
        }),
      })
      onOpenRoom(res.roomId)
    } catch (err) {
      setCreateError(err instanceof HttpApiError ? err.message : 'Không thể tạo phòng.')
    } finally {
      setCreating(false)
    }
  }

  if (checkingAuth) {
    return (
      <main className="studio">
        <header>
          <strong>HCM202</strong>
          <span>Đang kiểm tra phiên giảng viên...</span>
        </header>
      </main>
    )
  }

  if (!host) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <span className="brand-star">★</span>
            <div>
              <b>HÀNH TRÌNH KẾT NỐI NĂM CHÂU</b>
              <small>ĐĂNG NHẬP BÀN ĐIỀU KHIỂN GIẢNG VIÊN</small>
            </div>
          </div>
        </header>
        <main>
          <section className="screen" style={{ maxWidth: 520, margin: '0 auto' }}>
            <div className="prep-card" style={{ padding: 28 }}>
              <span className="eyebrow">QUẢN TRỊ LỚP HỌC</span>
              <h2 style={{ margin: '8px 0 16px', color: 'var(--deep)', fontSize: 26 }}>
                Đăng nhập Giảng viên
              </h2>
              <form onSubmit={handleLogin}>
                <div className="player-form" style={{ gridTemplateColumns: '1fr', maxWidth: '100%' }}>
                  <label htmlFor="hostUsername">
                    TÀI KHOẢN GIẢNG VIÊN
                    <input
                      id="hostUsername"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                    />
                  </label>
                  <label htmlFor="hostPassword">
                    MẬT KHẨU
                    <input
                      id="hostPassword"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu giảng viên"
                      autoComplete="current-password"
                    />
                  </label>
                </div>
                <div className="form-error" role="alert">
                  {loginError}
                </div>
                <button id="hostLoginBtn" type="submit" className="primary-btn">
                  ĐĂNG NHẬP BÀN ĐIỀU KHIỂN <span>→</span>
                </button>
              </form>
            </div>
          </section>
        </main>
      </div>
    )
  }

  const activeRooms = rooms.filter((r) => r.isActive)
  const historyRooms = rooms.filter((r) => !r.isActive)

  return (
    <div className="studio">
      <header style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <strong>HCM202 · ADMIN</strong>
          <span>Xin chào, {host.displayName}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="ghost-btn"
            aria-pressed={adminTab === 'rooms'}
            onClick={() => setAdminTab('rooms')}
          >
            🎛️ Quản lý phòng học
          </button>
          <button
            type="button"
            className="ghost-btn"
            aria-pressed={adminTab === 'rehearsal'}
            onClick={() => setAdminTab('rehearsal')}
          >
            👁️ Xem bản diễn tập
          </button>
          <button type="button" className="ghost-btn" onClick={() => void handleLogout()}>
            Đăng xuất
          </button>
        </div>
      </header>

      {adminTab === 'rehearsal' ? (
        <RehearsalStudio />
      ) : (
        <div style={{ paddingTop: 24, display: 'grid', gap: 24 }}>
          {/* Create Room Form */}
          <section className="prep-card" style={{ padding: 24 }}>
            <span className="eyebrow">KHỞI TẠO BUỔI DẠY MỚI</span>
            <h2 style={{ margin: '6px 0 14px', color: 'var(--deep)' }}>Tạo phòng trực tuyến</h2>
            <form onSubmit={handleCreateRoom}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 14,
                  marginBottom: 14,
                }}
              >
                <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 800 }}>
                  TÊN BUỔI HỌC
                  <input
                    id="createRoomTitle"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    maxLength={80}
                    style={{
                      padding: 11,
                      borderRadius: 7,
                      border: '1px solid #eadfce',
                      fontFamily: 'inherit',
                    }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 800 }}>
                  BỘ NỘI DUNG
                  <input
                    value="hcm202-v1 (15 câu · 5 chặng · 3 minigame)"
                    disabled
                    style={{
                      padding: 11,
                      borderRadius: 7,
                      border: '1px solid #eadfce',
                      background: '#f5f0e6',
                      fontFamily: 'inherit',
                    }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 800 }}>
                  SỨC CHỨA TỐI ĐA
                  <input
                    id="createRoomCapacity"
                    type="number"
                    min={1}
                    max={500}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    style={{
                      padding: 11,
                      borderRadius: 7,
                      border: '1px solid #eadfce',
                      fontFamily: 'inherit',
                    }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 800 }}>
                  THỜI LƯỢNG MỖI CÂU (GIÂY)
                  <input
                    id="createRoomDuration"
                    type="number"
                    min={5}
                    max={120}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    style={{
                      padding: 11,
                      borderRadius: 7,
                      border: '1px solid #eadfce',
                      fontFamily: 'inherit',
                    }}
                  />
                </label>
              </div>
              {createError && <div className="form-error">{createError}</div>}
              <button
                id="createRoomBtn"
                type="submit"
                className="primary-btn"
                disabled={creating}
              >
                {creating ? 'ĐANG TẠO PHÒNG...' : '＋ TẠO PHÒNG & MỞ SẢNH'} <span>→</span>
              </button>
            </form>
          </section>

          {/* Active Rooms */}
          <section className="prep-card">
            <h3>🟢 Phòng đang điều khiển ({activeRooms.length})</h3>
            {activeRooms.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>Hiện chưa có phòng nào đang mở.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {activeRooms.map((r) => (
                  <div
                    key={r.roomId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      padding: 14,
                      background: '#fffaf0',
                      border: '1px solid #dfcda9',
                      borderRadius: 10,
                    }}
                  >
                    <div>
                      <b style={{ color: 'var(--deep)', fontSize: 16 }}>
                        PIN {r.pin} · {r.title}
                      </b>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                        Pha hiện tại: <b>{r.phase}</b> · Đã tham gia: {r.joinedCount}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => onOpenRoom(r.roomId)}
                    >
                      Mở bàn điều khiển →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Session History */}
          <section className="prep-card">
            <h3>🗂️ Lịch sử các buổi đã kết thúc ({historyRooms.length})</h3>
            {historyRooms.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>Chưa có buổi học nào trong lịch sử.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {historyRooms.map((r) => (
                  <div
                    key={r.roomId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      padding: 12,
                      border: '1px solid #eadfce',
                      borderRadius: 10,
                    }}
                  >
                    <div>
                      <b>
                        {r.title} (PIN cũ: {r.pin})
                      </b>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                        {new Date(r.createdAt).toLocaleString('vi-VN')} · Sĩ số dự thi:{' '}
                        {r.competingCount || r.joinedCount} ·{' '}
                        {r.finishReason === 'host_early' ? 'Kết thúc sớm' : 'Hoàn thành'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <a
                        href={`/api/rooms/${encodeURIComponent(r.roomId)}/export.csv`}
                        className="ghost-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        ⬇ Tải CSV
                      </a>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => onOpenRoom(r.roomId)}
                      >
                        Xem báo cáo →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

// =============================================================================
// /host/:roomId 3-Zone Live Classroom Control Console (C2, C4, F1)
// =============================================================================

export interface HostRoomConsoleProps {
  roomId: string
  onBackToAdmin: () => void
}

export function HostRoomConsole({ roomId, onBackToAdmin }: HostRoomConsoleProps) {
  const {
    snapshot,
    setSnapshot,
    connectionState,
    errorMessage,
    refreshSnapshot,
  } = useRoomRealtime<HostRoomSnapshot>({
    role: 'host',
    roomId,
  })

  const [nowTick, setNowTick] = useState<number>(() => globalServerClock.now())
  const [copiedLink, setCopiedLink] = useState<boolean>(false)
  const [showOnlinePopover, setShowOnlinePopover] = useState<boolean>(false)
  const [showFinishModal, setShowFinishModal] = useState<boolean>(false)
  const [recoveryModal, setRecoveryModal] = useState<{
    displayName: string
    mssv: string
    code: string
  } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [cmdFeedback, setCmdFeedback] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(globalServerClock.now()), 500)
    return () => window.clearInterval(id)
  }, [])

  const sendHostCommand = async (
    action: HostCommand['action'],
    targetParticipantId?: string,
  ) => {
    if (!snapshot || busyAction) return
    setBusyAction(action)
    setCmdFeedback(null)
    try {
      const res = await apiFetch<{
        ok: boolean
        ack: CommandAck
        snapshot: HostRoomSnapshot
      }>(`/api/rooms/${encodeURIComponent(roomId)}/command`, {
        method: 'POST',
        body: JSON.stringify({
          commandId: createCommandId(`host-${action}`),
          expectedVersion: snapshot.roomVersion,
          action,
          targetParticipantId,
        }),
      })
      setSnapshot(res.snapshot)
      if (!res.ack.ok && res.ack.message) {
        setCmdFeedback(res.ack.message)
      }
    } catch (err) {
      if (err instanceof HttpApiError) {
        setCmdFeedback(err.message)
        await refreshSnapshot()
      }
    } finally {
      setBusyAction(null)
    }
  }

  const handleCopyJoinUrl = async () => {
    if (!snapshot) return
    try {
      await navigator.clipboard.writeText(snapshot.joinUrl)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      setCmdFeedback(`Link tham gia: ${snapshot.joinUrl}`)
    }
  }

  const handleGenerateRecoveryCode = async (
    participantId: string,
    displayName: string,
    mssv: string,
  ) => {
    try {
      const res = await apiFetch<{ ok: true; recoveryCode: string }>(
        `/api/rooms/${encodeURIComponent(roomId)}/recovery-code`,
        {
          method: 'POST',
          body: JSON.stringify({ participantId }),
        },
      )
      setRecoveryModal({ displayName, mssv, code: res.recoveryCode })
    } catch (err) {
      setCmdFeedback(err instanceof HttpApiError ? err.message : 'Không tạo được mã khôi phục.')
    }
  }

  if (!snapshot) {
    return (
      <div className="app-shell">
        <ConnectionBanner
          state={connectionState}
          errorMessage={errorMessage}
          onRetry={() => void refreshSnapshot()}
        />
        <main className="screen complete-screen">
          <p style={{ fontWeight: 700 }}>
            {errorMessage ?? 'Đang tải bàn điều khiển phòng học...'}
          </p>
          <button type="button" className="ghost-btn" onClick={onBackToAdmin}>
            ← Về trang Quản trị (/admin)
          </button>
        </main>
      </div>
    )
  }

  const endRef = snapshot.endedAt ?? nowTick
  const sessionElapsedMs = Math.max(0, endRef - snapshot.createdAt)
  const playElapsedMs = snapshot.startedAt ? Math.max(0, endRef - snapshot.startedAt) : 0

  const disconnectedPlayers = snapshot.participants.filter(
    (p) => !p.kicked && !p.online && (snapshot.phase === 'lobby' || p.isCompeting),
  )

  // Determine Primary Phase Action CTA (Zone 3)
  let primaryActionLabel: string | null = null
  let primaryActionDisabled = Boolean(busyAction)
  if (snapshot.phase === 'lobby') {
    primaryActionLabel = `BẮT ĐẦU TRẬN ĐẤU (${snapshot.progress.joined} SINH VIÊN) →`
    primaryActionDisabled = primaryActionDisabled || snapshot.progress.joined < 1
  } else if (snapshot.phase === 'countdown') {
    primaryActionLabel = 'VÀO NGAY CHẶNG 1 →'
  } else if (snapshot.phase === 'stage') {
    if (snapshot.stageMode === 'intro') {
      primaryActionLabel = `MỞ CÂU HỎI ĐẦU TIÊN · CHẶNG ${snapshot.currentStageIndex + 1} →`
    } else {
      const hasMinigameNext =
        snapshot.currentStageIndex === 0 ||
        snapshot.currentStageIndex === 2 ||
        snapshot.currentStageIndex === 4
      primaryActionLabel = hasMinigameNext
        ? 'MỞ MINIGAME TRANH TOP →'
        : `SANG CHẶNG ${snapshot.currentStageIndex + 2}/5 →`
    }
  } else if (snapshot.phase === 'reveal') {
    if (snapshot.revealedRound?.kind === 'bamboo') {
      primaryActionLabel = '🏆 CÔNG BỐ BỤC TRAO GIẢI CHUNG CUỘC →'
    } else if (
      snapshot.revealedRound?.kind === 'question' &&
      snapshot.revealedRound.questionInStage === 2
    ) {
      primaryActionLabel = `TỔNG KẾT CHẶNG ${snapshot.revealedRound.stageIndex + 1} & TRAO HUY HIỆU →`
    } else if (snapshot.revealedRound?.kind === 'question') {
      primaryActionLabel = `MỞ CÂU TIẾP THEO (CÂU ${snapshot.revealedRound.questionInStage + 2}/3) →`
    } else {
      primaryActionLabel = `TIẾP TỤC SANG CHẶNG ${snapshot.currentStageIndex + 2}/5 →`
    }
  }

  return (
    <div className="app-shell host-console-shell">
      {/* ZONE 1: Sticky Always-Visible Classroom Status Bar & Distinct End Game Button */}
      <header className="host-status-bar" data-testid="host-status-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="ghost-btn" onClick={onBackToAdmin}>
            ← Admin
          </button>
          <strong style={{ color: 'var(--deep)', fontSize: 14 }}>
            PIN {snapshot.pin}
          </strong>
          <span className="status-pill">Phiên {formatDurationClock(sessionElapsedMs)}</span>
          <span className="status-pill">Đã chơi {formatDurationClock(playElapsedMs)}</span>
          <span className="status-pill">
            Đã tham gia: <b>{snapshot.progress.joined}</b>/{snapshot.capacity}
          </span>
          {snapshot.startedAt !== null && (
            <span className="status-pill">
              Dự thi: <b>{snapshot.progress.competing}</b>
            </span>
          )}
          <button
            type="button"
            className="status-pill clickable-pill"
            data-testid="host-online-btn"
            onClick={() => setShowOnlinePopover((v) => !v)}
          >
            🟢 Online: <b>{snapshot.progress.online}</b>
            {disconnectedPlayers.length > 0 ? ` (⚠ ${disconnectedPlayers.length} mất kết nối)` : ''}
          </button>
          <span className="status-pill">
            Chặng {snapshot.currentStageIndex + 1}/5 · Câu chốt {snapshot.committedQuizCount}/15
          </span>
          {(snapshot.phase === 'question' || snapshot.phase === 'minigame') && (
            <span className="status-pill">
              Hoàn tất vòng: <b>{snapshot.progress.completedRound}</b>/{snapshot.progress.competing}
              {snapshot.progress.retryingRound > 0
                ? ` · Thử lại: ${snapshot.progress.retryingRound}`
                : ''}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <a
            href={snapshot.screenUrl}
            target="_blank"
            rel="noreferrer"
            className="ghost-btn"
            data-testid="open-projector-link"
            style={{ textDecoration: 'none', fontWeight: 800 }}
          >
            🖥️ Mở Màn Chiếu
          </a>

          {snapshot.phase !== 'finished' && (
            <button
              id="hostFinishBtn"
              type="button"
              className="danger-finish-btn"
              onClick={() => setShowFinishModal(true)}
            >
              ⏹ Kết thúc game
            </button>
          )}
        </div>
      </header>

      <ConnectionBanner
        state={connectionState}
        errorMessage={errorMessage ?? cmdFeedback}
        onRetry={() => void refreshSnapshot()}
      />

      {showOnlinePopover && (
        <div
          data-testid="disconnected-popover"
          style={{
            background: '#fffdf8',
            borderBottom: '2px solid #dfcda9',
            padding: '12px 5.5%',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b>
              Trạng thái kết nối sinh viên ({snapshot.progress.online} online /{' '}
              {disconnectedPlayers.length} mất kết nối)
            </b>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setShowOnlinePopover(false)}
            >
              Đóng
            </button>
          </div>
          {disconnectedPlayers.length === 0 ? (
            <p style={{ margin: '6px 0 0', color: 'var(--green)', fontWeight: 700 }}>
              ✓ Toàn bộ sinh viên trong phòng đang kết nối ổn định.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {disconnectedPlayers.map((p) => (
                <span
                  key={p.participantId}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 6,
                    background: '#fff0ed',
                    border: '1px solid #c85a4c',
                    color: '#9d3029',
                    fontWeight: 700,
                  }}
                >
                  {p.displayName} ({p.mssv}) · mất tín hiệu {p.disconnectedSeconds ?? 0}s
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ZONE 2: Current Phase Content & Classroom Roster */}
      <main className="host-main-zone">
        {snapshot.phase === 'lobby' && (
          <div className="prep-grid" style={{ alignItems: 'start' }}>
            <div className="prep-card">
              <span className="eyebrow">SẢNH PHÒNG HỌC · ĐÓN SINH VIÊN VÀO LỚP</span>
              <h2 style={{ margin: '6px 0 12px', color: 'var(--deep)', fontSize: 32 }}>
                PIN: <span data-testid="host-pin">{snapshot.pin}</span>
              </h2>
              <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'center' }}>
                <QrCodeCard url={snapshot.joinUrl} pin={snapshot.pin} size={200} />
              </div>

              <div
                style={{
                  padding: 10,
                  background: '#f5f0e6',
                  borderRadius: 8,
                  fontSize: 12,
                  wordBreak: 'break-all',
                  marginBottom: 12,
                }}
              >
                {snapshot.joinUrl}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="primary-btn"
                  style={{ padding: '11px 15px' }}
                  onClick={() => void handleCopyJoinUrl()}
                >
                  {copiedLink ? '✓ ĐÃ SAO CHÉP LINK!' : '📋 SAO CHÉP LINK THAM GIA'}
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void sendHostCommand(snapshot.lobbyLocked ? 'unlock_lobby' : 'lock_lobby')
                  }
                >
                  {snapshot.lobbyLocked ? '🔓 Mở khóa sảnh' : '🔒 Khóa sảnh'}
                </button>
              </div>
            </div>

            <div className="prep-card">
              <h3>
                👥 Danh sách sinh viên đã vào ({snapshot.progress.joined}/{snapshot.capacity}
                {snapshot.progress.kicked > 0 ? ` · Đã loại: ${snapshot.progress.kicked}` : ''})
              </h3>
              <div className="host-roster-scroll" data-testid="host-roster-scroll">
                {snapshot.participants.length === 0 ? (
                  <p style={{ color: 'var(--muted)' }}>
                    Chưa có sinh viên nào vào sảnh. Hãy mở tab Màn Chiếu để cả lớp quét QR!
                  </p>
                ) : (
                  <table className="host-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>MSSV</th>
                        <th>Họ và tên</th>
                        <th>Kết nối</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.participants.map((p) => (
                        <tr key={p.participantId} style={{ opacity: p.kicked ? 0.45 : 1 }}>
                          <td>{p.joinOrder}</td>
                          <td>
                            <b>{p.mssv}</b>
                          </td>
                          <td>{p.displayName}</td>
                          <td>
                            {p.kicked
                              ? 'Đã loại'
                              : p.online
                                ? '🟢 Online'
                                : '⚪ Chờ socket'}
                          </td>
                          <td>
                            {!p.kicked && (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="ghost-btn"
                                  style={{ padding: '5px 8px' }}
                                  onClick={() =>
                                    void handleGenerateRecoveryCode(
                                      p.participantId,
                                      p.displayName,
                                      p.mssv,
                                    )
                                  }
                                >
                                  🔑 Đổi máy
                                </button>
                                <button
                                  type="button"
                                  className="ghost-btn"
                                  style={{ padding: '5px 8px', color: '#9d3029' }}
                                  onClick={() => void sendHostCommand('kick', p.participantId)}
                                >
                                  ✕ Loại
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {(snapshot.phase === 'countdown' ||
          snapshot.phase === 'stage' ||
          snapshot.phase === 'question' ||
          snapshot.phase === 'minigame' ||
          snapshot.phase === 'reveal') && (
          <div className="prep-grid" style={{ alignItems: 'start' }}>
            <div className="question-panel" style={{ padding: 24 }}>
              {snapshot.phase === 'countdown' && (
                <div>
                  <span className="eyebrow">ĐẾM NGƯỢC BẮT ĐẦU</span>
                  <h2>Màn chiếu đang đếm ngược 3 – 2 – 1...</h2>
                  <p>Hệ thống sẽ tự động mở giới thiệu Chặng 1 sau 3 giây.</p>
                </div>
              )}

              {snapshot.phase === 'stage' && (
                <div>
                  <span className="eyebrow">
                    {snapshot.stageMode === 'milestone'
                      ? `TỔNG KẾT CHẶNG ${snapshot.currentStageIndex + 1}/5`
                      : `GIỚI THIỆU CHẶNG ${snapshot.currentStageIndex + 1}/5`}
                  </span>
                  <h2>
                    {snapshot.stages[snapshot.currentStageIndex]?.emoji}{' '}
                    {snapshot.stages[snapshot.currentStageIndex]?.name} —{' '}
                    {snapshot.stages[snapshot.currentStageIndex]?.title}
                  </h2>
                  <p>{snapshot.stages[snapshot.currentStageIndex]?.desc}</p>
                  {snapshot.stageMode === 'milestone' && (
                    <div style={{ marginTop: 14 }}>
                      <h4>Top 5 hiện tại</h4>
                      <RankList entries={snapshot.top5} />
                    </div>
                  )}
                </div>
              )}

              {snapshot.phase === 'question' && snapshot.activeRound?.kind === 'question' && (
                <div>
                  <span className="eyebrow">
                    ĐANG MỞ CÂU HỎI · CÂU {snapshot.activeRound.globalQuestionIndex + 1}/15
                  </span>
                  <TimerBar
                    deadlineMs={snapshot.activeRound.deadline}
                    durationMs={snapshot.activeRound.durationMs}
                  />
                  <h2 style={{ fontSize: 20 }}>{snapshot.activeRound.prompt}</h2>
                  <AnswerGrid options={snapshot.activeRound.options} readOnly />
                  <p style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
                    Vòng sẽ tự động chốt khi hết giờ hoặc khi đủ {snapshot.progress.competing}/
                    {snapshot.progress.competing} sinh viên trả lời đúng.
                  </p>
                </div>
              )}

              {snapshot.phase === 'minigame' &&
                snapshot.activeRound &&
                snapshot.activeRound.kind !== 'question' && (
                <div>
                  <span className="eyebrow">ĐANG CHẠY MINIGAME TRANH TOP</span>
                  <TimerBar
                    deadlineMs={snapshot.activeRound.deadline}
                    durationMs={snapshot.activeRound.durationMs}
                  />
                  <h2>{snapshot.activeRound.title}</h2>
                  {snapshot.activeRound.kind === 'bamboo' && !snapshot.bambooRanked && (
                    <p>Vòng luyện tập · Tổng điểm thi đấu giữ nguyên.</p>
                  )}
                  <p>
                    {snapshot.activeRound.kind === 'bamboo'
                      ? `Đã hoàn thành 6 đốt tre: ${snapshot.progress.completedBambooTrees}/${snapshot.progress.competing} sinh viên.`
                      : `Đã nộp bài: ${snapshot.progress.completedRound}/${snapshot.progress.competing} sinh viên.`}
                  </p>
                </div>
              )}

              {snapshot.phase === 'reveal' && snapshot.revealedRound && (
                <div>
                  <span className="eyebrow">ĐÃ CHỐT ĐIỂM VÒNG · DỪNG THẢO LUẬN LỚP</span>
                  {snapshot.revealedRound.kind === 'question' && (
                    <>
                      <h2 style={{ fontSize: 20 }}>{snapshot.revealedRound.prompt}</h2>
                      <AnswerGrid
                        options={snapshot.revealedRound.options}
                        correctIndex={snapshot.revealedRound.correctIndex}
                        firstChoiceCounts={snapshot.revealedRound.firstChoiceCounts}
                        totalCompeting={snapshot.progress.competing}
                        readOnly
                      />
                      <div className="feedback">
                        <strong>
                          ✓ Đúng: {snapshot.revealedRound.correctCount}/
                          {snapshot.progress.competing} (Thử lại:{' '}
                          {snapshot.revealedRound.retryCorrectCount} · Hết giờ:{' '}
                          {snapshot.revealedRound.timeoutCount})
                        </strong>
                        {snapshot.revealedRound.explanation}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'pairs' && (
                    <>
                      <h2>{snapshot.revealedRound.title}</h2>
                      <div className="feedback">
                        <strong>
                          Ghép đúng cả 4 cặp: {snapshot.revealedRound.perfectCount}/
                          {snapshot.progress.competing} sinh viên
                        </strong>
                        {snapshot.revealedRound.highlightNote}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'council' && (
                    <>
                      <h2>{snapshot.revealedRound.title}</h2>
                      <div className="feedback">
                        <strong>
                          Đạt 100 điểm: {snapshot.revealedRound.fullScoreCount} · Đạt 60 điểm:{' '}
                          {snapshot.revealedRound.actionOnlyCount}
                        </strong>
                        {snapshot.revealedRound.explanation}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'bamboo' && (
                    <>
                      <h2>🎋 Đã chốt vòng Trồng tre hòa bình</h2>
                      <div className="feedback">
                        <strong>
                          Cây tre hoàn thành: {snapshot.revealedRound.completedTreesCount}/
                          {snapshot.progress.competing} · Điểm kỹ thuật TB:{' '}
                          {snapshot.revealedRound.averageTechPoints}/600
                        </strong>
                        Bấm nút bên dưới để công bố Bục trao giải trên máy chiếu và xuất chứng nhận
                        cho sinh viên!
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="prep-card">
              <h3>📋 Giám sát lớp trực tiếp ({snapshot.progress.competing} dự thi)</h3>
              <div className="host-roster-scroll">
                <table className="host-table">
                  <thead>
                    <tr>
                      <th>Hạng</th>
                      <th>MSSV</th>
                      <th>Họ tên</th>
                      <th>Vòng này</th>
                      <th>Điểm</th>
                      <th>Hỗ trợ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.participants
                      .filter((p) => p.isCompeting && !p.kicked)
                      .map((p) => (
                        <tr key={p.participantId}>
                          <td>{p.rank > 0 ? `#${p.rank}` : '-'}</td>
                          <td>
                            <b>{p.mssv}</b>
                          </td>
                          <td>
                            {p.online ? '🟢' : '🔴'} {p.displayName}
                          </td>
                          <td>
                            {p.roundState === 'completed'
                              ? '✓ Xong'
                              : p.roundState === 'retrying'
                                ? '↻ Thử lại'
                                : p.roundState === 'timeout'
                                  ? '⏰ Hết giờ'
                                  : '… Đang làm'}
                          </td>
                          <td>
                            <b>{p.totalScore}</b>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="ghost-btn"
                              style={{ padding: '4px 8px' }}
                              onClick={() =>
                                void handleGenerateRecoveryCode(
                                  p.participantId,
                                  p.displayName,
                                  p.mssv,
                                )
                              }
                            >
                              🔑 Mã đổi máy
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* FINISHED SESSION REPORT & CSV EXPORT */}
        {snapshot.phase === 'finished' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="prep-card" style={{ padding: 24 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 14,
                }}
              >
                <div>
                  <span className="eyebrow">
                    BÁO CÁO KẾT THÚC BUỔI DẠY ·{' '}
                    {snapshot.finishReason === 'host_early'
                      ? 'KẾT THÚC SỚM (KẾT QUẢ MỘT PHẦN)'
                      : 'HOÀN THÀNH TRỌN VẸN'}
                  </span>
                  <h2 style={{ margin: '6px 0', color: 'var(--deep)' }}>{snapshot.title}</h2>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Bắt đầu:{' '}
                    {snapshot.startedAt
                      ? new Date(snapshot.startedAt).toLocaleTimeString('vi-VN')
                      : 'Chưa bắt đầu'}{' '}
                    · Kết thúc:{' '}
                    {snapshot.endedAt
                      ? new Date(snapshot.endedAt).toLocaleTimeString('vi-VN')
                      : '-'}{' '}
                    · Đã chốt {snapshot.committedRoundCount} vòng ({snapshot.committedQuizCount}/15
                    câu quiz)
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <a
                    id="downloadCsvBtn"
                    href={`/api/rooms/${encodeURIComponent(roomId)}/export.csv`}
                    className="primary-btn"
                    style={{ textDecoration: 'none' }}
                  >
                    ⬇ TẢI BÁO CÁO CSV (UTF-8)
                  </a>
                  <button type="button" className="ghost-btn" onClick={onBackToAdmin}>
                    ＋ Tạo phòng mới (chơi lại)
                  </button>
                </div>
              </div>
            </div>

            <div className="prep-card">
              <h3>📊 Bảng kết quả chi tiết toàn lớp (có MSSV)</h3>
              {!snapshot.bambooRanked && <p>Trồng tre sử dụng điểm kỹ thuật trong chế độ luyện tập.</p>}
              <div className="host-roster-scroll" style={{ maxHeight: 480 }}>
                <table className="host-table">
                  <thead>
                    <tr>
                      <th>Hạng</th>
                      <th>MSSV</th>
                      <th>Họ và tên</th>
                      <th>Quiz</th>
                      <th>Ghép nhịp</th>
                      <th>Bàn tròn</th>
                      <th>Tre (KT / Quy đổi)</th>
                      <th>Tổng điểm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.participants
                      .filter((p) => !p.kicked)
                      .map((p) => (
                        <tr key={p.participantId}>
                          <td>
                            <b>{snapshot.committedRoundCount > 0 && p.rank > 0 ? `#${p.rank}` : '-'}</b>
                          </td>
                          <td>
                            <b>{p.mssv}</b>
                          </td>
                          <td>{p.displayName}</td>
                          <td>{p.quizScore}</td>
                          <td>{p.pairsScore}</td>
                          <td>{p.councilScore}</td>
                          <td>
                            {p.bambooTechScore} / <b>{p.bambooScore}</b>
                          </td>
                          <td style={{ color: 'var(--red)', fontWeight: 900 }}>{p.totalScore}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {snapshot.roundReports.length > 0 && (
              <div className="prep-card">
                <h3>📈 Thống kê theo từng vòng đã chốt ({snapshot.roundReports.length})</h3>
                <div className="host-roster-scroll" style={{ maxHeight: 320 }}>
                  <table className="host-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Vòng thi</th>
                        <th>Hoàn tất</th>
                        <th>Đúng / Tối đa</th>
                        <th>Thử lại đúng</th>
                        <th>Hết giờ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.roundReports.map((rr) => (
                        <tr key={rr.roundId}>
                          <td>{rr.roundNo}</td>
                          <td>{rr.title}</td>
                          <td>{rr.completedCount}</td>
                          <td>{rr.correctOrFullCount}</td>
                          <td>{rr.retryCount}</td>
                          <td>{rr.timeoutCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ZONE 3: Fixed Bottom Phase Control Action Bar */}
      {snapshot.phase !== 'finished' && (
        <div className="host-action-bar" data-testid="host-action-bar">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>
            {snapshot.phase === 'question' || snapshot.phase === 'minigame'
              ? '⏳ Vòng đang mở — tự động đóng khi hết giờ hoặc khi cả lớp hoàn tất.'
              : 'Sẵn sàng chuyển sang bước tiếp theo theo nhịp giảng dạy của bạn.'}
          </div>
          {primaryActionLabel && (
            <button
              id="hostPrimaryActionBtn"
              type="button"
              className="primary-btn"
              disabled={primaryActionDisabled}
              onClick={() =>
                void sendHostCommand(snapshot.phase === 'lobby' ? 'start' : 'next')
              }
            >
              {primaryActionLabel}
            </button>
          )}
        </div>
      )}

      {/* Early Finish Confirmation Modal per PLAN §9 & C4 */}
      {showFinishModal && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Xác nhận kết thúc sớm">
          <div className="modal-card" style={{ maxWidth: 480 }}>
            <span className="eyebrow" style={{ color: 'var(--red)' }}>
              XÁC NHẬN KẾT THÚC TRẬN ĐẤU
            </span>
            <h2>Kết thúc phiên học ngay bây giờ?</h2>
            <p style={{ fontWeight: 700 }}>
              {!snapshot.earlyFinishScope.hasAnyCommittedRound
                ? 'Chưa có vòng nào được chốt điểm. Nếu kết thúc ngay, hệ thống chỉ xuất danh sách điểm danh tham gia và thời gian phiên (bỏ trao hạng).'
                : `Đã chốt ${snapshot.earlyFinishScope.committedQuizCount}/15 câu quiz và ${snapshot.earlyFinishScope.committedMinigameCount}/3 minigame.`}
            </p>
            {snapshot.earlyFinishScope.discardingOpenRoundTitle && (
              <p
                style={{
                  background: '#fff0ed',
                  border: '1px solid #c85a4c',
                  borderRadius: 8,
                  padding: 10,
                  color: '#9d3029',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                ⚠ Vòng đang mở ({snapshot.earlyFinishScope.discardingOpenRoundTitle}) sẽ bị hủy bỏ
                cho toàn lớp (kể cả các bạn vừa bấm nộp tạm tính).
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setShowFinishModal(false)}
              >
                Hủy, tiếp tục dạy
              </button>
              <button
                id="confirmFinishBtn"
                type="button"
                className="primary-btn"
                onClick={() => {
                  setShowFinishModal(false)
                  void sendHostCommand('finish')
                }}
              >
                XÁC NHẬN KẾT THÚC &amp; MỞ KẾT QUẢ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-Time Device Recovery Code Modal */}
      {recoveryModal && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Mã khôi phục thiết bị">
          <div className="modal-card">
            <span className="eyebrow">HỖ TRỢ ĐỔI ĐIỆN THOẠI (DÙNG 1 LẦN)</span>
            <h2>{recoveryModal.displayName}</h2>
            <p>MSSV: {recoveryModal.mssv}</p>
            <div
              data-testid="issued-recovery-code"
              style={{
                fontSize: 34,
                fontWeight: 900,
                letterSpacing: 4,
                color: 'var(--red)',
                background: '#fff3d6',
                padding: '12px 18px',
                borderRadius: 10,
                margin: '12px 0',
              }}
            >
              {recoveryModal.code}
            </div>
            <p style={{ fontSize: 12.5 }}>
              Đọc mã này cho sinh viên nhập vào ô <b>Mã khôi phục đổi thiết bị</b> tại trang{' '}
              <code>/join</code> (hiệu lực 10 phút, tự hủy ngay sau 1 lần dùng).
            </p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => setRecoveryModal(null)}
            >
              Đã xong
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
