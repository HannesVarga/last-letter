/** A simple token bucket per visitor, to keep floods away from the game. */
export class Limiter {
  private readonly buckets = new Map<string, { tokens: number; at: number }>()
  private readonly burst: number
  private readonly perSecond: number

  constructor(burst: number, perSecond: number) {
    this.burst = burst
    this.perSecond = perSecond
  }

  allow(who: string): boolean {
    const now = Date.now()
    const bucket = this.buckets.get(who) ?? { tokens: this.burst, at: now }
    bucket.tokens = Math.min(this.burst, bucket.tokens + ((now - bucket.at) / 1000) * this.perSecond)
    bucket.at = now
    this.buckets.set(who, bucket)
    if (bucket.tokens < 1) return false
    bucket.tokens--
    return true
  }

  sweep() {
    const now = Date.now()
    for (const [who, b] of this.buckets) if ((now - b.at) / 1000 > this.burst / this.perSecond) this.buckets.delete(who)
  }
}
