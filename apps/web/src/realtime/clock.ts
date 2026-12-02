/**
 * Maintains synchronized server clock offset (serverTime - localTime) in milliseconds.
 */
export class ServerClock {
  private offsetMs = 0
  private synced = false

  sync(serverTimeMs: number, rttMs = 0): void {
    const estimatedServerNow = serverTimeMs + Math.round(rttMs / 2)
    const sampleOffset = estimatedServerNow - Date.now()
    if (!this.synced) {
      this.offsetMs = sampleOffset
      this.synced = true
    } else {
      // Smooth jitter while adapting quickly to real clock jumps
      this.offsetMs =
        Math.abs(sampleOffset - this.offsetMs) > 1000
          ? sampleOffset
          : Math.round(this.offsetMs * 0.7 + sampleOffset * 0.3)
    }
  }

  now(): number {
    return Date.now() + this.offsetMs
  }

  getOffsetMs(): number {
    return this.offsetMs
  }

  isSynced(): boolean {
    return this.synced
  }
}

export const globalServerClock = new ServerClock()
