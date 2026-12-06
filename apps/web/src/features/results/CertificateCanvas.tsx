import React, { useEffect, useRef, useState } from 'react'
import type { FinishReason } from '../../../../../packages/contracts/index.ts'
import { GameIcon } from '../../ui/GameIcons.tsx'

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
          await Promise.all([
            document.fonts.load('500 24px "Be Vietnam Pro"'),
            document.fonts.load('700 28px "Be Vietnam Pro"'),
            document.fonts.load('800 46px "Be Vietnam Pro"'),
          ])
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

      // Warm sunlit parchment background with subtle radial highlight
      const bgGrad = g.createRadialGradient(W / 2, H / 2 - 40, 80, W / 2, H / 2, 760)
      bgGrad.addColorStop(0, '#fffdf7')
      bgGrad.addColorStop(1, '#fbf3e0')
      g.fillStyle = bgGrad
      g.fillRect(0, 0, W, H)

      // Signature prototype double frame
      g.strokeStyle = '#a91f2b'
      g.lineWidth = 10
      g.strokeRect(30, 30, W - 60, H - 60)
      g.strokeStyle = '#e5b84c'
      g.lineWidth = 4
      g.strokeRect(52, 52, W - 104, H - 104)

      // Delicate geometric corner accents
      g.fillStyle = '#e5b84c'
      for (const [cx, cy] of [
        [72, 72],
        [W - 72, 72],
        [72, H - 72],
        [W - 72, H - 72],
      ] as const) {
        g.beginPath()
        g.moveTo(cx, cy - 8)
        g.lineTo(cx + 8, cy)
        g.lineTo(cx, cy + 8)
        g.lineTo(cx - 8, cy)
        g.closePath()
        g.fill()
      }

      g.textAlign = 'center'
      const drawCentered = (txt: string, y: number, font: string, color: string) => {
        g.font = font
        g.fillStyle = color
        g.fillText(txt, W / 2, y)
      }

      // Emblem medallion
      g.beginPath()
      g.arc(W / 2, 114, 34, 0, Math.PI * 2)
      g.fillStyle = '#fff3d2'
      g.fill()
      g.lineWidth = 2.5
      g.strokeStyle = '#e5b84c'
      g.stroke()

      drawCentered('★', 130, `800 44px ${F}`, '#c89122')
      drawCentered('CHỨNG NHẬN HOÀN THÀNH', 198, `800 46px ${F}`, '#671923')
      drawCentered('HÀNH TRÌNH KẾT NỐI NĂM CHÂU', 242, `700 22px ${F}`, '#7d6359')
      drawCentered('Chứng nhận Sứ giả Hòa bình', 310, `600 24px ${F}`, '#3a3034')

      // Auto-scale & wrap long Vietnamese names with diacritics cleanly
      let fontSize = 62
      g.font = `800 ${fontSize}px ${F}`
      while (fontSize > 38 && g.measureText(displayName).width > W - 220) {
        fontSize -= 2
        g.font = `800 ${fontSize}px ${F}`
      }
      const nameLines = wrapLines(g, displayName, W - 200).slice(0, 2)
      g.fillStyle = '#a91f2b'
      if (nameLines.length === 1) {
        g.fillText(nameLines[0]!, W / 2, 404)
      } else {
        g.font = `800 38px ${F}`
        g.fillText(nameLines[0]!, W / 2, 378)
        g.fillText(nameLines[1]!, W / 2, 426)
      }

      // Ornamental gold divider line
      g.fillStyle = '#e5b84c'
      g.fillRect(W / 2 - 270, 448, 540, 3)

      const rankSuffix = rank !== null ? ` · Hạng #${rank}` : ''
      drawCentered(`MSSV: ${mssv}${rankSuffix}`, 496, `700 28px ${F}`, '#28232a')

      const achievementLine =
        finishReason === 'host_early'
          ? `đã tham gia phiên học (${committedQuizCount}/15 câu · ${earnedBadgesCount}/5 huy hiệu) với tổng điểm`
          : 'đã hoàn thành 5 chặng và các thử thách đoàn kết với tổng điểm'
      drawCentered(achievementLine, 558, `600 23px ${F}`, '#3f3538')

      drawCentered(`${totalScore} điểm`, 646, `800 74px ${F}`, '#a91f2b')
      drawCentered('Chúc bạn đã giữ được hòa bình!', 724, `800 32px ${F}`, '#206848')
      drawCentered('Hòa bình bắt đầu từ đoàn kết.', 764, `600 21px ${F}`, '#5e534f')
      drawCentered(new Date().toLocaleDateString('vi-VN'), 804, `600 18px ${F}`, '#756660')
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
          <GameIcon name="download" size={15} />
          TẢI CHỨNG NHẬN PNG
        </button>
      </div>
    </div>
  )
}
