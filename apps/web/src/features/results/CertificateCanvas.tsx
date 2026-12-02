import React, { useEffect, useRef, useState } from 'react'
import type { FinishReason } from '../../../../../packages/contracts/index.ts'

export interface CertificateCanvasProps {
  displayName: string
  mssv: string
  totalScore: number
  rank: number | null
  finishReason: FinishReason | null
  committedQuizCount: number
  earnedBadgesCount: number
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/)
  if (words.length <= 1) return [text]
  const lines: string[] = []
  let current = words[0]!
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]!}`
    if (ctx.measureText(next).width <= maxWidth) {
      current = next
    } else {
      lines.push(current)
      current = words[i]!
    }
  }
  lines.push(current)
  return lines
}

export function CertificateCanvas({
  displayName,
  mssv,
  totalScore,
  rank,
  finishReason,
  committedQuizCount,
  earnedBadgesCount,
}: CertificateCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [downloadMsg, setDownloadMsg] = useState<string>('')

  useEffect(() => {
    let cancelled = false

    const render = async () => {
      try {
        if (document.fonts?.load) {
          await document.fonts.load('800 40px "Be Vietnam Pro"')
        }
      } catch {
        // Fallback font Arial is always available
      }
      if (cancelled) return
      const canvas = canvasRef.current
      if (!canvas) return
      const g = canvas.getContext('2d')
      if (!g) return

      const W = 1200
      const H = 850
      const F = "'Be Vietnam Pro', Arial, sans-serif"

      g.fillStyle = '#fffaf0'
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#a91f2b'
      g.lineWidth = 10
      g.strokeRect(30, 30, W - 60, H - 60)
      g.strokeStyle = '#f3c65e'
      g.lineWidth = 4
      g.strokeRect(52, 52, W - 104, H - 104)

      g.textAlign = 'center'
      const drawCentered = (txt: string, y: number, font: string, color: string) => {
        g.font = font
        g.fillStyle = color
        g.fillText(txt, W / 2, y)
      }

      drawCentered('★', 132, `800 54px ${F}`, '#d6a83f')
      drawCentered('CHỨNG NHẬN HOÀN THÀNH', 202, `800 46px ${F}`, '#671923')
      drawCentered('HÀNH TRÌNH KẾT NỐI NĂM CHÂU', 248, `700 22px ${F}`, '#8e7770')
      drawCentered('Chứng nhận Sứ giả Hòa bình', 318, `500 24px ${F}`, '#28232a')

      // Auto-scale & wrap long Vietnamese names with diacritics cleanly
      let fontSize = 64
      g.font = `800 ${fontSize}px ${F}`
      while (fontSize > 38 && g.measureText(displayName).width > W - 220) {
        fontSize -= 2
        g.font = `800 ${fontSize}px ${F}`
      }
      const nameLines = wrapLines(g, displayName, W - 200).slice(0, 2)
      g.fillStyle = '#a91f2b'
      if (nameLines.length === 1) {
        g.fillText(nameLines[0]!, W / 2, 408)
      } else {
        g.font = `800 38px ${F}`
        g.fillText(nameLines[0]!, W / 2, 382)
        g.fillText(nameLines[1]!, W / 2, 428)
      }

      g.fillStyle = '#f3c65e'
      g.fillRect(W / 2 - 260, 448, 520, 3)

      const rankSuffix = rank !== null ? ` · Hạng #${rank}` : ''
      drawCentered(`MSSV: ${mssv}${rankSuffix}`, 496, `700 28px ${F}`, '#28232a')

      const achievementLine =
        finishReason === 'host_early'
          ? `đã tham gia phiên học (${committedQuizCount}/15 câu · ${earnedBadgesCount}/5 huy hiệu) với tổng điểm`
          : 'đã hoàn thành 5 chặng và các thử thách đoàn kết với tổng điểm'
      drawCentered(achievementLine, 562, `500 23px ${F}`, '#28232a')

      drawCentered(`${totalScore} điểm`, 648, `800 72px ${F}`, '#a91f2b')
      drawCentered('Chúc bạn đã giữ được hòa bình!', 728, `800 32px ${F}`, '#267653')
      drawCentered('Hòa bình bắt đầu từ đoàn kết.', 768, `500 20px ${F}`, '#766d6a')
      drawCentered(new Date().toLocaleDateString('vi-VN'), 808, `500 16px ${F}`, '#8e7770')
    }

    void render()
    return () => {
      cancelled = true
    }
  }, [displayName, mssv, totalScore, rank, finishReason, committedQuizCount, earnedBadgesCount])

  const handleDownload = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setDownloadMsg('Đang tạo ảnh PNG...')
    canvas.toBlob((blob) => {
      if (!blob) {
        setDownloadMsg('Không thể xuất ảnh chứng nhận trên trình duyệt này.')
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `chung-nhan-${mssv.toLowerCase()}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 5000)
      setDownloadMsg('✓ Đã tải chứng nhận PNG về thiết bị!')
    }, 'image/png')
  }

  return (
    <div style={{ width: '100%' }}>
      <canvas id="certCanvas" ref={canvasRef} width={1200} height={850} />
      <p id="certMsg" className="cert-msg" aria-live="polite">
        {downloadMsg}
      </p>
      <div className="cert-actions">
        <button id="certBtn" type="button" className="primary-btn" onClick={handleDownload}>
          ⬇ TẢI CHỨNG NHẬN PNG
        </button>
      </div>
    </div>
  )
}
