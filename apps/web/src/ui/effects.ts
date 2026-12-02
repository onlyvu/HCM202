export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function triggerConfetti(count = 28): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  const emojis = ['🎊', '✨', '🕊️', '🎋', '⭐', '🌟']
  for (let k = 0; k < count; k++) {
    const el = document.createElement('span')
    el.className = 'confetti'
    el.textContent = emojis[k % emojis.length] ?? '✨'
    el.style.left = `${Math.random() * 100}vw`
    el.style.animationDuration = `${1.8 + Math.random() * 1.8}s`
    el.style.animationDelay = `${Math.random() * 0.45}s`
    document.body.appendChild(el)
    window.setTimeout(() => el.remove(), 4200)
  }
}

export function triggerFloatingPoints(text: string, negative = false): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  const el = document.createElement('div')
  el.className = `float-pts${negative ? ' neg' : ''}`
  el.textContent = text
  el.style.left = '50%'
  el.style.top = '55%'
  el.style.marginLeft = '-40px'
  document.body.appendChild(el)
  window.setTimeout(() => el.remove(), 1100)
}
