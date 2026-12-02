interface Bucket {
  count: number
  resetAt: number
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>()
  private readonly maxHits: number
  private readonly windowMs: number

  constructor(maxHits: number, windowMs: number) {
    this.maxHits = maxHits
    this.windowMs = windowMs
  }

  allow(key: string, nowMs: number): boolean {
    if (this.buckets.size > 10_000) {
      for (const [k, b] of this.buckets.entries()) {
        if (nowMs >= b.resetAt) this.buckets.delete(k)
      }
    }
    const existing = this.buckets.get(key)
    if (!existing || nowMs >= existing.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: nowMs + this.windowMs })
      return true
    }
    if (existing.count >= this.maxHits) {
      return false
    }
    existing.count += 1
    return true
  }
}
