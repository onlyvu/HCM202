import React, { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'

export interface QrCodeCardProps {
  url: string
  pin: string
  size?: number
  allowZoom?: boolean
}

export function QrCodeCard({ url, pin, size = 210, allowZoom = true }: QrCodeCardProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('')
  const [zoomed, setZoomed] = useState<boolean>(false)
  const zoomButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (zoomed) closeButton.current?.focus()
  }, [zoomed])

  const closeZoom = () => {
    setZoomed(false)
    zoomButton.current?.focus()
  }

  useEffect(() => {
    let cancelled = false
    QRCode.toString(url, {
      type: 'svg',
      margin: 4,
      color: { dark: '#28232a', light: '#fffdf8' },
      errorCorrectionLevel: 'M',
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [url])

  return (
    <>
      <div
        className="qr-card-frame"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          background: '#fffdf8',
          border: '2px solid #eadfce',
          borderRadius: 14,
          padding: 14,
          boxShadow: '0 8px 24px #533a1712',
          maxWidth: '100%',
        }}
      >
        <div
          data-testid="room-qr-svg"
          className="room-qr"
          style={{ width: `min(100%, ${size}px)`, aspectRatio: '1 / 1' }}
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
        {allowZoom && (
          <button type="button" className="ghost-btn" ref={zoomButton} onClick={() => setZoomed(true)}>
            🔍 Phóng lớn QR cho cuối lớp
          </button>
        )}
      </div>

      {zoomed && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-label="Mã QR phóng lớn"
          onClick={closeZoom}
          onKeyDown={(event) => {
            if (event.key === 'Escape') closeZoom()
            if (event.key === 'Tab') event.preventDefault()
          }}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 560, width: '92vw', maxHeight: '94dvh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="eyebrow">QUÉT MÃ THAM GIA LỚP HỌC</span>
            <h2 style={{ fontSize: 'clamp(28px, 5vw, 42px)', letterSpacing: 4, margin: '8px 0', color: 'var(--red)' }}>
              PIN: {pin}
            </h2>
            <div
              className="room-qr"
              style={{ width: 'min(76vw, 46dvh, 400px)', margin: '10px auto' }}
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
            <p style={{ fontWeight: 700, wordBreak: 'break-all', fontSize: 13 }}>{url}</p>
            <button type="button" className="primary-btn" ref={closeButton} onClick={closeZoom}>
              Đóng cửa sổ QR
            </button>
          </div>
        </div>
      )}
    </>
  )
}
