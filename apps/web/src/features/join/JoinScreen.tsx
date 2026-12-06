import React, { useEffect, useState } from 'react'
import type { PlayerRoomSnapshot } from '../../../../../packages/contracts/index.ts'
import { apiFetch, HttpApiError } from '../../realtime/client.ts'
import { HeaderStats } from '../../ui/HeaderStats.tsx'
import { GameIcon, StageBadge } from '../../ui/GameIcons.tsx'

export interface JoinScreenProps {
  initialPin?: string
  onJoined: (roomId: string, snapshot: PlayerRoomSnapshot) => void
}

interface RoomLookupInfo {
  roomId: string
  pin: string
  title: string
  phase: string
  lobbyLocked: boolean
  capacity: number
  joined: number
}

export function JoinScreen({ initialPin = '', onJoined }: JoinScreenProps) {
  const [pin, setPin] = useState<string>(() => initialPin.replace(/\D/g, '').slice(0, 6))
  const [displayName, setDisplayName] = useState<string>('')
  const [mssv, setMssv] = useState<string>('')
  const [recoveryCode, setRecoveryCode] = useState<string>('')
  const [needsRecovery, setNeedsRecovery] = useState<boolean>(false)
  const [roomInfo, setRoomInfo] = useState<RoomLookupInfo | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string>('')
  const [submitting, setSubmitting] = useState<boolean>(false)

  useEffect(() => {
    const cleanPin = pin.trim()
    if (cleanPin.length !== 6) {
      setRoomInfo(null)
      setLookupError(null)
      return
    }

    let cancelled = false
    apiFetch<{ ok: true; room: RoomLookupInfo }>(
      `/api/join/lookup?pin=${encodeURIComponent(cleanPin)}`,
    )
      .then((res) => {
        if (!cancelled) {
          setRoomInfo(res.room)
          setLookupError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRoomInfo(null)
          setLookupError(
            err instanceof HttpApiError ? err.message : 'Không tìm thấy phòng học này.',
          )
        }
      })

    return () => {
      cancelled = true
    }
  }, [pin])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPin = pin.trim()
    const cleanName = displayName.trim().replace(/\s+/g, ' ')
    const cleanMssv = mssv.trim().toUpperCase()

    if (!/^\d{6}$/.test(cleanPin)) {
      setFormError('Vui lòng nhập mã PIN gồm 6 chữ số.')
      return
    }
    if (cleanName.length < 2) {
      setFormError('Vui lòng nhập họ và tên (từ 2 ký tự trở lên).')
      return
    }
    if (!/^[A-Z0-9]{6,12}$/.test(cleanMssv)) {
      setFormError('MSSV gồm 6–12 ký tự chữ/số (VD: SE123456).')
      return
    }

    setFormError('')
    setSubmitting(true)
    try {
      const res = await apiFetch<{
        ok: true
        roomId: string
        snapshot: PlayerRoomSnapshot
      }>('/api/join', {
        method: 'POST',
        body: JSON.stringify({
          pin: cleanPin,
          displayName: cleanName,
          mssv: cleanMssv,
          recoveryCode: recoveryCode.trim() ? recoveryCode.trim().toUpperCase() : undefined,
        }),
      })
      onJoined(res.roomId, res.snapshot)
    } catch (err) {
      if (err instanceof HttpApiError) {
        if (err.code === 'DUPLICATE_MSSV' || err.code === 'INVALID_RECOVERY_CODE') {
          setNeedsRecovery(true)
        }
        setFormError(err.message)
      } else {
        setFormError('Không thể kết nối máy chủ, vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const isRoomBlocked = Boolean(
    roomInfo && (roomInfo.lobbyLocked || roomInfo.joined >= roomInfo.capacity),
  )

  return (
    <div className="app-shell">
      <HeaderStats
        stats={[
          { label: 'MÃ PIN', value: pin || '------' },
          {
            label: 'SĨ SỐ',
            value: roomInfo ? `${roomInfo.joined}/${roomInfo.capacity}` : '--/--',
          },
        ]}
      />

      <main>
        <section id="introScreen" className="screen intro-screen">
          <div className="intro-copy">
            <span className="eyebrow">TRÒ CHƠI TƯƠNG TÁC · TƯ TƯỞNG HỒ CHÍ MINH</span>
            <h1>
              KẾT NỐI
              <br />
              <em>NĂM CHÂU</em>
            </h1>
            <p>
              Vượt qua 5 chặng thử thách tri thức, 3 minigame tranh top và thu thập 5 huy hiệu bảo
              vệ hòa bình cùng cả lớp.
            </p>

            {roomInfo && (
              <div
                data-testid="join-room-banner"
                className="join-room-pill"
                style={{
                  maxWidth: 460,
                  background: isRoomBlocked ? 'var(--red-soft)' : 'var(--green-soft)',
                  borderColor: isRoomBlocked ? '#d88378' : 'var(--green-border)',
                  color: isRoomBlocked ? '#8a231c' : '#184c33',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                  <span
                    className={`status-dot ${isRoomBlocked ? 'offline' : 'online'}`}
                    aria-hidden="true"
                  />
                  <strong style={{ color: 'var(--deep)', fontSize: 14 }}>
                    Phòng: {roomInfo.title}
                  </strong>
                </div>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {roomInfo.phase !== 'lobby'
                    ? 'Trận đã bắt đầu (chỉ sinh viên đã vào mới khôi phục được phiên)'
                    : roomInfo.lobbyLocked
                      ? 'Sảnh hiện đang tạm khóa bởi quản trị viên'
                      : roomInfo.joined >= roomInfo.capacity
                        ? 'Phòng đã đủ sức chứa'
                        : `Sảnh đang mở · ${roomInfo.joined}/${roomInfo.capacity} đã tham gia`}
                </span>
              </div>
            )}

            {lookupError && (
              <div
                style={{
                  background: 'var(--red-soft)',
                  border: '1.5px solid #d88378',
                  borderRadius: 11,
                  padding: '10px 14px',
                  marginBottom: 14,
                  maxWidth: 460,
                  fontSize: 13,
                  color: '#9d3029',
                  fontWeight: 700,
                }}
              >
                {lookupError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div
                className="player-form"
                style={{ gridTemplateColumns: '1fr', maxWidth: 460, gap: 12 }}
              >
                <label htmlFor="joinPin">
                  MÃ PHÒNG (PIN 6 SỐ)
                  <input
                    id="joinPin"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="482910"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoComplete="off"
                    style={{ fontWeight: 800, letterSpacing: '2px', fontVariantNumeric: 'tabular-nums' }}
                  />
                </label>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1fr)',
                    gap: 12,
                  }}
                  className="join-identity-row"
                >
                  <label htmlFor="playerName">
                    HỌ VÀ TÊN
                    <input
                      id="playerName"
                      maxLength={40}
                      placeholder="Nguyễn Văn A"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      autoComplete="name"
                    />
                  </label>
                  <label htmlFor="playerId">
                    MSSV
                    <input
                      id="playerId"
                      maxLength={12}
                      placeholder="SE123456"
                      value={mssv}
                      onChange={(e) => setMssv(e.target.value.toUpperCase())}
                      autoComplete="off"
                    />
                  </label>
                </div>

                {needsRecovery && (
                  <label htmlFor="recoveryCode">
                    MÃ KHÔI PHỤC ĐỔI THIẾT BỊ (DO QUẢN TRỊ VIÊN CẤP)
                    <input
                      id="recoveryCode"
                      maxLength={12}
                      placeholder="Nhập mã 8 ký tự nếu bạn đổi điện thoại"
                      value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                      autoComplete="off"
                    />
                  </label>
                )}
              </div>

              <div id="formError" className="form-error" role="alert">
                {formError}
              </div>

              <button
                className="primary-btn"
                id="startBtn"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'ĐANG VÀO PHÒNG...' : 'VÀO SẢNH HÀNH TRÌNH'} <span>→</span>
              </button>
            </form>

            <div className="intro-note">
              15 câu hỏi · 3 minigame tranh top · chứng nhận cá nhân cuối buổi
            </div>
          </div>

          <div className="globe-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="globe-vector-shell">
              <GameIcon name="globe-meridian" size={126} />
            </div>
            <span className="float-medallion f1">
              <StageBadge index={0} size={42} />
            </span>
            <span className="float-medallion f2">
              <GameIcon name="dove" size={26} />
            </span>
            <span className="float-medallion f3">
              <GameIcon name="handshake" size={26} />
            </span>
          </div>
        </section>
      </main>

      <footer>
        <span>★ ĐOÀN KẾT · HỢP TÁC · HỮU NGHỊ ★</span>
        <span>HỌC TẬP TƯ TƯỞNG HỒ CHÍ MINH</span>
      </footer>
    </div>
  )
}
