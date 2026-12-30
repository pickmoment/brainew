import { t } from '../i18n.ts'
import {
  AREAS,
  GAMES,
  ITEMS,
  MAX_LEVEL,
  MAX_STARS,
  PITY_LIMIT,
  RECIPES,
  SPECIES,
  TEAM_SIZE,
} from './catalog.ts'
import { available, canFuse, cleanName, evolveCost, newPet, teamPower, today, trainCost } from './state.ts'
import type { Action, Area, GameState, Options, Rarity, Result } from './types.ts'

import { bonuses, consumeGear, newRoll, recommend, setCount, styles, wear, type Build } from './gear.ts'
import { levelInfo } from './state.ts'
import { copyLayout, partIds, partLimits, partNames, partRecipes, starterParts, validLayout } from './island.ts'
export * from './island.ts'
export * from './gear.ts'
export * from './types.ts'
export * from './catalog.ts'
export {
  available,
  canFuse,
  createState,
  displayName,
  evolveCost,
  levelInfo,
  loadState,
  petPower,
  seededRng,
  teamPower,
  trainCost,
  suggestedLevel,
} from './state.ts'

type Loot = NonNullable<Result['loot']>
type BattleLoot = Loot & { bonuses: string[] }
type Play = Extract<Action, { type: 'play' }>

// The thresholds are cumulative, measured from the rarest drops down.
function rollGrade(play: Play, improved: boolean, pity: number, roll: number, luck: number): Rarity {
  const skill = (play.score / 100 + play.accuracy) / 2
  const bonus = skill * 0.45 + (play.difficulty - 1) * 0.06 + Number(improved) * 0.08 + pity * 0.018
  if (roll < 0.001 + bonus * 0.008) return 6
  if (roll < 0.005 + bonus * 0.06) return 5
  if (pity >= PITY_LIMIT - 1 || roll < 0.03 + bonus * 0.2) return 4
  if (roll < 0.11 + bonus * 0.42 + luck / 100) return 3
  if (roll < 0.36 + bonus * 0.55) return 2
  return 1
}

function add(state: GameState, id: string, rng: () => number, n = 1) {
  if (ITEMS.find((i) => i.id === id)?.slot) {
    const list = (state.gear[id] ??= [])
    for (let i = 0; i < n; i++) list.push(newRoll(levelInfo(state.xp).level, rng()))
  }
  state.inventory[id] = (state.inventory[id] ?? 0) + n
  if (!state.codex.includes(id)) state.codex.push(id)
}

function consume(state: GameState, id: string, n: number) {
  if (state.gear[id]) consumeGear(state, id, n)
  state.inventory[id] -= n
  if (!state.inventory[id]) delete state.inventory[id]
}

function grant(state: GameState, loot: Loot, rng: () => number) {
  state.xp += loot.xp
  state.coins += loot.coins
  state.shards += loot.shards
  for (const [id, amount] of Object.entries(loot.items)) add(state, id, rng, amount)
}

function addExtra(
  loot: BattleLoot,
  play: Play,
  rng: () => number,
  luck: number,
  label: string,
  improved: boolean,
) {
  const tier = rollGrade(play, improved, 0, rng(), luck)
  const choices = ITEMS.filter((i) => i.rarity === tier)
  const id = choices[Math.floor(rng() * choices.length)].id
  loot.items[id] = (loot.items[id] ?? 0) + 1
  loot.bonuses.push(t('{label} · 아이템 +1', { label }))
}

function victoryLoot(
  loot: BattleLoot,
  area: Area,
  first: boolean,
  play: Play,
  rng: () => number,
  { stats, unique }: ReturnType<typeof bonuses>,
  improved = false,
) {
  const coins = first ? 60 : 30
  const xp = first ? 80 : 40
  loot.coins += coins + Math.ceil((coins * stats.boss) / 100)
  loot.xp += xp + Math.ceil((xp * stats.boss) / 100)
  if (stats.boss) loot.bonuses.push(t('보스 보상 +{percent}%', { percent: stats.boss }))
  if (unique.has('hunt')) addExtra(loot, play, rng, stats.luck, t('보물 사냥'), improved)
  loot.shards += 2
  loot.items[area.reward] = (loot.items[area.reward] ?? 0) + 1
}

function playGame(state: GameState, play: Play, rng: () => number): Result {
  const firstTraining = Object.keys(state.records).length === 0
  const { game, accuracy, difficulty } = play
  const score = Math.round(play.score)
  const prev = state.records[game]
  const improved = !!prev && score > prev.best
  state.history[game] = [...(state.history[game] ?? []), { score, difficulty }].slice(-10)
  state.records[game] = {
    last: score,
    best: Math.max(score, prev?.best ?? 0),
    plays: (prev?.plays ?? 0) + 1,
    accuracy,
    difficulty,
  }
  if (!state.daily.games.includes(game)) state.daily.games.push(game)
  const effects = bonuses(state)
  const { stats, unique, storm } = effects
  const grade = rollGrade(play, improved, state.pity, rng(), stats.luck)
  state.pity = grade >= 4 ? 0 : state.pity + 1
  const pool = ITEMS.filter((i) => i.rarity === grade)
  const drop = pool[Math.floor(rng() * pool.length)]
  const notes: string[] = []
  const loot: BattleLoot = {
    bonuses: notes,
    xp: Math.round(8 + score * (0.2 + difficulty * 0.06) + accuracy * 8 + (improved ? 10 : 0)),
    coins: Math.round(4 + score * 0.14 + difficulty * 2 + (improved ? 6 : 0)),
    shards: Number(score >= 70) + Number(grade >= 4),
    items: { [drop.id]: 1 },
  }
  function bonusItem(id: string) {
    loot.items[id] = (loot.items[id] ?? 0) + 1
  }
  if (score === 100) bonusItem('star')
  if (score >= 60 && rng() < (40 + stats.material) / 100) {
    if (['reaction', 'coord', 'track', 'stop'].includes(game)) bonusItem('feather')
    else if (['memory', 'echo', 'focus'].includes(game)) bonusItem('shell')
    else bonusItem('gem')
  }
  const reaction = storm >= 2 && game === 'reaction'
  const high = difficulty >= 4 ? stats.hard : 0
  const tide = unique.has('tide') && (game === 'memory' || game === 'echo')
  const buff = (reaction ? 15 : 0) + high
  const xp = Math.ceil((loot.xp * (stats.xp + buff + (tide ? 20 : 0))) / 100)
  const coins = Math.ceil((loot.coins * (stats.coins + buff)) / 100)
  loot.xp += xp
  loot.coins += coins
  if (reaction) notes.push(t('폭풍 2세트 +15%'))
  if (tide) notes.push(t('밀물 +20%'))
  if (high) notes.push(t('고난도 +{high}%', { high }))
  if (xp || coins) notes.push(t('훈련 보너스 XP +{xp} · 코인 +{coins}', { xp, coins }))
  if (unique.has('dawn') && improved) {
    loot.coins += 20
    notes.push(t('새벽빛 · 코인 +20'))
  }
  if (unique.has('nova') && score >= 90) {
    loot.shards++
    notes.push(t('별의 축복 · 조각 +1'))
  }
  if (stats.shard && rng() < stats.shard / 100) {
    loot.shards++
    notes.push(t('추가 조각 +1'))
  }
  const best = play.bestCombo ?? 0
  const chains = play.chains ?? Math.floor(best / 5)
  if (chains && storm >= 3) {
    loot.coins += chains * 5
    notes.push(t('폭풍 3세트 · 코인 +{coins}', { coins: chains * 5 }))
  }
  if (chains && unique.has('spark')) {
    loot.coins += chains * 4
    notes.push(t('번개 저금통 · 코인 +{coins}', { coins: chains * 4 }))
  }
  if (storm >= 4 && score === 100) addExtra(loot, play, rng, stats.luck, t('폭풍 4세트'), improved)
  if (unique.has('phoenix') && best >= 10 && rng() < 0.15)
    addExtra(loot, play, rng, stats.luck, t('불사조'), improved)
  const area = AREAS.find((a) => a.id === state.pendingBoss)
  let message = improved ? t('개인 최고 기록을 경신했어요!') : t('훈련을 마쳤어요!')
  if (area?.game === game) {
    if (score >= area.score && teamPower(state, area) >= area.power) {
      const first = !state.cleared.includes(area.id)
      loot.boss = area.id
      victoryLoot(loot, area, first, play, rng, effects, improved)
      if (first) state.cleared.push(area.id)
      state.pendingBoss = null
      message = first
        ? t('{boss} 격파! 첫 승리 보상을 받았어요.', { boss: area.boss })
        : t('{boss} 격파! 탐험 보상을 받았어요.', { boss: area.boss })
    } else {
      message = t('보스 도전이 계속돼요. 목표는 {score}점이에요.', { score: area.score })
    }
  }
  grant(state, loot, rng)
  // Roll map pieces after the normal drops and their gear seeds.
  const { parts } = state.island
  if (firstTraining) {
    for (const id of partIds) parts[id] = Math.min(partLimits[id], parts[id] + starterParts[id])
    notes.push(t('첫 훈련 보상 · 섬 방어전 기본 부품 세트'))
  } else {
    const pool = partIds.filter((id) => parts[id] < partLimits[id])
    if (pool.length) {
      const id = pool[Math.floor(rng() * pool.length)]
      parts[id]++
      notes.push(t('방어전 부품 · {part} +1', { part: t(partNames[id]) }))
    }
  }
  return { state, ok: true, message, loot, grade }
}

export function dispatch(previous: GameState, action: Action, options: Options = {}): Result {
  const date = today(options)
  const random = options.rng ?? Math.random
  // A test or replay source may supply the inclusive upper bound.
  const rng = () => Math.min(1 - Number.EPSILON, Math.max(0, random() || 0))
  const state = structuredClone(previous)
  const reset = state.daily.date !== date
  if (reset) state.daily = { date, games: [], claimed: false }

  const fail = (message: string): Result => ({ state: reset ? state : previous, ok: false, message })
  function done(message: string): Result {
    if (setCount(state) === 5 && !state.pets.sparkfox) {
      state.pets.sparkfox = newPet('sparkfox')
      message += ' ' + t('뇌전여우를 해금했어요!')
    }
    const area = AREAS.find((a) => a.id === state.pendingBoss)
    if (area && teamPower(state, area) < area.power) {
      state.pendingBoss = null
      message += ' ' + t('전투력이 부족해 탐험을 종료했어요.')
    }
    return { state, ok: true, message }
  }

  switch (action.type) {
    case 'name': {
      const name = cleanName(action.name)
      if (!name) return fail(t('이름을 입력해 주세요.'))
      state.name = name
      state.customName = true
      return done(t('모험가 이름을 변경했어요.'))
    }
    case 'play': {
      if (
        !GAMES.includes(action.game) ||
        ![1, 2, 3, 4, 5].includes(action.difficulty) ||
        !Number.isFinite(action.score) ||
        action.score < 0 ||
        action.score > 100 ||
        !Number.isFinite(action.accuracy) ||
        action.accuracy < 0 ||
        action.accuracy > 1 ||
        !Number.isInteger(action.bestCombo ?? 0) ||
        (action.bestCombo ?? 0) < 0 ||
        (action.bestCombo ?? 0) > 24 ||
        !Number.isInteger(action.chains ?? 0) ||
        (action.chains ?? 0) < 0 ||
        (action.chains ?? 0) > 4
      )
        return fail(t('훈련 결과를 확인해 주세요.'))
      return playGame(state, action, rng)
    }
    case 'daily': {
      if (state.daily.claimed) return fail(t('오늘의 보상은 이미 받았어요.'))
      if (state.daily.games.length < 3) return fail(t('서로 다른 훈련 3종을 완료해 주세요.'))
      const loot = { xp: 50, coins: 50, shards: 3, items: { egg: 1 } }
      grant(state, loot, rng)
      state.daily.claimed = true
      return { ...done(t('오늘의 보상으로 신비한 알을 받았어요!')), loot }
    }
    case 'build': {
      if (!Object.hasOwn(styles, action.id)) return fail(t('장비 조합을 확인해 주세요.'))
      const style = action.id as Build
      const picks = recommend(state, style)
      if (!picks.length) return fail(t('보유한 장비가 없어요.'))
      for (const p of picks) wear(state, p.id, p.index)
      return done(t('{name} 장비를 착용했어요.', { name: styles[style].name }))
    }
    case 'lock':
    case 'equip': {
      const item = ITEMS.find((i) => i.id === action.id)
      const index = action.index ?? 0
      if (!item?.slot || !Number.isInteger(index) || !state.gear[item.id]?.[index])
        return fail(t('보유한 장비를 선택해 주세요.'))
      if (action.type === 'lock') {
        const g = state.gear[item.id][index]
        g.locked = !g.locked
        return done(g.locked ? t('제작과 합성에서 보호해요.') : t('보호를 해제했어요.'))
      }
      if (!index && state.equipped[item.slot] === item.id) {
        delete state.equipped[item.slot]
        return done(t('장비를 해제했어요.'))
      }
      wear(state, item.id, index)
      return done(t('{name} 장착 완료!', { name: item.name }))
    }
    case 'place': {
      const { id, slot } = action
      if (!Number.isInteger(slot) || slot < 0 || slot >= state.decor.length)
        return fail(t('배치할 위치를 선택해 주세요.'))
      if (
        id !== null &&
        (!ITEMS.some((i) => i.kind === 'decor' && i.id === id) ||
          (state.decor[slot] !== id && available(state, id) < 1))
      )
        return fail(t('사용 가능한 소품이 없어요.'))
      state.decor[slot] = id
      if (!state.decor.includes('windmill')) state.millSince = null
      else state.millSince ??= options.now?.().getTime() ?? Date.now()
      return done(id ? t('소품을 배치했어요.') : t('소품을 보관했어요.'))
    }
    case 'mill': {
      if (state.millSince === null || !state.decor.includes('windmill')) return fail(t('풍차를 배치해 주세요.'))
      const now = options.now?.().getTime() ?? Date.now()
      const interval = 600000
      const ticks = Math.floor((now - state.millSince) / interval)
      if (ticks < 1) return fail(t('코인을 생산하고 있어요.'))
      const coins = Math.min(ticks, 72) * 5
      state.millSince += ticks * interval
      state.coins += coins
      return done(t('구름 풍차 · 코인 +{coins}', { coins }))
    }
    case 'selectMap': {
      const { index } = action
      if (!Number.isInteger(index) || index < 0 || index >= state.island.layouts.length)
        return fail(t('섬 지도를 선택해 주세요.'))
      state.island.current = index
      return done(t('섬 지도 {n}번을 선택했어요.', { n: index + 1 }))
    }
    case 'layout': {
      if (!validLayout(action.layout, state.island.parts))
        return fail(t('부품 수와 길의 연결을 확인해 주세요.'))
      state.island.layouts[state.island.current] = copyLayout(action.layout)
      return done(t('섬 배치를 저장했어요.'))
    }
    case 'makePart':
    case 'craft': {
      const part = action.type === 'makePart' ? action.id : undefined
      if (action.type === 'makePart' && !partIds.includes(action.id)) return fail(t('제작법을 찾을 수 없어요.'))
      const recipe = part ? partRecipes[part] : RECIPES.find((r) => r.id === action.id)
      if (!recipe) return fail(t('제작법을 찾을 수 없어요.'))
      if (part && state.island.parts[part] + partRecipes[part].count > partLimits[part])
        return fail(t('부품 보유 한도를 초과해요.'))
      if (state.coins < recipe.coins) return fail(t('코인이 부족해요.'))
      const ingredients = Object.entries(recipe.cost)
      if (ingredients.some(([id, n]) => available(state, id) < n))
        return fail(t('사용 가능한 재료가 부족해요.'))
      for (const [id, n] of ingredients) consume(state, id, n)
      state.coins -= recipe.coins
      if (part) {
        const count = partRecipes[part].count
        state.island.parts[part] += count
        return done(t('{part} {count}개 제작 완료!', { part: t(partNames[part]), count }))
      }
      add(state, action.id, rng)
      return done(t('{name} 제작 완료!', { name: ITEMS.find((i) => i.id === action.id)!.name }))
    }
    case 'fuse': {
      if (!canFuse(state, action.id)) return fail(t('사용하지 않는 같은 아이템이 3개 필요해요.'))
      const source = ITEMS.find((i) => i.id === action.id)!
      const pool = ITEMS.filter((i) => i.rarity === source.rarity + 1)
      const item = pool[Math.floor(rng() * pool.length)]
      consume(state, source.id, 3)
      add(state, item.id, rng)
      return done(t('합성 성공! {name} 획득!', { name: item.name }))
    }
    case 'hatch': {
      if (!state.inventory.egg) return fail(t('신비한 알이 필요해요.'))
      consume(state, 'egg', 1)
      // Guarantee a new companion for the first hatch.
      const pool = SPECIES.filter(
        (s) =>
          s.id !== 'sparkfox' &&
          (Object.keys(state.pets).some((id) => id !== 'fox' && id !== 'sparkfox') || s.id !== 'fox'),
      )
      const weight = (rarity: number) => [0, 30, 20, 12, 6, 2][rarity]
      let ticket = rng() * pool.reduce((n, s) => n + weight(s.rarity), 0)
      const species = pool.find((s) => (ticket -= weight(s.rarity)) < 0)!
      const pet = state.pets[species.id]
      if (pet) {
        pet.copies++
        state.shards += 3
        return done(t('{name} 재회! 조각 3개를 받았어요.', { name: species.name }))
      }
      state.pets[species.id] = newPet(species.id)
      if (state.team.length < TEAM_SIZE) state.team.push(species.id)
      return done(t('{name} 부화 성공!', { name: species.name }))
    }
    case 'train':
    case 'evolve':
    case 'team': {
      const species = SPECIES.find((s) => s.id === action.id)
      const pet = state.pets[action.id]
      if (!species || !pet) return fail(t('보유한 동료를 선택해 주세요.'))
      if (action.type === 'train') {
        if (pet.level >= MAX_LEVEL) return fail(t('최고 레벨이에요.'))
        if (state.coins < trainCost(pet, state)) return fail(t('코인이 부족해요.'))
        state.coins -= trainCost(pet, state)
        pet.level++
        return done(t('{name} 레벨 상승!', { name: species.name }))
      }
      if (action.type === 'evolve') {
        if (pet.stars >= MAX_STARS) return fail(t('최종 진화를 마쳤어요.'))
        if (state.shards < evolveCost(pet, state)) return fail(t('조각이 부족해요.'))
        state.shards -= evolveCost(pet, state)
        pet.stars++
        return done(t('{name} 진화 성공!', { name: species.name }))
      }
      if (state.team.includes(pet.id)) {
        if (state.team.length === 1) return fail(t('동료 한 명은 함께해야 해요.'))
        state.team = state.team.filter((id) => id !== pet.id)
        return done(t('동료가 섬에서 쉬고 있어요.'))
      }
      if (state.team.length >= TEAM_SIZE) return fail(t('동료는 최대 3명까지 함께할 수 있어요.'))
      state.team.push(pet.id)
      return done(t('탐험대에 합류했어요!'))
    }
    case 'defend':
    case 'explore': {
      const area = AREAS.find((a) => a.id === action.id)
      if (!area) return fail(t('탐험 지역을 선택해 주세요.'))
      if (teamPower(state, area) < area.power)
        return fail(t('전투력 {power} 이상이 필요해요.', { power: area.power }))
      if (action.type === 'defend') {
        const first = !state.defended.includes(area.id)
        if (first) state.defended.push(area.id)
        const loot: BattleLoot = { xp: 0, coins: 0, shards: 0, items: {}, bonuses: [] }
        // Only the Treasure Hunt roll uses a score. Defense never records a training attempt.
        const play: Play = { type: 'play', game: area.game, difficulty: 1, score: area.score, accuracy: 1 }
        victoryLoot(loot, area, first, play, rng, bonuses(state))
        grant(state, loot, rng)
        return {
          state,
          ok: true,
          loot,
          message: first
            ? t('{area} 첫 방어 성공!', { area: area.name })
            : t('{area} 방어 성공!', { area: area.name }),
        }
      }
      state.pendingBoss = area.id
      return done(t('{boss} 도전! {score}점 이상을 달성해 주세요.', { boss: area.boss, score: area.score }))
    }
    case 'cancelBoss':
      state.pendingBoss = null
      return done(t('섬으로 돌아왔어요.'))
    default:
      return fail(t('알 수 없는 행동이에요.'))
  }
}
