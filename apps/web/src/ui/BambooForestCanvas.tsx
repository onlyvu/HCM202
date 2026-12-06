import React, { useEffect, useRef } from 'react'
import { prefersReducedMotion } from './effects.ts'

export interface BambooForestCanvasProps {
  completedTrees: number
  totalTrees: number
  celebration?: boolean
}

interface TreeSlot {
  x: number
  baseY: number
  scale: number
  phase: number
  layer: number
}

function buildTreeSlots(total: number): TreeSlot[] {
  const count = Math.max(1, Math.min(50, total))
  const slots: TreeSlot[] = []
  // Distribute trees organically across 3 depth rows on the hillside
  const rows = count <= 12 ? 1 : count <= 28 ? 2 : 3
  for (let i = 0; i < count; i++) {
    const row = i % rows
    const inRow = Math.floor(i / rows)
    const perRow = Math.ceil((count - row) / rows)
    const spanX = 820
    const startX = 50
    const step = perRow > 1 ? spanX / (perRow - 1) : 0
    // Deterministic gentle jitter so trees feel handcrafted, not robotic
    const jitter = Math.sin(i * 12.9898) * 14
    const x = perRow === 1 ? 460 : Math.max(42, Math.min(878, startX + inRow * step + (row === 1 ? step * 0.35 : 0) + jitter))
    const baseY = row === 0 ? 236 : row === 1 ? 214 : 196
    const scale = row === 0 ? 1 : row === 1 ? 0.86 : 0.74
    slots.push({
      x,
      baseY,
      scale,
      phase: (i * 0.73) % (Math.PI * 2),
      layer: rows - 1 - row,
    })
  }
  return slots.sort((a, b) => a.baseY - b.baseY)
}

export function BambooForestCanvas({
  completedTrees,
  totalTrees,
  celebration = false,
}: BambooForestCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const growthRef = useRef<number[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = 920
    const H = 270
    const slots = buildTreeSlots(totalTrees)
    const reduced = prefersReducedMotion()

    if (growthRef.current.length !== slots.length) {
      growthRef.current = slots.map((_, idx) => (idx < completedTrees ? 1 : 0))
    }

    let rafId = 0

    const drawScene = (nowMs: number) => {
      const t = reduced ? 0 : nowMs / 1000

      // 1. Warm sunlit sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, celebration ? '#fff3cf' : '#e6f4ea')
      sky.addColorStop(0.62, '#fff9eb')
      sky.addColorStop(1, '#f4ebd4')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, W, H)

      // Soft sun disc + diagonal warm sunbeams
      const sunGrad = ctx.createRadialGradient(780, 56, 8, 780, 56, 78)
      sunGrad.addColorStop(0, 'rgba(243, 198, 94, 0.58)')
      sunGrad.addColorStop(1, 'rgba(243, 198, 94, 0)')
      ctx.fillStyle = sunGrad
      ctx.beginPath()
      ctx.arc(780, 56, 78, 0, Math.PI * 2)
      ctx.fill()

      ctx.save()
      ctx.fillStyle = celebration ? 'rgba(255, 240, 178, 0.14)' : 'rgba(255, 248, 220, 0.08)'
      for (let b = 0; b < 3; b++) {
        ctx.beginPath()
        ctx.moveTo(640 + b * 75, 0)
        ctx.lineTo(705 + b * 75, 0)
        ctx.lineTo(540 + b * 90, H)
        ctx.lineTo(460 + b * 90, H)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()

      // 2. Stylized drifting 2D clouds
      const drawCloud = (cx: number, cy: number, s: number) => {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(s, s)
        ctx.fillStyle = 'rgba(255, 253, 248, 0.84)'
        ctx.beginPath()
        ctx.arc(0, 0, 18, 0, Math.PI * 2)
        ctx.arc(20, -4, 22, 0, Math.PI * 2)
        ctx.arc(42, 0, 16, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      const c1 = ((120 + t * 9) % (W + 140)) - 70
      const c2 = ((520 + t * 6.5) % (W + 140)) - 70
      drawCloud(c1, 46, 0.92)
      drawCloud(c2, 68, 0.72)

      // 3. Layered misty hills
      ctx.fillStyle = '#c8dfc7'
      ctx.beginPath()
      ctx.moveTo(0, 195)
      ctx.quadraticCurveTo(220, 132, 460, 174)
      ctx.quadraticCurveTo(700, 130, W, 182)
      ctx.lineTo(W, H)
      ctx.lineTo(0, H)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#9ec796'
      ctx.beginPath()
      ctx.moveTo(0, 212)
      ctx.quadraticCurveTo(280, 168, 560, 198)
      ctx.quadraticCurveTo(760, 178, W, 206)
      ctx.lineTo(W, H)
      ctx.lineTo(0, H)
      ctx.closePath()
      ctx.fill()

      // Rich foreground terrace & soil
      ctx.fillStyle = '#6da058'
      ctx.beginPath()
      ctx.moveTo(0, 226)
      ctx.quadraticCurveTo(460, 206, W, 228)
      ctx.lineTo(W, H)
      ctx.lineTo(0, H)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#8b5e3c'
      ctx.fillRect(0, 244, W, 26)
      ctx.fillStyle = '#5c8c49'
      ctx.fillRect(0, 242, W, 5)

      // 4. Draw each bamboo stalk or sprout
      slots.forEach((slot, idx) => {
        const target = idx < completedTrees ? 1 : 0
        const current = growthRef.current[idx] ?? target
        const next = reduced ? target : current + (target - current) * 0.12
        growthRef.current[idx] = Math.abs(target - next) < 0.005 ? target : next

        const sway = reduced ? 0 : Math.sin(t * 1.8 + slot.phase) * (celebration ? 4.5 : 2.6)
        const s = slot.scale

        if (next < 0.08) {
          // Waiting bamboo shoot (măng non)
          ctx.save()
          ctx.translate(slot.x, slot.baseY)
          ctx.scale(s, s)
          ctx.fillStyle = '#7da968'
          ctx.beginPath()
          ctx.moveTo(-6, 0)
          ctx.quadraticCurveTo(0, -24, 6, 0)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = '#a4ca8e'
          ctx.beginPath()
          ctx.moveTo(-3, 0)
          ctx.quadraticCurveTo(0, -15, 3, 0)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
          return
        }

        // Full 6-node growing bamboo culm
        const segCount = 6
        const segH = 22 * s * next
        const segW = 11 * s
        let px = slot.x
        let py = slot.baseY

        for (let seg = 0; seg < segCount; seg++) {
          const bend = sway * ((seg + 1) / segCount) * ((seg + 1) / segCount)
          const nx = slot.x + bend
          const ny = py - segH

          ctx.save()
          ctx.translate((px + nx) / 2, (py + ny) / 2)
          ctx.rotate(Math.atan2(nx - px, segH))

          // Main culm body
          ctx.fillStyle = seg % 2 === 0 ? '#2e8555' : '#35935f'
          ctx.fillRect(-segW / 2, -segH / 2, segW, segH - 1.2)
          // Specular highlight stripe
          ctx.fillStyle = '#75c994'
          ctx.fillRect(-segW / 2 + 2, -segH / 2, Math.max(2, segW * 0.24), segH - 1.2)
          // Bamboo node ring
          ctx.fillStyle = '#1e5737'
          ctx.fillRect(-segW / 2 - 1.5, -segH / 2, segW + 3, 2.5)
          ctx.restore()

          // Side leaves on upper segments
          if (seg >= 2 && next > 0.6) {
            const leafDir = (seg + idx) % 2 === 0 ? 1 : -1
            ctx.save()
            ctx.translate(nx + leafDir * (segW * 0.4), ny + 2)
            ctx.rotate(leafDir * (0.55 + Math.sin(t * 2.4 + slot.phase + seg) * 0.08))
            ctx.fillStyle = '#4cb372'
            ctx.beginPath()
            ctx.ellipse(leafDir * 9 * s, 0, 10 * s, 3.3 * s, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
          }

          px = nx
          py = ny
        }

        // Crown cluster at top of completed tree
        if (next > 0.7) {
          const crownLeaves: ReadonlyArray<[number, number, number]> = [
            [-9, -3, -0.55],
            [9, -4, 0.55],
            [0, -11, 0],
          ]
          for (const [dx, dy, rot] of crownLeaves) {
            ctx.save()
            ctx.translate(px + dx * s, py + dy * s)
            ctx.rotate(rot + sway * 0.025)
            ctx.fillStyle = '#53bd79'
            ctx.beginPath()
            ctx.ellipse(0, 0, 4.2 * s, 12 * s, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
          }
        }
      })

      // 5. Golden pollen sparkles during celebration or high completion
      if (!reduced && (celebration || completedTrees > 0)) {
        const sparkCount = celebration ? 18 : Math.min(10, completedTrees)
        for (let k = 0; k < sparkCount; k++) {
          const sx = ((k * 97 + t * 18) % (W - 40)) + 20
          const sy = 50 + ((k * 53 + Math.sin(t * 1.4 + k) * 28) % 150)
          const alpha = 0.25 + 0.45 * Math.abs(Math.sin(t * 2 + k))
          ctx.fillStyle = `rgba(243, 198, 94, ${alpha.toFixed(2)})`
          ctx.beginPath()
          ctx.arc(sx, sy, celebration ? 3 : 2.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(drawScene)
      }
    }

    drawScene(performance.now())
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [completedTrees, totalTrees, celebration])

  return (
    <div className="bamboo-forest-frame">
      <canvas
        ref={canvasRef}
        width={920}
        height={270}
        className="bamboo-forest-canvas"
        role="img"
        aria-label={`Rừng tre hòa bình của lớp: ${completedTrees} trên ${Math.max(1, totalTrees)} cây tre đã hoàn thành`}
      />
    </div>
  )
}
