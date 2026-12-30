export type Difficulty = 1 | 2 | 3 | 4 | 5
export type Element = '불' | '물' | '풀' | '빛'
export type Rarity = 1 | 2 | 3 | 4 | 5 | 6
export type Slot = 'weapon' | 'armor' | 'charm' | 'boots' | 'cape'
export type Part = 'gate' | 'road' | 'home' | 'pad' | 'tree' | 'pond'
export interface Layout {
  columns: number
  rows: number
  path: number[]
  home: number | null
  trees: number[]
  ponds: number[]
}
export interface Gear {
  seed: number
  level: number
  locked: boolean
}
export interface Item {
  id: string
  name: string
  icon: string
  kind: 'gear' | 'material' | 'decor' | 'egg' | 'food'
  rarity: Rarity
  description: string
  slot?: Slot
  power?: number
  element?: Element
  storm?: boolean
}
export interface Species {
  id: string
  name: string
  icon: string
  element: Element
  rarity: Rarity
  power: number
}
export interface Pet {
  id: string
  level: number
  stars: number
  copies: number
}
export interface Recipe {
  id: string
  cost: Record<string, number>
  coins: number
}
export interface Area {
  id: string
  name: string
  icon: string
  element: Element
  power: number
  boss: string
  game: string
  score: number
  reward: string
}
export interface ScoreRecord {
  best: number
  last: number
  plays: number
  accuracy: number
  difficulty: Difficulty
}
export interface Attempt {
  score: number
  difficulty: Difficulty
}
export interface GameState {
  version: 2
  name: string
  customName?: boolean
  xp: number
  coins: number
  shards: number
  pity: number
  records: Record<string, ScoreRecord>
  history: Record<string, Attempt[]>
  inventory: Record<string, number>
  gear: Record<string, Gear[]>
  millSince: number | null
  equipped: Partial<Record<Slot, string>>
  pets: Record<string, Pet>
  team: string[]
  decor: (string | null)[]
  codex: string[]
  daily: { date: string; games: string[]; claimed: boolean }
  cleared: string[]
  defended: string[]
  island: { parts: Record<Part, number>; layouts: Layout[]; current: number }
  pendingBoss: string | null
}
export type Action =
  | { type: 'layout'; layout: Layout }
  | { type: 'selectMap'; index: number }
  | { type: 'makePart'; id: Part }
  | { type: 'name'; name: string }
  | {
      type: 'play'
      game: string
      difficulty: Difficulty
      score: number
      accuracy: number
      bestCombo?: number
      chains?: number
    }
  | { type: 'equip' | 'lock'; id: string; index?: number }
  | { type: 'build'; id: string }
  | { type: 'mill' }
  | { type: 'hatch' }
  | { type: 'train' | 'evolve' | 'team' | 'craft' | 'fuse' | 'explore' | 'defend'; id: string }
  | { type: 'place'; slot: number; id: string | null }
  | { type: 'daily' | 'cancelBoss' }
export interface Result {
  state: GameState
  ok: boolean
  message: string
  loot?: {
    xp: number
    coins: number
    shards: number
    items: Record<string, number>
    boss?: string
    bonuses?: string[]
  }
  grade?: Rarity
}
export interface Options {
  rng?: () => number
  now?: () => Date
}
