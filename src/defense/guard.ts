import type { Pet } from '../progress/types.ts'
import type { Foe } from './battle.ts'

export function guardStats(pet: Pet) {
  return { attack: 4 + 2 * pet.level, defense: 1 + pet.level }
}

export const symbols = ['sword', 'shield', 'bolt', 'star'] as const
type Symbol = (typeof symbols)[number]
export type Guard = ReturnType<typeof guardStats>
export const killReward = (foe: Foe) => (foe === 'boss' ? 25 : 4)

// One decision per breach. Only the battle clock advances it, never the renderer.
export class Clash {
  foe: Foe
  hp: number
  reels: Symbol[]
  multiplier: number
  stops: number[]
  damage: number
  block: number
  counter: number
  result: 'kill' | 'repel' | 'breach'
  time = 0
  constructor(guard: Guard, foe: Foe, hp: number, random: () => number) {
    this.foe = foe
    this.hp = hp
    this.reels = Array.from({ length: 3 }, () => symbols[Math.floor(random() * symbols.length)])
    const distinct = new Set(this.reels).size
    this.multiplier = distinct === 1 ? 3 : distinct === 2 ? 1.5 : 1
    this.stops = [0.34, 0.61, this.reels[0] === this.reels[1] ? 1.32 : 0.9]
    const count = (icon: Symbol) => this.reels.filter((s) => s === icon).length
    const hits = count('sword') + count('bolt') + 2 * count('star')
    this.damage = Math.round(guard.attack * hits * this.multiplier)
    this.block = Math.round(guard.defense * (1 + count('shield') + count('bolt')) * this.multiplier)
    this.counter = Math.ceil(Math.max(0, hp - this.damage) / 2)
    this.result = this.damage >= hp ? 'kill' : this.block >= this.counter ? 'repel' : 'breach'
  }
  get landed() {
    return this.time >= this.stops[2] ? 3 : this.time >= this.stops[1] ? 2 : this.time >= this.stops[0] ? 1 : 0
  }
  get duration() {
    return this.stops[2] + (this.multiplier === 3 ? 1.25 : 0.92)
  }
  get reward() {
    if (this.result !== 'kill') return 0
    const bonus = this.multiplier === 3 ? 12 : this.multiplier === 1.5 ? 3 : 0
    return killReward(this.foe) + bonus
  }
}
