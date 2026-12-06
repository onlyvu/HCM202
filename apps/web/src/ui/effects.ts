export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vrot: number
  color: string
  shape: 'ribbon' | 'star' | 'leaf'
  life: number
  maxLife: number
}

const CONFETTI_COLORS = ['#a91f2b', '#f3c65e', '#267653', '#d6a83f', '#e05a47', '#4cb372'] as const

export function triggerConfetti(count = 42): void {
  if (typeof document === 'undefined' || typeof window === 'undefined' || prefersReducedMotion()) {
    return
  }

  const canvas = document.createElement('canvas')
  canvas.className = 'confetti-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = window.innerWidth
  const H = window.innerHeight
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = `${W}px`
  canvas.style.height = `${H}px`
  document.body.appendChild(canvas)

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return
  }
  ctx.scale(dpr, dpr)

  const shapes: ReadonlyArray<Particle['shape']> = ['ribbon', 'star', 'leaf']
  const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
    const fromLeft = idx % 2 === 0
    return {
      x: (0.1 + Math.random() * 0.8) * W,
      y: -14 - Math.random() * 140,
      vx: (fromLeft ? 1 : -1) * (0.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.4,
      vy: 2.2 + Math.random() * 3.8,
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.22,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length]!,
      shape: shapes[idx % shapes.length]!,
      life: 0,
      maxLife: 130 + Math.random() * 70,
    }
  })

  let rafId = 0
  const tick = () => {
    ctx.clearRect(0, 0, W, H)
    let alive = 0

    for (const p of particles) {
      p.life += 1
      if (p.life > p.maxLife || p.y > H + 30) continue
      alive += 1

      p.x += p.vx + Math.sin(p.life * 0.08 + p.rot) * 0.7
      p.y += p.vy
      p.vy = Math.min(6.4, p.vy + 0.055)
      p.rot += p.vrot

      const fade = p.life > p.maxLife * 0.72 ? Math.max(0, 1 - (p.life - p.maxLife * 0.72) / (p.maxLife * 0.28)) : 1
      ctx.save()
      ctx.globalAlpha = fade
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color

      if (p.shape === 'ribbon') {
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
      } else if (p.shape === 'leaf') {
        ctx.beginPath()
        ctx.ellipse(0, 0, p.size * 0.7, p.size * 0.3, 0, 0, Math.PI * 2)
        ctx.fill()
      } else {
        // 4-point heritage gold star
        const r = p.size * 0.65
        ctx.beginPath()
        ctx.moveTo(0, -r)
        ctx.lineTo(r * 0.32, -r * 0.32)
        ctx.lineTo(r, 0)
        ctx.lineTo(r * 0.32, r * 0.32)
        ctx.lineTo(0, r)
        ctx.lineTo(-r * 0.32, r * 0.32)
        ctx.lineTo(-r, 0)
        ctx.lineTo(-r * 0.32, -r * 0.32)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }

    if (alive > 0) {
      rafId = window.requestAnimationFrame(tick)
    } else {
      canvas.remove()
    }
  }

  rafId = window.requestAnimationFrame(tick)
  window.setTimeout(() => {
    window.cancelAnimationFrame(rafId)
    canvas.remove()
  }, 3600)
}

export function triggerFloatingPoints(text: string, negative = false): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  const el = document.createElement('div')
  el.className = `float-pts float-pts-badge${negative ? ' neg' : ''}`
  el.textContent = text
  el.style.left = '50%'
  el.style.top = '52%'
  el.style.transform = 'translateX(-50%)'
  document.body.appendChild(el)
  window.setTimeout(() => el.remove(), 1150)
}

export function triggerElementShake(el: HTMLElement | null): void {
  if (!el || prefersReducedMotion()) return
  el.classList.remove('ui-shake-hit')
  void el.offsetWidth
  el.classList.add('ui-shake-hit')
  window.setTimeout(() => el.classList.remove('ui-shake-hit'), 360)
}
