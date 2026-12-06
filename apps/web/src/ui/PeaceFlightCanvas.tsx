import React, { useEffect, useRef } from 'react'
import { prefersReducedMotion } from './effects.ts'

export type PeaceFlightVisualMode = 'cruise' | 'radar_1' | 'radar_2' | 'clear' | 'turbulence'

export interface PeaceFlightCanvasProps {
  mode: PeaceFlightVisualMode
  passengerCount: number
  compact?: boolean
}

export function PeaceFlightCanvas({
  mode,
  passengerCount,
  compact = false,
}: PeaceFlightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const modeRef = useRef(mode)
  modeRef.current = mode

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = 920
    const H = compact ? 156 : 196
    const reduced = prefersReducedMotion()
    let rafId = 0

    const drawCloud = (cx: number, cy: number, s: number, color: string) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(s, s)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, 20, 0, Math.PI * 2)
      ctx.arc(24, -6, 25, 0, Math.PI * 2)
      ctx.arc(50, -1, 19, 0, Math.PI * 2)
      ctx.arc(25, 8, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const draw = (nowMs: number) => {
      const m = modeRef.current
      const t = reduced ? 0 : nowMs / 1000
      const isStorm = m === 'turbulence'
      const isClear = m === 'clear'
      const isRadar = m === 'radar_1' || m === 'radar_2'

      ctx.save()
      if (isStorm && !reduced) {
        const sx = Math.sin(t * 36) * 2.8
        const sy = Math.cos(t * 29) * 2.2
        ctx.translate(sx, sy)
      }

      // 1. Sky backdrop gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H)
      if (isStorm) {
        sky.addColorStop(0, '#36324a')
        sky.addColorStop(0.6, '#5c4b62')
        sky.addColorStop(1, '#8c6966')
      } else if (isClear) {
        sky.addColorStop(0, '#b5e3d8')
        sky.addColorStop(0.52, '#fff2c9')
        sky.addColorStop(1, '#fce09e')
      } else {
        sky.addColorStop(0, '#9bd3d0')
        sky.addColorStop(0.55, '#dff2ec')
        sky.addColorStop(1, '#fdf0d5')
      }
      ctx.fillStyle = sky
      ctx.fillRect(-6, -6, W + 12, H + 12)

      // Sun or distant lightning flash
      if (!isStorm) {
        const sunX = 780
        const sunY = compact ? 42 : 50
        const sunG = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, isClear ? 110 : 72)
        sunG.addColorStop(0, 'rgba(255, 240, 178, 0.9)')
        sunG.addColorStop(0.5, 'rgba(245, 201, 93, 0.35)')
        sunG.addColorStop(1, 'rgba(245, 201, 93, 0)')
        ctx.fillStyle = sunG
        ctx.beginPath()
        ctx.arc(sunX, sunY, isClear ? 110 : 72, 0, Math.PI * 2)
        ctx.fill()
      } else if (!reduced && Math.sin(t * 5.2) > 0.94) {
        ctx.fillStyle = 'rgba(255, 245, 200, 0.22)'
        ctx.fillRect(0, 0, W, H)
      }

      // 2. Parallax Clouds Layer 1 (far, slow)
      const speedMult = isStorm ? 2.1 : isRadar ? 1.35 : 1
      const farColor = isStorm ? 'rgba(62, 54, 78, 0.65)' : 'rgba(255, 255, 255, 0.55)'
      for (let i = 0; i < 4; i++) {
        const x = W + 120 - (((i * 270 + t * 34 * speedMult) % (W + 240)))
        drawCloud(x, compact ? 42 + (i % 2) * 28 : 52 + (i % 2) * 34, 0.72, farColor)
      }

      // Wind speed lines
      ctx.strokeStyle = isStorm ? 'rgba(255, 232, 224, 0.28)' : 'rgba(255, 255, 255, 0.45)'
      ctx.lineWidth = 1.6
      for (let i = 0; i < 6; i++) {
        const lx = W + 80 - (((i * 190 + t * 210 * speedMult) % (W + 180)))
        const ly = 24 + i * ((H - 44) / 6)
        ctx.beginPath()
        ctx.moveTo(lx, ly)
        ctx.lineTo(lx + (isStorm ? 64 : 44), ly)
        ctx.stroke()
      }

      // 3. Peace Airliner 2D Sprite in Flight
      const planeX = W * 0.45
      const planeY = H * 0.54 + (reduced ? 0 : Math.sin(t * (isStorm ? 6.5 : 2.3)) * (isStorm ? 7 : 5))
      const pitch = reduced ? 0 : Math.cos(t * (isStorm ? 5.2 : 2.3)) * (isStorm ? 0.08 : 0.03)

      // Contrail ribbons behind the plane
      ctx.save()
      const contrailGrad = ctx.createLinearGradient(planeX - 280, planeY, planeX - 52, planeY)
      contrailGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
      contrailGrad.addColorStop(1, isClear ? 'rgba(255, 240, 175, 0.8)' : 'rgba(255, 255, 255, 0.68)')
      ctx.strokeStyle = contrailGrad
      ctx.lineWidth = 5
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(planeX - 58, planeY + 4)
      ctx.quadraticCurveTo(planeX - 150, planeY + 6 + Math.sin(t * 4) * 4, planeX - 270, planeY + 10)
      ctx.stroke()
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.moveTo(planeX - 42, planeY - 14)
      ctx.quadraticCurveTo(planeX - 130, planeY - 12 - Math.sin(t * 4) * 3, planeX - 230, planeY - 16)
      ctx.stroke()
      ctx.restore()

      // Radar sweep cone ahead of nose when clues are unlocked!
      if (isRadar) {
        const sweepRadius = m === 'radar_2' ? 148 : 108
        const pulse = reduced ? 0.4 : (t * 0.9) % 1
        ctx.save()
        ctx.translate(planeX + 74, planeY + 2)
        const radGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, sweepRadius)
        radGrad.addColorStop(0, 'rgba(38, 166, 134, 0.42)')
        radGrad.addColorStop(1, 'rgba(38, 166, 134, 0)')
        ctx.fillStyle = radGrad
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.arc(0, 0, sweepRadius, -0.42, 0.42)
        ctx.closePath()
        ctx.fill()

        ctx.strokeStyle = 'rgba(38, 166, 134, 0.55)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(0, 0, sweepRadius * pulse, -0.4, 0.4)
        ctx.stroke()
        ctx.restore()
      }

      // Draw aircraft body
      ctx.save()
      ctx.translate(planeX, planeY)
      ctx.rotate(pitch)
      const s = compact ? 0.86 : 1
      ctx.scale(s, s)

      // Far wing (back)
      ctx.fillStyle = '#d49a3a'
      ctx.strokeStyle = '#6c3829'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(-8, -8)
      ctx.lineTo(-28, -36)
      ctx.lineTo(-8, -36)
      ctx.lineTo(18, -8)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Tail fin (crimson with gold olive dot)
      ctx.fillStyle = '#b71c1c'
      ctx.beginPath()
      ctx.moveTo(-74, -4)
      ctx.lineTo(-90, -34)
      ctx.lineTo(-68, -34)
      ctx.lineTo(-48, -6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Olive sprig motif on tail
      ctx.fillStyle = '#f5c95d'
      ctx.beginPath()
      ctx.ellipse(-74, -20, 7, 3, -0.4, 0, Math.PI * 2)
      ctx.fill()

      // Main fuselage
      const bodyG = ctx.createLinearGradient(0, -18, 0, 20)
      bodyG.addColorStop(0, '#fffefb')
      bodyG.addColorStop(0.65, '#f6e8cb')
      bodyG.addColorStop(1, '#e2c99c')
      ctx.fillStyle = bodyG
      ctx.beginPath()
      ctx.moveTo(-78, -2)
      ctx.bezierCurveTo(-56, -18, 28, -20, 68, -6)
      ctx.bezierCurveTo(84, -1, 86, 8, 68, 14)
      ctx.bezierCurveTo(26, 22, -48, 18, -78, 8)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Crimson racing livery stripe
      ctx.strokeStyle = '#b71c1c'
      ctx.lineWidth = 4.2
      ctx.beginPath()
      ctx.moveTo(-70, 5)
      ctx.quadraticCurveTo(4, 9, 74, 4)
      ctx.stroke()

      // Cockpit windshield
      ctx.fillStyle = '#2d6e68'
      ctx.strokeStyle = '#6c3829'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(46, -11)
      ctx.quadraticCurveTo(64, -9, 71, -2)
      ctx.lineTo(48, -2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Cabin porthole windows
      for (let w = 0; w < 5; w++) {
        ctx.fillStyle = isClear ? '#ffe999' : '#539e8d'
        ctx.beginPath()
        ctx.arc(-34 + w * 18, -4, 4.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // Near wing (front) + spinning propeller nacelle
      ctx.fillStyle = '#f2bc57'
      ctx.beginPath()
      ctx.moveTo(-14, 7)
      ctx.lineTo(-34, 34)
      ctx.lineTo(-10, 34)
      ctx.lineTo(22, 9)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Propeller spinner & animated motion disc
      ctx.fillStyle = '#b71c1c'
      ctx.beginPath()
      ctx.roundRect(14, 8, 16, 9, 4)
      ctx.fill()
      ctx.stroke()
      const propH = reduced ? 16 : 12 + Math.abs(Math.sin(t * 42)) * 10
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(32, 12.5 - propH)
      ctx.lineTo(32, 12.5 + propH)
      ctx.stroke()

      // Beacon strobe on top of fuselage
      const strobeOn = isStorm ? Math.sin(t * 14) > 0 : Math.sin(t * 4) > 0.65
      if (strobeOn) {
        ctx.fillStyle = isStorm ? '#ff3b30' : '#f5c95d'
        ctx.beginPath()
        ctx.arc(-2, -17, 4.2, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.restore()

      // 4. Foreground fast clouds
      const nearColor = isStorm ? 'rgba(72, 62, 92, 0.78)' : 'rgba(255, 253, 248, 0.9)'
      for (let i = 0; i < 3; i++) {
        const x = W + 140 - (((i * 350 + t * 88 * speedMult) % (W + 280)))
        drawCloud(x, H - 14 - (i % 2) * 10, 1.05, nearColor)
      }

      // 5. Minimal clean HUD route pill (auto-sized for crisp readability on mobile & projector)
      const statusText = isStorm
        ? 'CẢNH BÁO NHIỄU ĐỘNG · CHUYẾN BAY HÒA BÌNH'
        : isClear
          ? 'HẠ CÁNH AN TOÀN · CHẶNG 2 → CHẶNG 3'
          : isRadar
            ? `RADAR ĐANG QUÉT · ${passengerCount} HÀNH KHÁCH`
            : `CHẶNG 2 → CHẶNG 3 · ${passengerCount} HÀNH KHÁCH`
      const hudFontSize = compact ? 16 : 14
      ctx.font = `700 ${hudFontSize}px "Oswald", "Be Vietnam Pro", sans-serif`
      const textWidth = ctx.measureText(statusText).width
      const pillW = Math.min(W - 28, textWidth + 28)
      const pillH = compact ? 32 : 30
      ctx.fillStyle = isStorm ? 'rgba(138, 22, 26, 0.9)' : 'rgba(42, 22, 22, 0.78)'
      ctx.beginPath()
      ctx.roundRect(14, 12, pillW, pillH, pillH / 2)
      ctx.fill()
      ctx.fillStyle = '#fff5c4'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(statusText, 28, 12 + pillH / 2)

      ctx.restore()

      if (!reduced) {
        rafId = window.requestAnimationFrame(draw)
      }
    }

    draw(performance.now())
    return () => window.cancelAnimationFrame(rafId)
  }, [compact, passengerCount])

  return (
    <div
      className={`peace-flight-canvas-wrap mode-${mode}`}
      data-testid="peace-flight-sky-canvas"
    >
      <canvas
        ref={canvasRef}
        width={920}
        height={compact ? 156 : 196}
        className="peace-flight-canvas"
        aria-label="Cảnh 2D Chuyến bay Hòa bình đang bay xuyên mây"
      />
    </div>
  )
}
