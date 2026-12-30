import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AREAS,
  GAMES,
  ITEMS,
  MAX_LEVEL,
  MAX_STARS,
  PITY_LIMIT,
  RECIPES,
  available,
  canFuse,
  createState,
  dispatch,
  evolveCost,
  levelInfo,
  loadState,
  petPower,
  seededRng,
  teamPower,
  trainCost,
  suggestedLevel,
} from './index.ts'
import type { Action, GameState, Options } from './index.ts'

const dayOne = { now: () => new Date(2026, 11, 31, 23, 59), rng: () => 0.99 }
const dayTwo = { now: () => new Date(2027, 0, 1, 0, 1), rng: () => 0.99 }
const start = () => createState(dayOne)
const play = (game = 'memory', score = 75): Extract<Action, { type: 'play' }> => ({
  type: 'play',
  game,
  score,
  difficulty: 2,
  accuracy: score / 100,
})

function act(state: GameState, action: Action, options: Options = dayOne) {
  const result = dispatch(state, action, options)
  assert.equal(result.ok, true, result.message)
  return result.state
}

function rejected(state: GameState, action: Action) {
  const before = structuredClone(state)
  const result = dispatch(state, action, dayOne)
  assert.equal(result.ok, false)
  assert.deepEqual(result.state, before)
  assert.deepEqual(state, before)
}

test('catalog has coherent recipes, areas and rarity pools', () => {
  const ids = new Set(ITEMS.map((i) => i.id))
  assert.equal(ids.size, ITEMS.length)
  for (const recipe of RECIPES) {
    assert.ok(ids.has(recipe.id))
    assert.ok(Object.keys(recipe.cost).every((id) => ids.has(id)))
  }
  for (const area of AREAS) {
    assert.ok(ids.has(area.reward))
    assert.ok(GAMES.includes(area.game))
  }
  for (let rarity = 1; rarity <= 5; rarity++) assert.ok(ITEMS.some((i) => i.rarity === rarity))
})

test('level boundaries, score history and invalid scores', () => {
  assert.deepEqual(levelInfo(99), { level: 1, current: 99, needed: 100 })
  assert.deepEqual(levelInfo(100), { level: 2, current: 0, needed: 120 })
  assert.deepEqual(levelInfo(220), { level: 3, current: 0, needed: 140 })
  const state = act(act(start(), play()), play('memory', 64))
  assert.deepEqual(state.records.memory, { best: 75, last: 64, plays: 2, accuracy: 0.64, difficulty: 2 })
  rejected(state, play('invalid'))
  rejected(state, play('memory', 101))
  rejected(state, { ...play(), accuracy: NaN })
  rejected(state, { ...play(), difficulty: 0 as 1 })
})

test('performance, difficulty and improvement influence rewards with identical rolls', () => {
  const options = { ...dayOne, rng: () => 0.4 }
  const easy = dispatch(start(), { ...play('echo', 10), difficulty: 1 }, options)
  const hard = dispatch(start(), { ...play('echo', 95), difficulty: 5 }, options)
  assert.ok(hard.grade! > easy.grade!)
  assert.ok(hard.loot!.xp > easy.loot!.xp)
  const prior = act(start(), play('echo', 10))
  const improvement = dispatch(prior, { ...play('echo', 95), difficulty: 5 }, options)
  assert.ok(improvement.loot!.xp > hard.loot!.xp)
  assert.equal(prior.records.echo.best, 10)
  const perfect = dispatch(start(), play('echo', 100), { ...dayOne, rng: () => 0 })
  assert.ok(perfect.loot!.items.star)
  assert.ok(perfect.loot!.items.shell)
})

test('pity guarantees a rare reward and resets the counter', () => {
  let state = start()
  for (let n = 1; n < PITY_LIMIT; n++) {
    state = act(state, play())
    assert.equal(state.pity, n)
  }
  const result = dispatch(state, play(), dayOne)
  assert.equal(result.grade, 4)
  assert.equal(result.state.pity, 0)
})

test('replay sources can provide the upper endpoint without selecting an invalid item', () => {
  const upper = { ...dayOne, rng: () => 1 }
  const state = act(start(), { type: 'hatch' }, upper)
  assert.ok(state.pets.dragon)
  const fused = act(state, { type: 'fuse', id: 'leaf' }, upper)
  assert.ok(dispatch(fused, play(), upper).loot)
})

test('three distinct games earn one claim, reset at local midnight', () => {
  let state = act(act(act(start(), play()), play()), play('echo'))
  rejected(state, { type: 'daily' })
  state = act(state, play('logic'))
  const claimed = act(state, { type: 'daily' })
  assert.equal(claimed.inventory.egg, state.inventory.egg + 1)
  rejected(claimed, { type: 'daily' })
  const next = act(claimed, play(), dayTwo)
  assert.deepEqual(next.daily, { date: '2027-01-01', games: ['memory'], claimed: false })
  assert.deepEqual(loadState(claimed, dayTwo).daily.games, [])
})

test('decor and equipped items are reserved from other actions', () => {
  const state = act(start(), { type: 'place', id: 'bench', slot: 4 })
  assert.equal(available(state, 'bench'), 0)
  rejected(state, { type: 'place', id: 'bench', slot: 3 })
  rejected(state, { type: 'place', id: 'flower', slot: 5 })
  rejected(state, { type: 'place', id: 'sword', slot: 1 })
  const free = act(state, { type: 'place', id: null, slot: 4 })
  assert.equal(available(free, 'bench'), 1)
  state.inventory.ruby = 1
  const equipped = act(state, { type: 'equip', id: 'sword' })
  assert.equal(teamPower(equipped), teamPower(state) + 3)
  rejected(equipped, { type: 'craft', id: 'rubySword' })
  const crafted = act(act(equipped, { type: 'equip', id: 'sword' }), { type: 'craft', id: 'rubySword' })
  assert.equal(crafted.inventory.rubySword, 1)
  assert.equal(crafted.coins, state.coins - 40)
  assert.equal(available(crafted, 'sword'), 0)
  assert.ok(crafted.codex.includes('sword') && crafted.codex.includes('rubySword'))
})

test('fusion spends exactly three available duplicates and preserves codex', () => {
  const state = start()
  state.inventory.flower = 3
  const decorated = act(state, { type: 'place', id: 'flower', slot: 0 })
  assert.ok(!canFuse(decorated, 'flower'))
  rejected(decorated, { type: 'fuse', id: 'flower' })
  const fused = act(state, { type: 'fuse', id: 'flower' })
  assert.equal(available(fused, 'flower'), 0)
  assert.ok(fused.codex.includes('flower'))
  assert.ok(ITEMS.some((i) => i.rarity === 2 && fused.inventory[i.id] > (state.inventory[i.id] ?? 0)))
})

test('hatching, selecting a party, duplicate bonuses, training and evolution', () => {
  let state = start()
  state.inventory.egg = 5
  rejected(state, { type: 'team', id: 'fox' })
  state = act(state, { type: 'hatch' })
  assert.ok(state.team.includes('dragon'))
  const again = act(state, { type: 'hatch' })
  assert.equal(again.shards, state.shards + 3)
  assert.equal(again.pets.dragon.copies, 1)
  state = act(again, { type: 'hatch' }, { ...dayOne, rng: () => 0.25 })
  state = act(state, { type: 'hatch' }, { ...dayOne, rng: () => 0.55 })
  assert.equal(state.team.length, 3)
  rejected(state, { type: 'team', id: 'bunny' })
  const swapped = act(act(state, { type: 'team', id: 'fox' }), { type: 'team', id: 'bunny' })
  assert.ok(swapped.team.includes('bunny'))
  const train = act(swapped, { type: 'train', id: 'dragon' })
  assert.equal(train.coins, swapped.coins - trainCost(swapped.pets.dragon))
  const evolve = act(train, { type: 'evolve', id: 'dragon' })
  assert.equal(evolve.shards, train.shards - evolveCost(train.pets.dragon))
  assert.ok(teamPower(evolve) > teamPower(train))
  evolve.pets.dragon.stars = MAX_STARS
  evolve.pets.dragon.level = MAX_LEVEL
  rejected(evolve, { type: 'train', id: 'dragon' })
  rejected(evolve, { type: 'evolve', id: 'dragon' })
})

test('boss requires sufficient power, the requested game and score, grants once per challenge', () => {
  const area = AREAS[0]
  const state = start()
  assert.equal(petPower(state.pets.fox, area), petPower(state.pets.fox) * 2)
  rejected(state, { type: 'explore', id: AREAS[4].id })
  let pending = act(state, { type: 'explore', id: area.id })
  pending = act(pending, play('echo', 100))
  pending = act(pending, play(area.game, area.score - 1))
  assert.equal(pending.pendingBoss, area.id)
  assert.deepEqual(pending.cleared, [])
  const victory = dispatch(pending, play(area.game, area.score), dayOne)
  assert.equal(victory.loot!.boss, area.id)
  assert.equal(victory.loot!.items[area.reward], 1)
  assert.equal(victory.state.pendingBoss, null)
  assert.deepEqual(victory.state.cleared, [area.id])
  assert.equal(dispatch(victory.state, play(), dayOne).loot!.boss, undefined)
  const replay = act(victory.state, { type: 'explore', id: area.id })
  assert.ok(dispatch(replay, play(area.game, area.score), dayOne).loot!.coins < victory.loot!.coins)
  assert.equal(act(replay, { type: 'cancelBoss' }).pendingBoss, null)
})

test('seeded long runs replay exactly and survive serialization', () => {
  function run() {
    const options = { ...dayOne, rng: seededRng(845) }
    let state = start()
    for (let n = 0; n < 100; n++) {
      state = act(state, play(GAMES[n % GAMES.length], n), options)
      if (state.inventory.egg) state = act(state, { type: 'hatch' }, options)
    }
    return state
  }
  const state = run()
  assert.deepEqual(run(), state)
  assert.deepEqual(loadState(JSON.stringify(state), dayOne), state)
})

test('legacy migration and malformed saves preserve only coherent state', () => {
  assert.deepEqual(loadState('{', dayOne), start())
  assert.deepEqual(loadState({ version: 999 }, dayOne), start())
  const migrated = loadState({ version: 0, gold: 21, bag: { bench: 1 }, bestScores: { memory: 93 } }, dayOne)
  assert.equal(migrated.coins, 21)
  assert.equal(migrated.records.memory.best, 93)
  assert.deepEqual(migrated.inventory, { bench: 1 })
  const loaded = loadState(
    {
      xp: -1,
      inventory: { flower: 1, unknown: 2 },
      team: ['ghost', 'fox', 'fox'],
      decor: ['flower', 'flower', 'flower', 'ghost'],
      equipped: { weapon: 'sword' },
      pets: { fox: { level: 999, stars: -2 } },
      pendingBoss: AREAS[4].id,
    },
    dayOne,
  )
  assert.equal(loaded.xp, 0)
  assert.deepEqual(loaded.decor, ['flower', null, null, null, null])
  assert.deepEqual(loaded.team, ['fox'])
  assert.equal(loaded.pets.fox.level, MAX_LEVEL)
  assert.deepEqual(loaded.equipped, {})
  assert.deepEqual(loaded.inventory, { flower: 1 })
  assert.equal(loaded.pendingBoss, null)
})

test('difficulty adapts per game after two consistent rounds, and history is bounded', () => {
  let s = start()
  assert.equal(suggestedLevel(s, 'memory'), 1)
  s = act(s, play('memory', 90))
  assert.equal(suggestedLevel(s, 'memory'), 2)
  s = act(s, play('memory', 86))
  assert.equal(suggestedLevel(s, 'memory'), 3)
  assert.equal(suggestedLevel(s, 'reaction'), 1)
  for (let n = 0; n < 21; n++) s = act(s, play('memory', 29))
  assert.equal(suggestedLevel(s, 'memory'), 1)
  assert.equal(s.history.memory.length, 10)
  assert.deepEqual(loadState(JSON.stringify(s), dayOne), s)
})
