import { t } from '../i18n.ts'
import { AREAS, GAMES, ITEMS, MAX_LEVEL, MAX_STARS, PITY_LIMIT, SPECIES, TEAM_SIZE } from './catalog.ts'
import type { Area, Difficulty, GameState, Options, Pet } from './types.ts'
import { bonuses, gearCatalog, freeCopies, setCount } from './gear.ts'
import { copyLayout, emptyLayout, partIds, partLimits, starterParts, usedParts, validLayout } from './island.ts'

export function seededRng(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function levelInfo(xp: number) {
  // The first level needs 100 XP, then each level needs 20 more.
  const steps = Math.floor((Math.sqrt(81 + 0.4 * xp) - 9) / 2)
  return { level: 1 + steps, current: xp - 10 * steps * (steps + 9), needed: 100 + 20 * steps }
}

export const trainCost = (pet: Pet, s?: GameState) =>
  Math.floor(((15 + 10 * pet.level) * (100 - (s ? bonuses(s).stats.train : 0))) / 100)
export const evolveCost = (pet: Pet, s?: GameState) =>
  Math.floor((5 * pet.stars * (100 - (s ? bonuses(s).stats.evolve : 0))) / 100)

export function petPower(pet: Pet, area?: Area) {
  const species = SPECIES.find((s) => s.id === pet.id)!
  const base = species.power + 2 * (pet.level - 1) + 5 * (pet.stars - 1) + Math.min(5, pet.copies)
  return base * (area?.element === species.element ? 2 : 1)
}

export function teamPower(state: GameState, area?: Area) {
  const { power, stats } = bonuses(state, area)
  const allies = state.team.reduce((n, id) => n + petPower(state.pets[id], area), 0)
  return power + levelInfo(state.xp).level + Math.round((allies * (100 + stats.ally)) / 100)
}

export function available(state: GameState, id: string) {
  if (gearCatalog.some((i) => i.id === id)) return freeCopies(state, id).length
  return (
    (state.inventory[id] ?? 0) -
    Number(Object.values(state.equipped).includes(id)) -
    state.decor.filter((x) => x === id).length
  )
}

export function canFuse(state: GameState, id: string) {
  const item = ITEMS.find((i) => i.id === id)
  return !!item && item.kind !== 'egg' && item.rarity < 6 && available(state, id) >= 3
}

export function today(options: Options) {
  const now = options.now?.() ?? new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

export const cleanName = (name: string) =>
  Array.from(name.trim().replace(/[<>&"'\u0000-\u001f]/g, ''))
    .slice(0, 16)
    .join('')
    .trim()
export const newPet = (id: string): Pet => ({ id, level: 1, stars: 1, copies: 0 })

const defaultName = '새싹 모험가'
export function displayName(s: GameState) {
  return !s.customName && s.name === defaultName ? t(defaultName) : s.name
}

export function createState(options: Options = {}): GameState {
  const inventory = { sword: 1, shield: 1, egg: 1, leaf: 5, mushroom: 3, flower: 2, bench: 1, shell: 1 }
  const layouts = Array.from({ length: 3 }, () => emptyLayout())
  return {
    version: 2,
    name: defaultName,
    xp: 0,
    coins: 100,
    shards: 3,
    pity: 0,
    records: {},
    history: {},
    inventory,
    gear: { sword: [{ seed: 5, level: 1, locked: false }], shield: [{ seed: 7, level: 1, locked: false }] },
    millSince: null,
    equipped: {},
    pets: { fox: newPet('fox') },
    team: ['fox'],
    decor: Array(5).fill(null),
    codex: Object.keys(inventory),
    daily: { date: today(options), games: [], claimed: false },
    cleared: [],
    defended: [],
    island: { layouts, current: 0, parts: usedParts(layouts[0]) },
    pendingBoss: null,
  }
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function count(n: unknown, fallback = 0, max = 1e9) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : fallback
}

function subset(raw: unknown, valid: string[]) {
  return Array.isArray(raw)
    ? [...new Set(raw.filter((x): x is string => typeof x === 'string' && valid.includes(x)))]
    : []
}

export function loadState(raw: unknown, options: Options = {}): GameState {
  const state = createState(options)
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return state
    }
  }
  const data = object(raw)
  if (!data || (data.version !== undefined && data.version !== 0 && data.version !== 1 && data.version !== 2))
    return state
  // Early saves used gold, bag and numeric bestScores.
  if (typeof data.name === 'string') state.name = cleanName(data.name) || state.name
  if (data.customName === true) state.customName = true
  state.xp = count(data.xp)
  state.coins = count(data.coins ?? data.gold, state.coins)
  state.shards = count(data.shards, state.shards)
  state.pity = count(data.pity, 0, PITY_LIMIT - 1)

  const records = object(data.records ?? data.bestScores)
  const history = object(data.history)
  for (const game of GAMES) {
    const value = records?.[game]
    const record = typeof value === 'number' ? ({ best: value } as Record<string, unknown>) : object(value)
    if (!record) continue
    const last = count(record.last, count(record.best, 0, 100), 100)
    state.records[game] = {
      last,
      best: Math.max(last, count(record.best, 0, 100)),
      plays: Math.max(1, count(record.plays, 1)),
      difficulty: Math.max(1, count(record.difficulty, 1, 5)) as Difficulty,
      accuracy:
        typeof record.accuracy === 'number' && record.accuracy >= 0 && record.accuracy <= 1
          ? record.accuracy
          : 0,
    }
    const samples = history?.[game]
    if (Array.isArray(samples))
      state.history[game] = samples.slice(-10).flatMap((sample) => {
        const entry = object(sample)
        if (!entry || typeof entry.score !== 'number' || typeof entry.difficulty !== 'number') return []
        return [
          {
            score: count(entry.score, 0, 100),
            difficulty: Math.max(1, count(entry.difficulty, 1, 5)) as Difficulty,
          },
        ]
      })
  }
  const inventory = object(data.inventory ?? data.bag)
  if (inventory) {
    state.inventory = {}
    for (const item of ITEMS) {
      const n = count(inventory[item.id])
      if (n) state.inventory[item.id] = n
    }
  }
  state.codex = [
    ...new Set([
      ...subset(
        data.codex,
        ITEMS.map((i) => i.id),
      ),
      ...Object.keys(state.inventory),
    ]),
  ]
  // Give legacy copies reproducible traits, including during repeated previews of the same file.
  const copies = object(data.gear)
  if (inventory) state.gear = {}
  for (const [ix, item] of gearCatalog.entries()) {
    const id = item.id
    if (!state.inventory[id]) continue
    const list = copies?.[id]
    const n = (state.inventory[id] = Math.min(20000, state.inventory[id]))
    state.gear[id] = Array.from({ length: n }, (_, i) => {
      const g = Array.isArray(list) ? object(list[i]) : undefined
      const fallback =
        i === 0 && id === 'sword'
          ? 5
          : i === 0 && id === 'shield'
            ? 7
            : Math.imul(ix * 50000 + i + 1, 2654435761) >>> 0
      return {
        seed: count(g?.seed, fallback, 4294967295),
        level: Math.max(1, count(g?.level, 1, 99)),
        locked: g?.locked === true,
      }
    })
  }
  const equipped = object(data.equipped)
  for (const item of ITEMS) {
    if (item.slot && equipped?.[item.slot] === item.id && state.inventory[item.id])
      state.equipped[item.slot] = item.id
  }
  if (Array.isArray(data.decor)) {
    for (const [n, id] of data.decor.slice(0, 5).entries()) {
      if (ITEMS.some((i) => i.kind === 'decor' && i.id === id) && available(state, id) > 0) state.decor[n] = id
    }
  }
  if (state.decor.includes('windmill')) {
    const now = options.now?.().getTime() ?? Date.now()
    state.millSince = Math.min(now, count(data.millSince, now, Number.MAX_SAFE_INTEGER))
  }
  const pets = object(data.pets)
  for (const { id } of SPECIES) {
    const pet = object(pets?.[id])
    if (pet)
      state.pets[id] = {
        id,
        level: Math.max(1, count(pet.level, 1, MAX_LEVEL)),
        stars: Math.max(1, count(pet.stars, 1, MAX_STARS)),
        copies: count(pet.copies),
      }
  }
  if (setCount(state) === 5) state.pets.sparkfox ??= newPet('sparkfox')
  const team = subset(data.team, Object.keys(state.pets)).slice(0, TEAM_SIZE)
  if (team.length) state.team = team
  const daily = object(data.daily)
  if (daily?.date === state.daily.date) {
    state.daily.games = subset(daily.games, GAMES)
    state.daily.claimed = daily.claimed === true
  }
  const areaIds = AREAS.map((a) => a.id)
  state.cleared = subset(data.cleared, areaIds)
  state.defended = subset(data.defended, areaIds)
  const island = object(data.island)
  const parts = object(island?.parts)
  if (parts) {
    for (const id of partIds) state.island.parts[id] = count(parts[id], 0, partLimits[id])
  } else if (Object.keys(state.records).length) {
    // Existing players earned the same first-training kit before maps were introduced.
    state.island.parts = { ...starterParts }
  }
  const { layouts } = state.island
  if (Array.isArray(island?.layouts)) {
    for (const index of layouts.keys()) {
      const draft = island.layouts[index]
      if (validLayout(draft, state.island.parts)) layouts[index] = copyLayout(draft)
    }
    const index = island.current
    if (typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < layouts.length)
      state.island.current = index
  } else {
    // The single-map preview used fixed 9×6 cell indices.
    const legacy = object(island?.layout)
    if (legacy) {
      const draft = { columns: 9, rows: 6, ...legacy }
      if (validLayout(draft, state.island.parts)) layouts[0] = copyLayout(draft)
    }
  }
  const area = AREAS.find((a) => a.id === data.pendingBoss)
  if (area && teamPower(state, area) >= area.power) state.pendingBoss = area.id
  return state
}

// A single bad round should not move a player down a level.
export function suggestedLevel(state: GameState, game: string): Difficulty {
  const last = state.records[game]?.difficulty ?? 1
  const pair = state.history[game]?.slice(-2) ?? []
  if (pair.length < 2 || pair.some((a) => a.difficulty !== last)) return last
  if (pair.every((a) => a.score >= 85)) return Math.min(last + 1, 5) as Difficulty
  if (pair.every((a) => a.score < 45)) return Math.max(last - 1, 1) as Difficulty
  return last
}
