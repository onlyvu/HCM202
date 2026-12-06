import React, { useEffect, useRef } from 'react'
import type { LobbyEmoteBroadcast, ProjectorLobbyTag } from '../../../../packages/contracts/index.ts'
import { prefersReducedMotion } from './effects.ts'

export interface LobbyPlazaCanvasProps {
  participants: ReadonlyArray<ProjectorLobbyTag>
  recentEmotes: ReadonlyArray<LobbyEmoteBroadcast>
  compact?: boolean
}

const SCARF_COLORS = ['#c62828', '#207552', '#d49424', '#2b5899', '#8a3f92', '#1c7c73'] as const

function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

function shortLabel(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 2) return name.slice(0, 14)
  return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`.slice(0, 14)
}

export function LobbyPlazaCanvas({
  participants,
  recentEmotes,
  compact = false,
}: LobbyPlazaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const emotesRef = useRef(recentEmotes)
  emotesRef.current = recentEmotes
  const participantsRef = useRef(participants)
  participantsRef.current = participants

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = 920
    const H = compact ? 220 : 286
    const reduced = prefersReducedMotion()
    let rafId = 0

    const drawDove = (x: number, y: number, scale: number, flap: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.fillStyle = '#fffdf8'
      ctx.strokeStyle = '#c89b3c'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.ellipse(0, 0, 12, 6, -0.15, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      // Left & right wings flapping
      ctx.beginPath()
      ctx.moveTo(-2, -2)
      ctx.quadraticCurveTo(-10, -16 - flap * 7, -19, -4 - flap * 4)
      ctx.quadraticCurveTo(-8, 0, -2, -2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(4, -2)
      ctx.quadraticCurveTo(10, -15 + flap * 5, 18, -5 + flap * 3)
      ctx.quadraticCurveTo(10, 0, 4, -2)
      ctx.fill()
      ctx.stroke()
      // Beak
      ctx.fillStyle = '#d99824'
      ctx.beginPath()
      ctx.moveTo(11, -2)
      ctx.lineTo(16, 0)
      ctx.lineTo(11, 2)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const drawLantern = (x: number, y: number, scale: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 20)
      glow.addColorStop(0, 'rgba(255, 224, 130, 0.72)')
      glow.addColorStop(1, 'rgba(255, 224, 130, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(0, 0, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#d92b2b'
      ctx.strokeStyle = '#f3c65e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(-9, -11, 18, 22, 8)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#f3c65e'
      ctx.fillRect(-5, -13, 10, 3)
      ctx.fillRect(-4, 11, 8, 3)
      ctx.restore()
    }

    const drawOlive = (x: number, y: number, scale: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.strokeStyle = '#246b48'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(-12, 8)
      ctx.quadraticCurveTo(0, 0, 12, -8)
      ctx.stroke()
      ctx.fillStyle = '#3da36c'
      for (const [lx, ly, rot] of [
        [-6, 3, -0.6],
        [0, -2, 0.55],
        [7, -6, -0.5],
      ] as const) {
        ctx.save()
        ctx.translate(lx, ly)
        ctx.rotate(rot)
        ctx.beginPath()
        ctx.ellipse(0, 0, 7, 3.2, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      ctx.restore()
    }

    const drawWaveStar = (x: number, y: number, scale: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.fillStyle = '#f5c95d'
      ctx.strokeStyle = '#9e1b1e'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 12 : 5.5
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    const draw = (nowMs: number) => {
      const t = reduced ? 0 : nowMs / 1000
      const nowWall = Date.now()

      // 1. Clean warm sunlit sky
      const sky = ctx.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, '#dff0eb')
      sky.addColorStop(0.58, '#fffaf0')
      sky.addColorStop(1, '#f7e9cc')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, W, H)

      // Subtle sun disc
      const sun = ctx.createRadialGradient(780, 52, 8, 780, 52, 76)
      sun.addColorStop(0, 'rgba(245, 201, 93, 0.55)')
      sun.addColorStop(1, 'rgba(245, 201, 93, 0)')
      ctx.fillStyle = sun
      ctx.beginPath()
      ctx.arc(780, 52, 76, 0, Math.PI * 2)
      ctx.fill()

      // Soft clouds
      const drawCloud = (cx: number, cy: number, s: number) => {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(s, s)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.beginPath()
        ctx.arc(0, 0, 16, 0, Math.PI * 2)
        ctx.arc(18, -5, 20, 0, Math.PI * 2)
        ctx.arc(38, 0, 15, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      drawCloud(((110 + t * 10) % (W + 130)) - 65, 42, 0.9)
      drawCloud(((520 + t * 7) % (W + 130)) - 65, 62, 0.72)

      // Minimal Departure Archway in background
      const horizonY = H - (compact ? 74 : 96)
      ctx.fillStyle = '#e7d5b5'
      ctx.beginPath()
      ctx.roundRect(W / 2 - 140, horizonY - 68, 280, 72, [140, 140, 0, 0])
      ctx.fill()
      ctx.fillStyle = '#f8efd9'
      ctx.beginPath()
      ctx.roundRect(W / 2 - 116, horizonY - 52, 232, 56, [116, 116, 0, 0])
      ctx.fill()

      // Subtle neutral decorative bunting
      ctx.strokeStyle = 'rgba(169, 31, 43, 0.25)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(40, 24)
      ctx.quadraticCurveTo(W / 2, 60, W - 40, 24)
      ctx.stroke()
      const flagColors = ['#c62828', '#f5c95d', '#247353']
      for (let i = 0; i < 11; i++) {
        const u = (i + 1) / 12
        const fx = 40 + (W - 80) * u
        const fy = 24 + 4 * u * (1 - u) * 36
        ctx.fillStyle = flagColors[i % flagColors.length]!
        ctx.globalAlpha = 0.78
        ctx.beginPath()
        ctx.moveTo(fx - 7, fy)
        ctx.lineTo(fx + 7, fy)
        ctx.lineTo(fx, fy + 13)
        ctx.closePath()
        ctx.fill()
      }
      ctx.globalAlpha = 1

      // Plaza stone terrace
      ctx.fillStyle = '#ead8b8'
      ctx.fillRect(0, horizonY, W, H - horizonY)
      ctx.fillStyle = '#d4bc92'
      ctx.fillRect(0, horizonY, W, 4)

      // Compass medallion etched on plaza floor
      ctx.save()
      ctx.translate(W / 2, horizonY + (H - horizonY) * 0.56)
      ctx.scale(1, 0.34)
      ctx.strokeStyle = 'rgba(158, 27, 30, 0.14)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(0, 0, 150, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, 96, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Active emotes lookup by participantId for bounce reaction
      const activeEmotes = emotesRef.current.filter((e) => nowWall - e.sentAt < 5600)
      const jumpingIds = new Map<string, number>()
      for (const em of activeEmotes) {
        const age = (nowWall - em.sentAt) / 1000
        if (age < 1.1) {
          jumpingIds.set(em.participantId, Math.abs(Math.sin(age * Math.PI * 2.5)) * 18)
        }
      }

      // Draw up to 36 visible 2D chibi envoys cleanly arranged across 2 rows
      const list = participantsRef.current.slice(0, 36)
      const envoyPos = new Map<string, { x: number; y: number }>()
      const rows = list.length <= 10 ? 1 : 2

      list.forEach((p, idx) => {
        const row = idx % rows
        const colIdx = Math.floor(idx / rows)
        const colsInRow = Math.ceil((list.length - row) / rows)
        const span = Math.min(780, Math.max(160, (colsInRow - 1) * 86))
        const startX = W / 2 - span / 2
        const x = colsInRow <= 1 ? W / 2 : startX + (colIdx / (colsInRow - 1)) * span
        const baseY =
          row === 0
            ? horizonY + (compact ? 42 : 58)
            : horizonY + (compact ? 22 : 30)
        const h = hashStr(p.participantId)
        const bob = reduced ? 0 : Math.sin(t * 2.6 + (h % 10)) * 2.5
        const jump = reduced ? 0 : (jumpingIds.get(p.participantId) ?? 0)
        const y = baseY - jump
        envoyPos.set(p.participantId, { x, y: baseY - 34 })

        const scale = rows === 2 && row === 1 ? 0.84 : 1
        const scarf = SCARF_COLORS[h % SCARF_COLORS.length]!

        ctx.save()
        ctx.translate(x, y)
        ctx.scale(scale, scale)

        // Ground shadow
        ctx.fillStyle = 'rgba(74, 34, 24, 0.16)'
        ctx.beginPath()
        ctx.ellipse(0, 4 + jump * 0.6, 15, 4.5, 0, 0, Math.PI * 2)
        ctx.fill()

        // Torso
        ctx.fillStyle = '#25324a'
        ctx.beginPath()
        ctx.roundRect(-11, -18 + bob * 0.4, 22, 20, 8)
        ctx.fill()

        // Scarf V
        ctx.fillStyle = scarf
        ctx.beginPath()
        ctx.moveTo(-8, -16 + bob * 0.4)
        ctx.lineTo(8, -16 + bob * 0.4)
        ctx.lineTo(0, -6 + bob * 0.4)
        ctx.closePath()
        ctx.fill()

        // Head
        ctx.fillStyle = '#ffe5cc'
        ctx.strokeStyle = '#6c4230'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(0, -27 + bob * 0.5, 12.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        // Hair cap
        ctx.fillStyle = '#36231e'
        ctx.beginPath()
        ctx.arc(0, -30 + bob * 0.5, 12.2, Math.PI * 1.05, Math.PI * 1.95)
        ctx.closePath()
        ctx.fill()

        // Eyes
        ctx.fillStyle = '#2b1d19'
        ctx.beginPath()
        ctx.arc(-4.2, -26 + bob * 0.5, 1.7, 0, Math.PI * 2)
        ctx.arc(4.2, -26 + bob * 0.5, 1.7, 0, Math.PI * 2)
        ctx.fill()

        // Online green dot
        if (p.online) {
          ctx.fillStyle = '#22a06b'
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(10, -16 + bob * 0.4, 3.4, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }

        // Clean short name label (only when <= 18 envoys so labels never overlap)
        if (list.length <= 18) {
          const label = shortLabel(p.displayName)
          ctx.font = '700 10.5px "Be Vietnam Pro", sans-serif'
          const tw = ctx.measureText(label).width
          ctx.fillStyle = 'rgba(255, 253, 247, 0.92)'
          ctx.strokeStyle = 'rgba(196, 162, 102, 0.65)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.roundRect(-tw / 2 - 6, 8, tw + 12, 16, 8)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = '#4a1d1f'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, 0, 16)
        }

        ctx.restore()
      })

      // 3. Flying real-time lobby emotes (Peace Doves, Lanterns, Olive Sprigs, Stars)
      for (const em of activeEmotes) {
        const ageSec = Math.max(0, (nowWall - em.sentAt) / 1000)
        const progress = Math.min(1, ageSec / 5.4)
        const origin = envoyPos.get(em.participantId) ?? {
          x: 160 + (hashStr(em.id) % (W - 320)),
          y: horizonY,
        }
        const ex = origin.x + Math.sin(ageSec * 2.6 + hashStr(em.id)) * 28 + (em.emote === 'dove' ? ageSec * 22 : 0)
        const ey = origin.y - progress * (H * 0.72)
        const alpha = progress > 0.75 ? Math.max(0, 1 - (progress - 0.75) / 0.25) : 1

        ctx.save()
        ctx.globalAlpha = alpha
        if (em.emote === 'dove') drawDove(ex, ey, 1.05, Math.sin(ageSec * 12))
        else if (em.emote === 'lantern') drawLantern(ex, ey, 0.95)
        else if (em.emote === 'olive') drawOlive(ex, ey, 1.05)
        else drawWaveStar(ex, ey, 1)

        // Small sender ribbon beneath flying emote
        const tag = shortLabel(em.displayName)
        ctx.font = '700 10px "Be Vietnam Pro", sans-serif'
        const tw = ctx.measureText(tag).width
        ctx.fillStyle = 'rgba(158, 27, 30, 0.88)'
        ctx.beginPath()
        ctx.roundRect(ex - tw / 2 - 6, ey + 15, tw + 12, 16, 8)
        ctx.fill()
        ctx.fillStyle = '#fff8e9'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(tag, ex, ey + 23)
        ctx.restore()
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(draw)
      }
    }

    draw(performance.now())
    return () => window.cancelAnimationFrame(rafId)
  }, [compact])

  return (
    <div className="lobby-plaza-stage" data-testid="lobby-plaza-canvas-wrap">
      <canvas
        ref={canvasRef}
        width={920}
        height={compact ? 220 : 286}
        className="lobby-plaza-canvas"
        aria-label={`Quảng trường 2D với ${participants.length} Sứ giả Hòa bình`}
      />
    </div>
  )
}
