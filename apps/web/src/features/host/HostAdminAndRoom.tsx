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
import { GameIcon, StageBadge } from '../../ui/GameIcons.tsx'
import { MinigameBriefingCard } from '../../ui/MinigameBriefingCard.tsx'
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
  const [username, setUsername] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [loginError, setLoginError] = useState<string>('')
  const [adminTab, setAdminTab] = useState<'rooms' | 'rehearsal'>('rooms')

  const [rooms, setRooms] = useState<HostRoomListItem[]>([])
  const [newTitle, setNewTitle] = useState<string>('Lớp HCM202 · Hành trình kết nối năm châu')
  const [newCapacity, setNewCapacity] = useState<number>(50)
  const [newDuration, setNewDuration] = useState<number>(25)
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
          <span>Đang kiểm tra phiên quản trị viên...</span>
        </header>
      </main>
    )
  }

  if (!host) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <span className="brand-medallion" aria-hidden="true">
              <GameIcon name="star" size={18} />
            </span>
            <div>
              <b>HÀNH TRÌNH KẾT NỐI NĂM CHÂU</b>
              <small>ĐĂNG NHẬP BÀN ĐIỀU KHIỂN QUẢN TRỊ VIÊN</small>
            </div>
          </div>
        </header>
        <main>
          <section className="screen admin-login-shell">
            <div className="admin-login-card">
              <div className="admin-login-header">
                <img src="/assets/ambassador.svg" alt="" className="admin-login-avatar" />
                <div>
                  <span className="eyebrow">QUẢN TRỊ LỚP HỌC · HCM202</span>
                  <h2 style={{ margin: '4px 0 0', color: 'var(--deep)', fontSize: 24 }}>
                    Đăng nhập quản trị viên
                  </h2>
                </div>
              </div>
              <form onSubmit={handleLogin}>
                <div className="player-form" style={{ gridTemplateColumns: '1fr', maxWidth: '100%' }}>
                  <label htmlFor="hostUsername">
                    TÀI KHOẢN QUẢN TRỊ VIÊN
                    <input
                      id="hostUsername"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Nhập tài khoản quản trị viên"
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
                      placeholder="Nhập mật khẩu"
                      autoComplete="current-password"
                    />
                  </label>
                </div>
                <div className="form-error" role="alert">
                  {loginError}
                </div>
                <button
                  id="hostLoginBtn"
                  type="submit"
                  className="primary-btn"
                  style={{ width: '100%' }}
                >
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

  const formatPhaseBadge = (phase: string) => {
    if (phase === 'lobby') return { label: 'Sảnh chờ', cls: 'ui-pill-gold' }
    if (phase === 'finished') return { label: 'Đã kết thúc', cls: 'ui-pill-neutral' }
    return { label: 'Đang diễn ra', cls: 'ui-pill-green' }
  }

  return (
    <div className="studio">
      <header>
        <div className="studio-brand">
          <span className="brand-medallion" aria-hidden="true">
            <GameIcon name="star" size={18} />
          </span>
          <div>
            <strong style={{ display: 'block', lineHeight: 1.2 }}>HCM202 · QUẢN TRỊ</strong>
            <span>Xin chào, {host.displayName}</span>
          </div>
        </div>
        <div className="studio-header-actions">
          <button
            type="button"
            className="ghost-btn"
            aria-pressed={adminTab === 'rooms'}
            style={
              adminTab === 'rooms'
                ? { background: 'var(--deep)', color: '#fff', borderColor: 'var(--deep)' }
                : undefined
            }
            onClick={() => setAdminTab('rooms')}
          >
            <GameIcon name="console" size={15} />
            Quản lý phòng học
          </button>
          <button
            type="button"
            className="ghost-btn"
            aria-pressed={adminTab === 'rehearsal'}
            style={
              adminTab === 'rehearsal'
                ? { background: 'var(--deep)', color: '#fff', borderColor: 'var(--deep)' }
                : undefined
            }
            onClick={() => setAdminTab('rehearsal')}
          >
            <GameIcon name="eye" size={15} />
            Xem bản diễn tập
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
          <section className="admin-panel" style={{ marginBottom: 0 }}>
            <span className="eyebrow">KHỞI TẠO PHÒNG HỌC MỚI</span>
            <h2 style={{ margin: '6px 0 16px', color: 'var(--deep)', fontSize: 24 }}>
              Tạo phòng trực tuyến
            </h2>
            <form onSubmit={handleCreateRoom}>
              <div className="admin-create-grid" style={{ marginBottom: 16 }}>
                <label>
                  <span className="ui-label">TÊN PHÒNG HỌC</span>
                  <input
                    id="createRoomTitle"
                    className="ui-input"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    maxLength={80}
                  />
                </label>
                <label>
                  <span className="ui-label">BỘ NỘI DUNG</span>
                  <input
                    className="ui-input"
                    value="hcm202-v2 (15 câu · 5 chặng · 4 minigame)"
                    disabled
                    style={{ background: 'var(--surface-tint)', color: 'var(--muted)' }}
                  />
                </label>
                <label>
                  <span className="ui-label">SỨC CHỨA</span>
                  <input
                    id="createRoomCapacity"
                    className="ui-input"
                    type="number"
                    min={1}
                    max={500}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span className="ui-label">GIÂY / CÂU</span>
                  <input
                    id="createRoomDuration"
                    className="ui-input"
                    type="number"
                    min={5}
                    max={120}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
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
                <GameIcon name="plus" size={15} />
                {creating ? 'ĐANG TẠO PHÒNG...' : 'TẠO PHÒNG & MỞ SẢNH'} <span>→</span>
              </button>
            </form>
          </section>

          {/* Active Rooms */}
          <section className="admin-panel" style={{ marginBottom: 0 }}>
            <div className="ui-row-between" style={{ marginBottom: 14 }}>
              <h3 className="ui-inline-icon-text" style={{ margin: 0 }}>
                <span className="status-dot online" aria-hidden="true" />
                <span>Phòng đang điều khiển ({activeRooms.length})</span>
              </h3>
            </div>
            {activeRooms.length === 0 ? (
              <p style={{ color: 'var(--muted)', margin: 0 }}>
                Hiện chưa có phòng nào đang mở. Tạo phòng ở khung trên để bắt đầu phiên học mới.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {activeRooms.map((r) => {
                  const badge = formatPhaseBadge(r.phase)
                  return (
                    <div key={r.roomId} className="admin-room-row">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="host-pin-chip">PIN {r.pin}</span>
                          <b style={{ color: 'var(--deep)', fontSize: 16 }}>{r.title}</b>
                          <span className={`ui-pill ${badge.cls}`}>{badge.label}</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 6 }}>
                          Đã tham gia: <b>{r.joinedCount}</b> sinh viên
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
                  )
                })}
              </div>
            )}
          </section>

          {/* Session History */}
          <section className="admin-panel" style={{ marginBottom: 0 }}>
            <h3 className="ui-inline-icon-text" style={{ marginTop: 0 }}>
              <GameIcon name="history" size={18} />
              <span>Lịch sử các buổi đã kết thúc ({historyRooms.length})</span>
            </h3>
            {historyRooms.length === 0 ? (
              <p style={{ color: 'var(--muted)', margin: 0 }}>Chưa có buổi học nào trong lịch sử.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {historyRooms.map((r) => (
                  <div key={r.roomId} className="admin-room-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <b style={{ color: 'var(--deep)', fontSize: 15 }}>{r.title}</b>
                        <span className="ui-pill ui-pill-neutral">PIN {r.pin}</span>
                        <span
                          className={`ui-pill ${
                            r.finishReason === 'host_early' ? 'ui-pill-gold' : 'ui-pill-green'
                          }`}
                        >
                          {r.finishReason === 'host_early' ? 'Kết thúc sớm' : 'Hoàn thành'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                        {new Date(r.createdAt).toLocaleString('vi-VN')} · Sĩ số dự thi:{' '}
                        <b>{r.competingCount || r.joinedCount}</b>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <a
                        href={`/api/rooms/${encodeURIComponent(r.roomId)}/export.csv`}
                        className="ghost-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        <GameIcon name="download" size={14} /> Tải CSV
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
    } else if (snapshot.stageMode === 'minigame_intro') {
      primaryActionLabel = `BẮT ĐẦU MINIGAME NGAY (${snapshot.upcomingMinigame?.durationSec ?? 60} GIÂY) →`
    } else {
      const hasMinigameNext = Boolean(snapshot.upcomingMinigame)
      primaryActionLabel = hasMinigameNext
        ? `XEM HƯỚNG DẪN MINIGAME: ${snapshot.upcomingMinigame!.title.toUpperCase()} →`
        : `SANG CHẶNG ${snapshot.currentStageIndex + 2}/5 →`
    }
  } else if (snapshot.phase === 'question') {
    primaryActionLabel = 'Chốt đáp án'
  } else if (snapshot.phase === 'minigame') {
    primaryActionLabel = 'Chốt vòng minigame'
  } else if (snapshot.phase === 'reveal') {
    if (snapshot.revealedRound?.kind === 'bamboo') {
      primaryActionLabel = 'CÔNG BỐ BỤC TRAO GIẢI CHUNG CUỘC →'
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
      {/* ZONE 1: Sticky Always-Visible Classroom Status Bar */}
      <header className="host-status-bar" data-testid="host-status-bar">
        <div className="host-status-metrics">
          <button
            type="button"
            className="ghost-btn"
            style={{ padding: '6px 10px', fontSize: 12 }}
            onClick={onBackToAdmin}
          >
            ← Admin
          </button>
          <span className="host-pin-chip">PIN {snapshot.pin}</span>
          <span className="status-pill">Phiên {formatDurationClock(sessionElapsedMs)}</span>
          <span className="status-pill">Đã chơi {formatDurationClock(playElapsedMs)}</span>
          <span className="status-pill">
            <span>
              Đã tham gia: <b>{snapshot.progress.joined}</b>/{snapshot.capacity}
            </span>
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
            <span
              className={`status-dot ${disconnectedPlayers.length > 0 ? 'offline' : 'online'}`}
              aria-hidden="true"
            />
            Online: <b>{snapshot.progress.online}</b>
            {disconnectedPlayers.length > 0 ? ` (${disconnectedPlayers.length} mất kết nối)` : ''}
          </button>
          <span className="status-pill">
            Chặng {snapshot.currentStageIndex + 1}/5 · Câu chốt {snapshot.committedQuizCount}/15
          </span>
          {(snapshot.phase === 'question' || snapshot.phase === 'minigame') && (
            <span className="status-pill" style={{ background: 'var(--gold-soft)', borderColor: 'var(--gold-border)' }}>
              <span>
                Đã nộp vòng: <b>{snapshot.progress.completedRound}</b>/{snapshot.progress.competing}
              </span>
            </span>
          )}
        </div>

        <div className="host-status-actions">
          <a
            href={snapshot.screenUrl}
            target="_blank"
            rel="noreferrer"
            className="ghost-btn"
            data-testid="open-projector-link"
            style={{ textDecoration: 'none', fontWeight: 800, padding: '8px 12px', fontSize: 12 }}
          >
            <GameIcon name="projector" size={15} />
            Mở Màn Chiếu
          </a>

          {snapshot.phase !== 'finished' && (
            <button
              id="hostFinishBtn"
              type="button"
              className="danger-finish-btn"
              onClick={() => setShowFinishModal(true)}
            >
              <span className="ui-inline-icon-text">
                <GameIcon name="stop" size={14} />
                <span>Kết thúc game</span>
              </span>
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
          <div className="ui-row-between">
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
                    background: 'var(--red-soft)',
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
          <div className="host-lobby-grid">
            <div className="host-card">
              <span className="eyebrow">SẢNH PHÒNG HỌC · ĐÓN SINH VIÊN VÀO LỚP</span>
              <h2
                style={{
                  margin: '8px 0 14px',
                  color: 'var(--deep)',
                  fontSize: 34,
                  letterSpacing: 1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                PIN: <span data-testid="host-pin">{snapshot.pin}</span>
              </h2>
              <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'center' }}>
                <QrCodeCard url={snapshot.joinUrl} pin={snapshot.pin} size={200} />
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  background: 'var(--surface-tint)',
                  border: '1px solid var(--border-warm)',
                  borderRadius: 9,
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--deep)',
                  wordBreak: 'break-all',
                  marginBottom: 14,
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
                  <GameIcon name={copiedLink ? 'check' : 'copy'} size={15} />
                  {copiedLink ? 'ĐÃ SAO CHÉP LINK!' : 'SAO CHÉP LINK THAM GIA'}
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void sendHostCommand(snapshot.lobbyLocked ? 'unlock_lobby' : 'lock_lobby')
                  }
                >
                  <GameIcon name={snapshot.lobbyLocked ? 'unlock' : 'lock'} size={15} />
                  {snapshot.lobbyLocked ? 'Mở khóa sảnh' : 'Khóa sảnh'}
                </button>
              </div>
            </div>

            <div className="host-card">
              <div className="ui-row-between" style={{ marginBottom: 14 }}>
                <h3 className="ui-inline-icon-text" style={{ margin: 0, color: 'var(--deep)' }}>
                  <GameIcon name="users" size={18} />
                  <span>
                    Danh sách sinh viên đã vào ({snapshot.progress.joined}/{snapshot.capacity}
                    {snapshot.progress.kicked > 0 ? ` · Đã loại: ${snapshot.progress.kicked}` : ''})
                  </span>
                </h3>
                {snapshot.lobbyLocked && (
                  <span className="ui-pill ui-pill-red">
                    <GameIcon name="lock" size={13} /> Đang khóa sảnh
                  </span>
                )}
              </div>
              <div className="host-roster-scroll" data-testid="host-roster-scroll">
                {snapshot.participants.length === 0 ? (
                  <div className="host-empty-state">
                    <span className="empty-title">Chưa có sinh viên nào vào sảnh</span>
                    <span>
                      Hãy bấm <b>Mở Màn Chiếu</b> phía trên để chiếu mã QR hoặc đọc mã PIN{' '}
                      <b>{snapshot.pin}</b> cho cả lớp quét tham gia.
                    </span>
                  </div>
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
                          <td className="host-cell-nowrap">{p.joinOrder}</td>
                          <td className="host-cell-nowrap">
                            <b>{p.mssv}</b>
                          </td>
                          <td>{p.displayName}</td>
                          <td className="host-cell-nowrap">
                            {p.kicked ? (
                              <span className="ui-pill ui-pill-neutral">Đã loại</span>
                            ) : p.online ? (
                              <span className="ui-pill ui-pill-green">
                                <span className="status-dot online" aria-hidden="true" />
                                Online
                              </span>
                            ) : (
                              <span className="ui-pill ui-pill-neutral">
                                <span className="status-dot waiting" aria-hidden="true" />
                                Chờ socket
                              </span>
                            )}
                          </td>
                          <td className="host-cell-nowrap">
                            {!p.kicked && (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="ghost-btn host-row-btn"
                                  onClick={() =>
                                    void handleGenerateRecoveryCode(
                                      p.participantId,
                                      p.displayName,
                                      p.mssv,
                                    )
                                  }
                                >
                                  <GameIcon name="key" size={13} /> Đổi máy
                                </button>
                                <button
                                  type="button"
                                  className="ghost-btn host-row-btn"
                                  style={{ color: '#9d3029' }}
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
          <div className="host-live-grid">
            <div className="question-panel" style={{ padding: 24 }}>
              {snapshot.phase === 'countdown' && (
                <div>
                  <span className="eyebrow">ĐẾM NGƯỢC BẮT ĐẦU</span>
                  <h2>Màn chiếu đang đếm ngược 3 – 2 – 1...</h2>
                  <p>Hệ thống sẽ tự động mở giới thiệu Chặng 1 sau 3 giây.</p>
                </div>
              )}

              {snapshot.phase === 'stage' && (
                snapshot.stageMode === 'minigame_intro' && snapshot.upcomingMinigame ? (
                  <MinigameBriefingCard briefing={snapshot.upcomingMinigame} mode="host" />
                ) : (
                  <div>
                    <span className="eyebrow">
                      {snapshot.stageMode === 'milestone'
                        ? `TỔNG KẾT CHẶNG ${snapshot.currentStageIndex + 1}/5`
                        : `GIỚI THIỆU CHẶNG ${snapshot.currentStageIndex + 1}/5`}
                    </span>
                    <h2 className="ui-inline-icon-text" style={{ marginTop: 8 }}>
                      <StageBadge index={snapshot.currentStageIndex} size={36} active />
                      <span>
                        {snapshot.stages[snapshot.currentStageIndex]?.name} —{' '}
                        {snapshot.stages[snapshot.currentStageIndex]?.title}
                      </span>
                    </h2>
                    <p>{snapshot.stages[snapshot.currentStageIndex]?.desc}</p>
                    {snapshot.stageMode === 'milestone' && (
                      <div style={{ marginTop: 14 }}>
                        <h4>Top 5 hiện tại</h4>
                        <RankList entries={snapshot.top5} />
                        {snapshot.upcomingMinigame && (
                          <div className="milestone-next-teaser" style={{ marginTop: 12 }}>
                            <GameIcon name="spark" size={15} />
                            <span>
                              Bước tiếp theo: Mở trang hướng dẫn Minigame{' '}
                              <b>{snapshot.upcomingMinigame.title}</b> (chưa tính giờ) để cả lớp đọc luật trước khi thi.
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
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
                  <h2 style={{ fontSize: 20, lineHeight: 1.4 }}>{snapshot.activeRound.prompt}</h2>
                  <AnswerGrid options={snapshot.activeRound.options} readOnly />
                  <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                    Vòng sẽ tự động chốt khi hết giờ, khi đủ {snapshot.progress.competing}/
                    {snapshot.progress.competing} sinh viên đã nộp đáp án, hoặc khi bấm{' '}
                    <b>Chốt đáp án</b>.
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
                      <h2 style={{ fontSize: 20, lineHeight: 1.4 }}>{snapshot.revealedRound.prompt}</h2>
                      <AnswerGrid
                        options={snapshot.revealedRound.options}
                        correctIndex={snapshot.revealedRound.correctIndex}
                        firstChoiceCounts={snapshot.revealedRound.firstChoiceCounts}
                        totalCompeting={snapshot.progress.competing}
                        readOnly
                      />
                      <div className="feedback ok">
                        <strong>
                          ✓ Đúng: {snapshot.revealedRound.correctCount}/
                          {snapshot.progress.competing} · Chưa nộp: {snapshot.revealedRound.unansweredCount}
                        </strong>
                        {snapshot.revealedRound.explanation}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'pairs' && (
                    <>
                      <h2>{snapshot.revealedRound.title}</h2>
                      <div className="feedback ok">
                        <strong>
                          Ghép đúng cả 4 cặp: {snapshot.revealedRound.perfectCount}/
                          {snapshot.progress.competing} sinh viên
                        </strong>
                        {snapshot.revealedRound.highlightNote}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'flight' && (
                    <>
                      <h2>{snapshot.revealedRound.title}</h2>
                      <div className="feedback ok">
                        <strong>
                          Tìm đúng cả 2 gián điệp (+100): {snapshot.revealedRound.caughtCount}/
                          {snapshot.progress.competing} · Gặp nhiễu động (−10%..20%):{' '}
                          {snapshot.revealedRound.turbulenceCount}
                        </strong>
                        Thông điệp: “{snapshot.revealedRound.targetSentence}” ·{' '}
                        {snapshot.revealedRound.quizExplanation}
                      </div>
                    </>
                  )}

                  {snapshot.revealedRound.kind === 'council' && (
                    <>
                      <h2>{snapshot.revealedRound.title}</h2>
                      <div className="feedback ok">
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
                      <h2 className="ui-inline-icon-text">
                        <GameIcon name="bamboo" size={24} />
                        <span>Đã chốt vòng Trồng tre hòa bình</span>
                      </h2>
                      <div className="feedback ok">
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

            <div className="host-card">
              <h3 className="ui-inline-icon-text" style={{ marginTop: 0, color: 'var(--deep)' }}>
                <GameIcon name="console" size={18} />
                <span>Giám sát lớp trực tiếp ({snapshot.progress.competing} dự thi)</span>
              </h3>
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
                          <td className="host-cell-nowrap">
                            <b>{p.rank > 0 ? `#${p.rank}` : '-'}</b>
                          </td>
                          <td className="host-cell-nowrap">
                            <b>{p.mssv}</b>
                          </td>
                          <td>
                            <div className="host-name-cell">
                              <span
                                className={`status-dot ${p.online ? 'online' : 'offline'}`}
                                aria-hidden="true"
                              />
                              <span>{p.displayName}</span>
                            </div>
                          </td>
                          <td className="host-cell-nowrap">
                            {p.roundState === 'completed' ? (
                              <span className="ui-pill ui-pill-green">✓ Đã nộp</span>
                            ) : p.roundState === 'timeout' ? (
                              <span className="ui-pill ui-pill-red">
                                <GameIcon name="clock" size={12} /> Hết giờ
                              </span>
                            ) : (
                              <span className="ui-pill ui-pill-gold">… Đang làm</span>
                            )}
                          </td>
                          <td className="host-cell-nowrap" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            <b>{p.totalScore}</b>
                          </td>
                          <td className="host-cell-nowrap">
                            <button
                              type="button"
                              className="ghost-btn host-row-btn"
                              onClick={() =>
                                void handleGenerateRecoveryCode(
                                  p.participantId,
                                  p.displayName,
                                  p.mssv,
                                )
                              }
                            >
                              <GameIcon name="key" size={13} /> Đổi máy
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
            <div className="host-card">
              <div className="ui-row-between">
                <div>
                  <span className="eyebrow">
                    BÁO CÁO KẾT THÚC PHIÊN HỌC ·{' '}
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
                    <GameIcon name="download" size={15} />
                    TẢI BÁO CÁO CSV (UTF-8)
                  </a>
                  <button type="button" className="ghost-btn" onClick={onBackToAdmin}>
                    <GameIcon name="plus" size={14} /> Tạo phòng mới (chơi lại)
                  </button>
                </div>
              </div>
            </div>

            <div className="host-card">
              <h3 className="ui-inline-icon-text" style={{ marginTop: 0, color: 'var(--deep)' }}>
                <GameIcon name="chart" size={18} />
                <span>Bảng kết quả chi tiết toàn lớp (có MSSV)</span>
              </h3>
              {!snapshot.bambooRanked && (
                <p style={{ marginTop: 0, fontSize: 13, color: 'var(--muted)' }}>
                  Trồng tre sử dụng điểm kỹ thuật trong chế độ luyện tập.
                </p>
              )}
              <div className="host-roster-scroll" style={{ maxHeight: 480 }}>
                <table className="host-table">
                  <thead>
                    <tr>
                      <th>Hạng</th>
                      <th>MSSV</th>
                      <th>Họ và tên</th>
                      <th>Quiz</th>
                      <th>Ghép nhịp</th>
                      <th>Chuyến bay</th>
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
                          <td className="host-cell-nowrap">
                            <b>{snapshot.committedRoundCount > 0 && p.rank > 0 ? `#${p.rank}` : '-'}</b>
                          </td>
                          <td className="host-cell-nowrap">
                            <b>{p.mssv}</b>
                          </td>
                          <td>{p.displayName}</td>
                          <td className="host-cell-nowrap">{p.quizScore}</td>
                          <td className="host-cell-nowrap">{p.pairsScore}</td>
                          <td className="host-cell-nowrap">{p.flightScore}</td>
                          <td className="host-cell-nowrap">{p.councilScore}</td>
                          <td className="host-cell-nowrap">
                            {p.bambooTechScore} / <b>{p.bambooScore}</b>
                          </td>
                          <td
                            className="host-cell-nowrap"
                            style={{
                              color: 'var(--red)',
                              fontWeight: 900,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {p.totalScore}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {snapshot.roundReports.length > 0 && (
              <div className="host-card">
                <h3 className="ui-inline-icon-text" style={{ marginTop: 0, color: 'var(--deep)' }}>
                  <GameIcon name="rocket-climb" size={18} />
                  <span>Thống kê theo từng vòng đã chốt ({snapshot.roundReports.length})</span>
                </h3>
                <div className="host-roster-scroll" style={{ maxHeight: 340 }}>
                  <table className="host-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Vòng thi</th>
                        <th>Đã nộp</th>
                        <th>Đúng / Tối đa</th>
                        <th>Tỉ lệ đạt</th>
                        <th>Chưa nộp / Hết giờ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.roundReports.map((rr) => {
                        const denom = Math.max(1, snapshot.progress.competing || rr.completedCount + rr.timeoutCount)
                        const pct = Math.min(100, Math.round((rr.correctOrFullCount / denom) * 100))
                        return (
                          <tr key={rr.roundId}>
                            <td className="host-cell-nowrap">{rr.roundNo}</td>
                            <td>{rr.title}</td>
                            <td className="host-cell-nowrap">{rr.completedCount}</td>
                            <td className="host-cell-nowrap">
                              <b>{rr.correctOrFullCount}</b>
                            </td>
                            <td className="host-cell-nowrap">
                              <div className="accuracy-bar-wrap">
                                <div className="accuracy-bar-track">
                                  <div
                                    className="accuracy-bar-fill"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span style={{ fontWeight: 800, fontSize: 12, color: 'var(--deep)' }}>
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td className="host-cell-nowrap">{rr.timeoutCount}</td>
                          </tr>
                        )
                      })}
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
          <div className="ui-inline-icon-text" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>
            {(snapshot.phase === 'question' || snapshot.phase === 'minigame') && (
              <GameIcon name="clock" size={15} />
            )}
            <span>
              {snapshot.phase === 'question'
                ? 'Câu hỏi đang mở — tự động chốt khi hết giờ, khi đủ cả lớp nộp bài, hoặc bấm Chốt đáp án.'
                : snapshot.phase === 'minigame'
                  ? 'Vòng minigame đang mở — tự động đóng khi hết giờ, khi cả lớp nộp đủ, hoặc bấm Chốt vòng minigame.'
                  : 'Sẵn sàng chuyển sang bước tiếp theo theo tiến độ lớp học.'}
            </span>
          </div>
          {primaryActionLabel && (
            <button
              id="hostPrimaryActionBtn"
              type="button"
              className="primary-btn"
              disabled={primaryActionDisabled}
              onClick={() =>
                void sendHostCommand(
                  snapshot.phase === 'lobby'
                    ? 'start'
                    : snapshot.phase === 'question'
                      ? 'close_question'
                      : snapshot.phase === 'minigame'
                        ? 'close_round'
                        : 'next',
                )
              }
            >
              {primaryActionLabel}
            </button>
          )}
        </div>
      )}

      {/* Early Finish Confirmation Modal */}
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
                : `Đã chốt ${snapshot.earlyFinishScope.committedQuizCount}/15 câu quiz và ${snapshot.earlyFinishScope.committedMinigameCount}/${snapshot.contentVersion === 'hcm202-v1' ? 3 : 4} minigame.`}
            </p>
            {snapshot.earlyFinishScope.discardingOpenRoundTitle && (
              <p
                style={{
                  background: 'var(--red-soft)',
                  border: '1px solid #d88378',
                  borderRadius: 9,
                  padding: 10,
                  color: '#9d3029',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                Vòng đang mở ({snapshot.earlyFinishScope.discardingOpenRoundTitle}) sẽ bị hủy bỏ
                cho toàn lớp (kể cả các bạn vừa bấm nộp tạm tính).
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setShowFinishModal(false)}
              >
                Hủy, tiếp tục phiên học
              </button>
              {(snapshot.phase === 'question' || snapshot.phase === 'minigame') && (
                <button
                  type="button"
                  data-testid="close-round-before-finish-btn"
                  className="ghost-btn"
                  style={{ borderColor: '#247353', color: '#1b5e40', fontWeight: 800 }}
                  onClick={() => {
                    setShowFinishModal(false)
                    void sendHostCommand('close_round')
                  }}
                >
                  Chốt &amp; chấm điểm vòng hiện tại
                </button>
              )}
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
