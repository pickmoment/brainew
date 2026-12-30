import type { Point } from './battle.ts'

export const maxEnergy = 3
export const restSeconds = 5
export type CrewPhase = 'ready' | 'travel' | 'work' | 'return' | 'rest'

// A job reserves its fee and one energy at dispatch. It stays bound to the
// original object even if a tower slot is later reused.
export class Worker<T> {
  readonly position: Point
  phase: CrewPhase = 'ready'
  energy = maxEnergy
  progress = 0
  job?: { target: T; site: Point; fee: number }
  private readonly home: Point
  private readonly speed: number
  constructor(home: Point, speed: number) {
    this.home = home
    this.position = { ...home }
    this.speed = speed
  }
  get available() {
    return !this.job && this.energy > 0
  }
  dispatch(target: T, site: Point, fee: number) {
    if (!this.available) return false
    this.job = { target, site, fee }
    this.energy--
    this.phase = 'travel'
    this.progress = 0
    return true
  }
  recall() {
    if (!this.job) return 0
    const fee = this.job.fee
    this.job = undefined
    this.phase = 'return'
    this.progress = 0
    return fee
  }
  tick(dt: number): T | undefined {
    if (this.phase === 'ready') return
    if (this.phase === 'rest') {
      this.progress += dt / restSeconds
      if (this.progress >= 1 - 1e-9) {
        this.progress = 0
        if (++this.energy === maxEnergy) this.phase = 'ready'
      }
      return
    }
    if (this.phase === 'work') {
      this.progress += dt
      if (this.progress >= 1 - 1e-9) {
        const target = this.job!.target
        this.recall()
        return target
      }
      return
    }
    const dest = this.job?.site ?? this.home
    const dx = dest.x - this.position.x,
      dy = dest.y - this.position.y
    const length = Math.hypot(dx, dy)
    const step = this.speed * dt
    if (length <= step) {
      this.position.x = dest.x
      this.position.y = dest.y
      this.phase = this.job ? 'work' : 'rest'
    } else {
      this.position.x += (dx * step) / length
      this.position.y += (dy * step) / length
    }
  }
}
