import React, { useEffect, useState } from 'react'
import type { PlayerRoomSnapshot } from '../../../../../packages/contracts/index.ts'
import { apiFetch, HttpApiError, saveTabPlayerToken } from '../../realtime/client.ts'
import { GameIcon } from '../../ui/GameIcons.tsx'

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
        playerToken?: string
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
      if (res.playerToken) {
        saveTabPlayerToken(res.roomId, res.playerToken)
      }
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
    <div className="crimson-join-stage">
      {/* Subtle geometric concentric drum watermark (AGENTS.md Rule 3) */}
      <svg className="crimson-stage-watermark" viewBox="0 0 600 600" aria-hidden="true">
        <circle cx="300" cy="300" r="270" fill="none" stroke="#fff3c4" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="300" cy="300" r="220" fill="none" stroke="#fff3c4" strokeWidth="3" />
        <circle cx="300" cy="300" r="165" fill="none" stroke="#fff3c4" strokeWidth="2" strokeDasharray="12 8" />
        <circle cx="300" cy="300" r="110" fill="none" stroke="#fff3c4" strokeWidth="2.5" />
        <circle cx="300" cy="300" r="56" fill="none" stroke="#fff3c4" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, idx) => {
          const angle = (idx * Math.PI * 2) / 12
          const x1 = 300 + Math.cos(angle) * 56
          const y1 = 300 + Math.sin(angle) * 56
          const x2 = 300 + Math.cos(angle) * 165
          const y2 = 300 + Math.sin(angle) * 165
          return <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff3c4" strokeWidth="2" />
        })}
      </svg>

      <main className="crimson-join-inner" id="introScreen">
        <header className="crimson-join-header">
          <h1 className="crimson-display-title">
            KẾT NỐI
            <br />
            NĂM CHÂU
          </h1>
          <p className="crimson-display-sub">
            TƯ TƯỞNG HỒ CHÍ MINH VỀ ĐOÀN KẾT QUỐC TẾ
          </p>
        </header>

        <section className="crimson-cards-grid" aria-label="Hướng dẫn và tham gia phòng">
          {/* Left Clean Card: CÁCH CHƠI */}
          <div className="clean-cream-card">
            <h2 className="clean-card-heading">CÁCH CHƠI</h2>
            <div className="clean-rule-list">
              <div className="clean-rule-row">
                <span className="clean-rule-badge" aria-hidden="true">
                  <GameIcon name="clock" size={18} />
                </span>
                <div>
                  <strong>15 CÂU TÌNH HUỐNG · 5 CHẶNG</strong>
                  <span>Phân tích Nội lực × Ngoại lực, độc lập tự chủ và hợp tác quốc tế.</span>
                </div>
              </div>

              <div className="clean-rule-row">
                <span className="clean-rule-badge" aria-hidden="true">
                  <GameIcon name="flame" size={18} />
                </span>
                <div>
                  <strong>CÀNG NHANH CÀNG NHIỀU ĐIỂM</strong>
                  <span>Giữ chuỗi đúng liên tiếp để nhận thưởng Combo tối đa +20.</span>
                </div>
              </div>

              <div className="clean-rule-row">
                <span className="clean-rule-badge" aria-hidden="true">
                  <GameIcon name="plane" size={18} />
                </span>
                <div>
                  <strong>4 MINIGAME TƯƠNG TÁC</strong>
                  <span>Săn gián điệp chuyến bay 2D, ghép cặp, bàn tròn &amp; trồng tre. Trả lời sai chỉ trừ nhẹ, không âm điểm Quiz!</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Clean Card: JOIN FORM */}
          <div className="clean-cream-card">
            <form onSubmit={handleSubmit} noValidate className="clean-join-form">
              <div className="clean-field">
                <label htmlFor="joinPin">Mã phòng</label>
                <input
                  id="joinPin"
                  className="clean-pin-input"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="482910"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  autoComplete="off"
                />
              </div>

              {roomInfo && (
                <div
                  data-testid="join-room-banner"
                  className={`clean-room-status${isRoomBlocked ? ' is-blocked' : ''}`}
                >
                  <strong>{roomInfo.title}</strong>
                  <span>
                    {roomInfo.phase !== 'lobby'
                      ? 'Trận đã bắt đầu (chỉ khôi phục phiên đã vào)'
                      : roomInfo.lobbyLocked
                        ? 'Sảnh đang tạm khóa'
                        : roomInfo.joined >= roomInfo.capacity
                          ? 'Phòng đã đủ sĩ số'
                          : `${roomInfo.joined}/${roomInfo.capacity} sinh viên đã vào`}
                  </span>
                </div>
              )}

              {lookupError && <div className="clean-inline-error">{lookupError}</div>}

              <div className="clean-identity-grid">
                <div className="clean-field">
                  <label htmlFor="playerName">Họ và tên</label>
                  <input
                    id="playerName"
                    maxLength={40}
                    placeholder="VD: Minh Anh"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div className="clean-field">
                  <label htmlFor="playerId">MSSV</label>
                  <input
                    id="playerId"
                    maxLength={12}
                    placeholder="SE123456"
                    value={mssv}
                    onChange={(e) => setMssv(e.target.value.toUpperCase())}
                    autoComplete="off"
                  />
                </div>
              </div>

              {needsRecovery && (
                <div className="clean-field">
                  <label htmlFor="recoveryCode">Mã khôi phục đổi thiết bị</label>
                  <input
                    id="recoveryCode"
                    maxLength={12}
                    placeholder="Nhập mã 8 ký tự do quản trị viên cấp"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                    autoComplete="off"
                  />
                </div>
              )}

              {formError && (
                <p id="formError" className="clean-inline-error" role="alert">
                  {formError}
                </p>
              )}

              <button
                id="startBtn"
                type="submit"
                className="crimson-cta-btn"
                disabled={submitting}
              >
                <GameIcon name="plane" size={18} />
                <span>{submitting ? 'ĐANG VÀO PHÒNG...' : 'VÀO TRẬN'}</span>
              </button>
            </form>
          </div>
        </section>

        <a href="/admin" className="crimson-admin-link">
          Host / Admin
        </a>
      </main>
    </div>
  )
}
