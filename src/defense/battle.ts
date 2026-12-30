import { Worker } from './crew.ts'
import { trainingPerks } from '../progress/mastery.ts'
import { AREAS, ITEMS } from '../progress/catalog.ts'
import { setCount } from '../progress/gear.ts'
import { Clash, guardStats, killReward } from './guard.ts'
import type { Area, GameState, Layout } from '../progress/types.ts'

export type Point = { x: number; y: number }
export const width = 264,
  height = 178
export const cellSize = 28
export const weapons = {
  leaf: { cost: 55, range: 55, damage: 9, delay: 0.35, color: '#b7ff3b' },
  ice: { cost: 65, range: 48, damage: 15, delay: 0.85, color: '#75faff' },
  fire: { cost: 80, range: 49, damage: 29, delay: 1.35, color: '#ff9931' },
  arc: { cost: 75, range: 58, damage: 17, delay: 0.79, color: '#c07aff' },
}
export type Kind = keyof typeof weapons
export type Mode = 'easy' | 'normal' | 'hard'
export type Priority = 'first' | 'special' | 'strong'
export type Tower = Point & {
  kind: Kind
  level: number
  delay: number
  spent: number
  armor: number
  disabled: number
  shots: number
  priority: Priority
}
export type Tunnel = { from: Point; to: Point; start: number; end: number; progress: number; open: boolean }
export type Foe = 'imp' | 'wing' | 'rock' | 'boss' | 'miner' | 'siege' | 'healer' | 'shell'
export type Enemy = Point & {
  type: Foe
  hp: number
  max: number
  speed: number
  dist: number
  // Only the sprite and its effects follow the passing lane.
  view: Point
  lane: number
  targetLane: number
  frost: number
  flash: number
  digging: boolean
  shortcut: boolean
  progress: number
  shield: number
  aim?: Tower
  windup: number
  skill: number
}
export type Effect = {
  type:
    | Kind
    | 'bolt'
    | 'reward'
    | 'leak'
    | 'build'
    | 'siege'
    | 'heal'
    | 'guard'
    | 'break'
    | 'dig'
    | 'shatter'
    | 'disable'
    | 'repair'
  from: Point
  to: Point
  level?: number
  big?: boolean
  amount?: number
  radius?: number
}
export const upgradeCost = (tower: Tower) => (tower.level === 1 ? 60 : 95)
export const maxArmor = 2
export const repairPerPoint: Record<Kind, number> = { leaf: 4, ice: 5, arc: 6, fire: 7 }
export const removalCost = 8
export const repairCost = (tower: Tower) => (maxArmor - tower.armor) * repairPerPoint[tower.kind]
export const refund = (tower: Tower) => Math.floor(tower.spent * 0.8)
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const waves = [
  'iiiiii',
  'iiisiisi',
  'iwiwiwiwi',
  'mriiishiiw',
  'wsibhiir',
  'cwwwiwcwwiww',
  'msirhicsiwhir',
  'cswwhiwwcishiiww',
  'mrchsrwrihrwc',
  'mswrcibhiswric',
]
export const waveCount = waves.length
const foes: Record<string, Foe> = {
  i: 'imp',
  w: 'wing',
  r: 'rock',
  b: 'boss',
  m: 'miner',
  c: 'siege',
  h: 'healer',
  s: 'shell',
}
const enemyStats = {
  imp: { hp: 1, speed: 38 },
  wing: { hp: 0.76, speed: 57 },
  rock: { hp: 2.1, speed: 29 },
  boss: { hp: 10, speed: 26 },
  miner: { hp: 1.55, speed: 37 },
  siege: { hp: 1.85, speed: 32 },
  healer: { hp: 0.88, speed: 39 },
  shell: { hp: 0.85, speed: 34 },
}
const moveSpeed = (enemy: Enemy) => enemy.speed * (enemy.frost ? 0.5 : 1)

function gap(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const k = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k)
}
export type Placement = { point: Point; error?: 'road' | 'edge' | 'tower' | 'scenery' | 'home' | 'limit' }
// Prefer a substantial bend early enough to defend the exit. Never cut through a tower.
function findTunnel(road: Point[], pads: Point[]): Tunnel | undefined {
  const samples: (Point & { at: number })[] = []
  let at = 0
  for (let i = 1; i < road.length; i++) {
    const a = road[i - 1],
      b = road[i],
      length = distance(a, b)
    for (let j = 0; j < length; j += 14)
      samples.push({ x: a.x + ((b.x - a.x) * j) / length, y: a.y + ((b.y - a.y) * j) / length, at: at + j })
    at += length
  }
  let best: Tunnel | undefined,
    score = 0
  for (let i = 1; i < samples.length; i++) {
    const from = samples[i]
    for (let j = i + 2; j < samples.length; j++) {
      const to = samples[j],
        span = to.at - from.at
      if (span > 230) break
      const length = distance(from, to),
        saved = span - length
      if (length > 116 || length < 19 || saved < 7 || at - to.at < 14) continue
      const value = saved - 0.23 * from.at - (from.at < 55 ? 49 : 0) - Math.abs(length - 70) * 0.45
      const weight = Math.max(1, saved * 0.04) + Math.max(0, value)
      if (weight <= score) continue
      if (pads.some((p) => gap(p, from, to) < 18)) continue
      score = weight
      best = { from, to, start: from.at, end: to.at, open: false, progress: 0 }
    }
  }
  return best
}

/** One battle uses a snapshot of permanent bonuses. Only the caller can award loot. */
export class Battle {
  readonly width: number = width
  readonly height: number = height
  readonly perks: ReturnType<typeof trainingPerks>
  readonly region: number
  readonly road: Point[]
  private readonly normals: Point[]
  readonly custom?: { trees: Point[]; ponds: Point[]; petSpaces: Point[] }
  readonly length: number
  readonly guard = { attack: 0, defense: 0 }
  private readonly clashes: Clash[] = []
  private readonly random: () => number
  get clash(): Clash | undefined {
    return this.clashes[0]
  }
  readonly storm: number
  readonly supplies: number
  readonly garden: number
  readonly towers: (Tower | null)[]
  enemies: Enemy[] = []
  phase: 'prep' | 'fight' | 'won' | 'lost' = 'prep'
  boonSeconds = 0
  wave = 1
  mode: Mode = 'normal'
  ward = 0
  wardCooldown = 0
  readonly mechanic: Worker<Tower>
  readonly ranger: Worker<Tunnel>
  sealed = false
  tunnel?: Tunnel
  private shortcut?: Tunnel
  lives: number
  funds: number
  kills = 0
  cooldown = 0
  reach = 0
  private spawned = 0
  private timer = 0
  private stun = 0
  effect: (fx: Effect) => void = () => {}
  constructor(state: GameState, area: Area, layout?: Layout, random = Math.random) {
    this.random = random
    for (const id of state.team) {
      const stats = guardStats(state.pets[id])
      this.guard.attack += stats.attack
      this.guard.defense += stats.defense
    }
    this.region = AREAS.findIndex((a) => a.id === area.id)
    if (layout && layout.home !== null) {
      const { columns, rows } = layout
      this.width = columns * cellSize + 12
      this.height = rows * cellSize + 10
      const cell = (index: number): Point => ({
        x: 6 + ((index % columns) + 0.5) * cellSize,
        y: 5 + (Math.floor(index / columns) + 0.5) * cellSize,
      })
      this.road = [...layout.path, layout.home].map(cell)
      const home = cell(layout.home)
      const used = new Set([...layout.path, layout.home, ...layout.trees, ...layout.ponds])
      const petSpaces = Array.from({ length: columns * rows }, (_, i) => i)
        .filter((i) => !used.has(i))
        .map(cell)
        .sort((a, b) => distance(a, home) - distance(b, home))
      this.custom = { trees: layout.trees.map(cell), ponds: layout.ponds.map(cell), petSpaces }
    } else {
      const place = ([x, y]: number[]) => ({
        x: this.region === 2 || this.region === 4 ? width - x : x,
        y: this.region % 2 ? height - y : y,
      })
      this.road = [
        [9, 46],
        [62, 46],
        [62, 128],
        [132, 128],
        [132, 46],
        [202, 46],
        [202, 128],
        [250, 128],
      ].map(place)
    }
    const speed = Math.max(150, Math.hypot(this.width, this.height) / 2)
    const home = this.road.at(-1)!
    this.mechanic = new Worker(home, speed)
    this.ranger = new Worker(home, speed)
    this.shortcut = findTunnel(this.road, [])
    this.length = this.road.slice(1).reduce((sum, p, i) => sum + distance(p, this.road[i]), 0)
    // Offset both adjoining segments at each right-angle turn so a lane stays continuous.
    this.normals = this.road.map((p, i, road) => {
      const a = road[i - 1] ?? p,
        b = road[i + 1] ?? p
      return { x: -Math.sign(b.y - a.y), y: Math.sign(b.x - a.x) }
    })
    this.towers = Array(this.custom ? state.island.parts.pad : 8).fill(null)
    this.storm = setCount(state)
    this.garden = new Set(state.decor.filter(Boolean)).size
    this.perks = trainingPerks(state)
    this.lives = 6 + this.garden + Number(this.perks.stop)
    if (this.perks.track) this.reach = 4
    this.supplies = ITEMS.filter((i) => i.kind === 'material' && state.codex.includes(i.id)).length * 5
    this.funds = 125 + this.supplies + (this.perks.space ? 15 : 0)
  }
  setMode(mode: Mode) {
    if (this.phase !== 'prep') return
    this.mode = mode
    this.lives = 6 + this.garden + Number(this.perks.stop) + (mode === 'easy' ? 3 : mode === 'hard' ? -2 : 0)
    this.funds = 125 + this.supplies + (this.perks.space ? 15 : 0) + (mode === 'easy' ? 55 : 0)
  }
  get remaining() {
    return waves[this.wave - 1].length - this.spawned + this.enemies.length + this.clashes.length
  }
  get waveReward() {
    return this.perks.logic ? 35 : 30
  }
  get preview() {
    return [...new Set(Array.from(waves[this.wave - 1], (c) => this.foe(c)))]
  }
  private foe(c: string): Foe {
    // Straight roads have no bend to bypass.
    return c === 'm' && !this.shortcut && !this.tunnel ? 'siege' : foes[c]
  }
  get recharge() {
    return 14 - this.storm - Number(this.perks.echo)
  }
  get lightning() {
    return Math.round((14 + this.wave * 6) * (1 + this.storm * 0.1) * (this.perks.memory ? 1.15 : 1))
  }
  range(kind: Kind, level = 1) {
    return weapons[kind].range + this.reach + 4 * (level - 1) + (kind === 'leaf' && this.perks.coord ? 5 : 0)
  }
  attack(kind: Kind, level = 1) {
    return Math.round(weapons[kind].damage * [1, 2, 3.6][level - 1])
  }
  get canBuild() {
    return !this.clash && (this.phase === 'prep' || this.phase === 'fight')
  }
  placement(p: Point): Placement {
    const point = this.custom
      ? {
          x: 20 + cellSize * Math.round((p.x - 20) / cellSize),
          y: 19 + cellSize * Math.round((p.y - 19) / cellSize),
        }
      : { x: Math.round(p.x), y: Math.round(p.y) }
    const { x, y } = point
    if (!Number.isFinite(x + y) || x < 13 || x > this.width - 13 || y < 14 || y > this.height - 13)
      return { point, error: 'edge' }
    const t = this.tunnel
    if (
      this.road.some((a, i) => i > 0 && gap(point, this.road[i - 1], a) < 23) ||
      (t && gap(point, t.from, t.to) < 18)
    )
      return { point, error: 'road' }
    const occupied = (v: Point | null) => !!v && distance(v, point) < 25
    if (this.towers.some(occupied)) return { point, error: 'tower' }
    if (this.custom?.trees.some(occupied) || this.custom?.ponds.some(occupied))
      return { point, error: 'scenery' }
    if (!this.custom && distance(this.road.at(-1)!, point) < 31) return { point, error: 'home' }
    if (!this.towers.includes(null)) return { point, error: 'limit' }
    return { point }
  }
  private planBypass() {
    // Existing tunnels are frozen for the wave. Only future digs use the new plan.
    this.shortcut = findTunnel(
      this.road,
      this.towers.filter((v): v is Tower => !!v),
    )
  }
  build(position: Point, kind: Kind) {
    const cost = weapons[kind].cost
    const { point, error } = this.placement(position)
    if (!this.canBuild || this.funds < cost || error) return false
    const index = this.towers.indexOf(null)
    this.funds -= cost
    const tower: Tower = {
      ...point,
      kind,
      level: 1,
      delay: 0,
      spent: cost,
      armor: maxArmor,
      disabled: 0,
      shots: 0,
      priority: kind === 'arc' ? 'special' : 'first',
    }
    this.towers[index] = tower
    this.planBypass()
    this.phase = 'fight'
    this.effect({ type: 'build', from: tower, to: tower, level: tower.level })
    return true
  }
  upgrade(index: number) {
    const tower = this.towers[index]
    if (!this.canBuild || !tower || tower.level >= 3 || this.funds < upgradeCost(tower)) return false
    this.funds -= upgradeCost(tower)
    tower.spent += upgradeCost(tower)
    tower.level++
    this.effect({ type: 'build', from: tower, to: tower, level: tower.level })
    return true
  }
  canRepair(index: number) {
    const tower = this.towers[index]
    return (
      this.phase === 'fight' &&
      !this.clash &&
      this.mechanic.available &&
      !!tower &&
      tower.armor < maxArmor &&
      this.funds >= repairCost(tower)
    )
  }
  dispatchRepair(index: number) {
    const tower = this.towers[index]
    if (!tower || !this.canRepair(index)) return false
    const fee = repairCost(tower)
    const site = { x: tower.x + (tower.x < this.width / 2 ? 15 : -15), y: tower.y + 3 }
    if (!this.mechanic.dispatch(tower, site, fee)) return false
    this.funds -= fee
    return true
  }
  get canRemove() {
    return (
      this.phase === 'fight' &&
      !this.clash &&
      this.ranger.available &&
      !!this.tunnel?.open &&
      !this.sealed &&
      this.funds >= removalCost
    )
  }
  dispatchRemoval() {
    const tunnel = this.tunnel
    if (!tunnel || !this.canRemove) return false
    const site = { x: (tunnel.from.x + tunnel.to.x) / 2, y: (tunnel.from.y + tunnel.to.y) / 2 }
    if (!this.ranger.dispatch(tunnel, site, removalCost)) return false
    this.funds -= removalCost
    return true
  }
  private updateCrew(dt: number) {
    const tower = this.mechanic.tick(dt)
    if (tower) {
      if (tower.disabled) tower.delay = 0
      tower.disabled = 0
      tower.armor = maxArmor
      this.effect({ type: 'repair', from: tower, to: tower })
    }
    const tunnel = this.ranger.tick(dt)
    if (tunnel) {
      this.sealed = true
      for (const p of [tunnel.from, tunnel.to]) this.effect({ type: 'guard', from: p, to: p })
    }
  }
  saleProceeds(tower: Tower) {
    return refund(tower) + (this.mechanic.job?.target === tower ? this.mechanic.job.fee : 0)
  }
  canSell(index: number) {
    const tower = this.towers[index]
    // Selling the last tower must leave enough to rebuild.
    return (
      !!tower &&
      this.canBuild &&
      (this.funds + this.saleProceeds(tower) >= weapons.leaf.cost ||
        this.towers.some((t, i) => t && i !== index))
    )
  }
  sell(index: number) {
    const tower = this.towers[index]
    if (!tower || !this.canSell(index)) return false
    this.funds += this.saleProceeds(tower)
    if (this.mechanic.job?.target === tower) this.mechanic.recall()
    this.towers[index] = null
    this.planBypass()
    for (const enemy of this.enemies) if (enemy.aim === tower) this.interrupt(enemy)
    return true
  }
  defend() {
    if (this.phase !== 'fight' || this.clash || this.wardCooldown > 0) return
    this.ward = 5
    this.wardCooldown = this.mode === 'easy' ? 12 : this.mode === 'hard' ? 20 : 16
    for (const tower of this.towers) if (tower) this.effect({ type: 'guard', from: tower, to: tower })
  }
  cast() {
    if (this.phase !== 'fight' || this.clash || this.cooldown > 0 || !this.enemies.length) return
    this.cooldown = this.recharge
    this.stun = 1
    for (const enemy of this.enemies) {
      this.effect({ type: 'bolt', from: { x: enemy.view.x, y: -100 }, to: enemy.view })
      this.interrupt(enemy)
      this.damage(enemy, this.lightning)
    }
    this.check()
  }
  choose(boon: 'lives' | 'range' | 'funds') {
    if (this.phase !== 'fight' || this.clash || !this.boonSeconds) return
    if (boon === 'lives') this.lives += 2
    else if (boon === 'range') this.reach += 12
    else this.funds += 125
    this.boonSeconds = 0
  }
  private damage(enemy: Enemy, amount: number, fire = false) {
    if (enemy.hp <= 0) return 0
    const shield = enemy.shield
    const absorbed = Math.min(shield, amount * (fire ? 2 : 1))
    enemy.shield -= absorbed
    if (shield && !enemy.shield) this.effect({ type: 'break', from: enemy.view, to: enemy.view })
    amount = Math.min(enemy.hp, amount - Math.ceil(absorbed / (fire ? 2 : 1)))
    enemy.flash = 0.1
    enemy.hp -= amount
    if (enemy.hp <= 0) {
      this.kills++
      this.funds += killReward(enemy.type)
      if (enemy.digging && !this.tunnel?.open) this.tunnel = undefined
      this.effect({ type: 'reward', from: enemy.view, to: enemy.view, big: enemy.type === 'boss' })
    }
    return amount + absorbed
  }
  private check() {
    this.enemies = this.enemies.filter((e) => e.hp > 0)
    // Close the entrance immediately, then release the land after the last
    // crossing. Rebase physical distance to prevent a jump back on the road.
    const tunnel = this.tunnel
    if (this.sealed && tunnel && !this.enemies.some((e) => e.shortcut && e.progress < tunnel.end)) {
      for (const e of this.enemies)
        if (e.shortcut) {
          e.dist = e.progress
          e.shortcut = false
        }
      this.tunnel = undefined
    }
    if (this.lives <= 0) this.phase = 'lost'
    else if (!this.remaining) {
      if (this.wave === waveCount) {
        this.phase = 'won'
        return
      }
      if (this.wave === 3 || this.wave === 6) this.boonSeconds = 6
      this.wave++
      this.funds += this.waveReward
      this.spawned = 0
      this.timer = 0
      this.stun = 0
      this.sealed = false
      for (const tower of this.towers) if (tower) tower.delay = 0
    }
  }
  private interrupt(e: Enemy) {
    if (e.aim) {
      e.aim = undefined
      e.windup = 0
      e.skill = 1.65
      this.effect({ type: 'break', from: e.view, to: e.view })
    }
  }
  private skill(e: Enemy, dt: number) {
    e.skill = Math.max(0, e.skill - dt)
    if (e.type === 'miner' && !this.sealed && this.shortcut && !this.tunnel?.open) {
      if (!this.tunnel) {
        this.tunnel = { ...this.shortcut }
        this.effect({ type: 'dig', from: e.view, to: this.tunnel.from })
      }
      e.digging = true
      const t = this.tunnel
      t.progress = Math.min(1, t.progress + dt / Math.min(1.6, t.start / 48))
      if (t.progress >= 1) {
        t.open = true
        e.digging = false
        this.effect({ type: 'dig', from: t.from, to: t.to, big: true })
      }
    }
    if (e.type === 'healer' && !e.skill && !e.frost) {
      let target: Enemy | undefined
      for (const ally of this.enemies)
        if (
          ally !== e &&
          ally.hp > 0 &&
          ally.hp < ally.max &&
          distance(e, ally) <= 64 &&
          (!target || ally.hp / ally.max < target.hp / target.max)
        )
          target = ally
      if (target) {
        const amount = Math.min(target.max - target.hp, Math.ceil(e.max * 0.34))
        target.hp += amount
        e.skill = 2.6
        this.effect({ type: 'heal', from: e.view, to: target.view, amount })
      }
    }
    if (e.type !== 'siege' || e.skill) return
    if (!e.aim) {
      for (const tower of this.towers)
        if (
          tower &&
          !tower.disabled &&
          distance(e, tower) <= 72 &&
          (!e.aim ||
            tower.armor < e.aim.armor ||
            (tower.armor === e.aim.armor && distance(e, tower) < distance(e, e.aim)))
        )
          e.aim = tower
      if (e.aim) e.windup = 1.25
      return
    }
    if ((e.windup = Math.max(0, e.windup - dt)) > 0) return
    const target = e.aim
    e.aim = undefined
    e.skill = this.mode === 'hard' ? 1.25 : 1.85
    if (!this.towers.includes(target) || target.disabled) return
    this.effect({ type: 'siege', from: e.view, to: target })
    if (this.ward) this.effect({ type: 'guard', from: target, to: target })
    else if ((target.armor = Math.max(0, target.armor - 1)) === 0) {
      target.disabled = 3.5
      this.effect({ type: 'disable', from: target, to: target })
    }
  }
  private advance(e: Enemy, dt: number) {
    const before = e.dist
    e.dist += dt * moveSpeed(e)
    e.progress = e.dist
    const t = this.tunnel
    if (!t?.open) return
    if (!this.sealed && before < t.start && e.dist >= t.start) e.shortcut = true
    if (e.shortcut) {
      const across = distance(t.from, t.to)
      e.progress += Math.min(1, (e.dist - t.start) / across) * (t.end - t.start - across)
    }
  }
  private placeEnemies(dt: number) {
    // Reserve visual lanes in spawn order. Overtaking never swaps a pair's sides.
    const enemies = this.enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]
      if (e.hp <= 0) continue
      let nearby = false,
        left = false,
        right = false
      for (let j = 0; j < enemies.length; j++) {
        const other = enemies[j]
        if (i === j || other.hp <= 0) continue
        // Maintain passing lanes while the follower approaches the tunnel mouth.
        const joining = this.tunnel && !this.sealed && (other.shortcut ? e : other).dist < this.tunnel.start
        if (other.shortcut === e.shortcut || joining) {
          if (Math.abs(other.dist - e.dist) >= 18) continue
        } else if (
          !this.tunnel ||
          Math.min(e.progress, other.progress) < this.tunnel.end - 18 ||
          Math.abs(other.progress - e.progress) >= 18
        )
          continue
        nearby = true
        if (j > i) break
        if (other.targetLane < 0) left = true
        if (other.targetLane > 0) right = true
      }
      // Leave the center available for a third unit in a tight group.
      if (!nearby || (left && right)) e.targetLane = 0
      else if (left || right) e.targetLane = left ? 1 : -1
      else e.targetLane = Math.sign(e.lane) || 1
      // Limit lateral motion so the sprite never backs up on the inside of a bend.
      const step = dt * Math.min(36, moveSpeed(e) * 0.7)
      e.lane += Math.max(-step, Math.min(step, e.targetLane * 7 - e.lane))
      const tunnel = this.tunnel
      if (tunnel && e.shortcut && e.progress < tunnel.end) {
        const { from, to, start, end } = tunnel,
          f = (e.progress - start) / (end - start)
        const dx = to.x - from.x,
          dy = to.y - from.y
        const lane = e.lane / distance(from, to)
        e.x = from.x + f * dx
        e.y = from.y + f * dy
        e.view.x = e.x - dy * lane
        e.view.y = e.y + dx * lane
        continue
      }
      // Every editor segment is one cell long, even on a board with hundreds of turns.
      const segment = this.custom ? Math.floor(e.progress / cellSize) : 0
      let rest = e.progress - segment * cellSize
      for (let k = segment + 1; k < this.road.length; k++) {
        const a = this.road[k - 1],
          b = this.road[k]
        const len = distance(a, b)
        if (rest <= len) {
          const f = rest / len
          e.x = a.x + (b.x - a.x) * f
          e.y = a.y + (b.y - a.y) * f
          const n = this.normals[k - 1],
            m = this.normals[k]
          e.view.x = e.x + e.lane * (n.x + (m.x - n.x) * f)
          e.view.y = e.y + e.lane * (n.y + (m.y - n.y) * f)
          break
        }
        rest -= len
      }
    }
  }
  private defendHome(clash: Clash, dt: number) {
    const rolling = clash.landed < 3
    clash.time += dt
    if (rolling && clash.landed === 3) {
      const home = this.road.at(-1)!
      if (clash.result === 'kill') {
        this.kills++
        this.funds += clash.reward
        this.effect({ type: 'reward', from: home, to: home, big: clash.foe === 'boss' })
      } else if (clash.result === 'repel') {
        this.effect({ type: 'guard', from: home, to: home })
      } else {
        this.lives = clash.foe === 'boss' ? 0 : Math.max(0, this.lives - 1)
        this.effect({ type: 'leak', from: home, to: home })
      }
    }
    if (clash.time >= clash.duration) {
      this.clashes.shift()
      this.check()
    }
  }
  tick(dt: number, speed = 1) {
    if (this.phase !== 'fight') return
    // Freeze the road, cooldowns and boon timer until every arrival is resolved.
    if (this.clash) {
      this.defendHome(this.clash, dt / Math.sqrt(speed))
      return
    }
    // The player always gets six unpaused seconds, even at triple speed.
    if (this.boonSeconds) {
      if (this.boonSeconds <= dt / speed + 1e-9) this.choose('lives')
      else this.boonSeconds -= dt / speed
    }
    this.ward = Math.max(0, this.ward - dt)
    this.wardCooldown = Math.max(0, this.wardCooldown - dt)
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.stun = Math.max(0, this.stun - dt)
    this.updateCrew(dt)
    this.timer -= dt
    const wave = waves[this.wave - 1]
    if (this.spawned < wave.length && this.timer <= 0) {
      const type = this.foe(wave[this.spawned++]),
        stats = enemyStats[type]
      const hp = Math.round(
        (18 + this.wave * 9 + this.wave * this.wave * 0.95) *
          stats.hp *
          (1 + this.region * 0.18) *
          (this.mode === 'easy' ? 0.72 : this.mode === 'hard' ? 1.38 : 1),
      )
      this.enemies.push({
        ...this.road[0],
        view: { ...this.road[0] },
        lane: 0,
        targetLane: 0,
        type,
        hp,
        max: hp,
        speed: stats.speed * (this.mode === 'easy' ? 0.92 : this.mode === 'hard' ? 1.09 : 1),
        dist: 0,
        frost: 0,
        flash: 0,
        digging: false,
        progress: 0,
        shortcut: false,
        skill: 0,
        windup: 0,
        shield: type === 'shell' ? Math.ceil(hp * 0.65) : 0,
      })
      this.timer += type === 'boss' ? 1.2 : 0.85 - this.wave * 0.025
    }
    for (const e of this.enemies) {
      // Road progress depends only on this unit's speed and active status effects.
      e.frost = Math.max(0, e.frost - dt)
      e.flash = Math.max(0, e.flash - dt)
      if (!this.stun) {
        this.advance(e, dt)
      }
      if (e.progress >= this.length) {
        this.clashes.push(new Clash(this.guard, e.type, e.hp + e.shield, this.random))
        e.hp = 0
        continue
      }
    }
    if (!this.stun) {
      this.placeEnemies(dt)
      for (const e of this.enemies) if (e.hp > 0) this.skill(e, dt)
    }
    for (const tower of this.towers) {
      if (!tower) continue
      if (tower.disabled) {
        tower.disabled = Math.max(0, tower.disabled - dt)
        if (tower.disabled) continue
        tower.delay = 0
      }
      if ((tower.delay -= dt) > 0) continue
      const { kind, level, priority } = tower
      let target: Enemy | undefined,
        best = -1
      for (const e of this.enemies) {
        if (e.hp <= 0 || distance(e, tower) > this.range(kind, level)) continue
        const specialist = e.type === 'healer' || e.type === 'siege' || e.digging
        const score =
          e.progress +
          this.length *
            (priority === 'strong' ? e.max + e.shield : priority === 'special' ? Number(specialist) : 0)
        if (score > best) {
          target = e
          best = score
        }
      }
      if (!target) continue
      tower.delay =
        weapons[kind].delay *
        (this.perks.reaction ? 0.92 : 1) *
        (tower.armor === 0 ? 2 : tower.armor === 1 ? 1.35 : 1)
      this.shoot(tower, target)
    }
    this.check()
  }
  private shoot(tower: Tower, target: Enemy) {
    const { kind, level } = tower
    const attack = this.attack(kind, level)
    tower.shots++
    if (kind === 'arc') {
      const hit = new Set<Enemy>()
      let from: Point = tower,
        current: Enemy | undefined = target
      for (let i = 0; current && i < level + 2; i++) {
        hit.add(current)
        this.interrupt(current)
        const amount = this.damage(current, Math.round(attack * 0.8 ** i))
        this.effect({ type: 'arc', from, to: current.view, amount, level, big: i >= 2 })
        from = current.view
        let best = 46
        current = undefined
        for (const candidate of this.enemies) {
          if (candidate.hp <= 0 || hit.has(candidate)) continue
          const dist = distance(from, candidate.view)
          if (dist < best) {
            best = dist
            current = candidate
          }
        }
      }
      return
    }
    const crit = kind === 'leaf' && tower.shots % 4 === 0
    const radius = kind === 'fire' ? (this.perks.focus ? 39 : 34) : kind === 'ice' ? 24 : 0
    let primary = 0
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || (enemy !== target && (!radius || distance(target, enemy) > radius))) continue
      if (kind === 'ice') enemy.frost = this.perks.switch ? 2 : 1.5
      const combo = kind === 'fire' && enemy.frost > 0
      const amount = this.damage(enemy, Math.round(attack * (crit ? 1.75 : combo ? 1.55 : 1)), kind === 'fire')
      if (combo) {
        enemy.frost = 0
        this.effect({ type: 'shatter', from: tower, to: enemy.view, level, amount })
      }
      if (enemy === target) primary = amount
    }
    this.effect({ type: kind, from: tower, to: target.view, level, amount: primary, big: crit, radius })
  }
}
