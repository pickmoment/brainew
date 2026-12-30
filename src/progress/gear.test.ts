import assert from 'node:assert/strict'
import { test } from 'node:test'
import { comboChains } from '../games/challenges.ts'
import {
  AREAS,
  ITEMS,
  gearCatalog,
  rollGear,
  bonuses,
  setCount,
  styles,
  recommend,
  available,
  loadState,
  createState,
  dispatch,
  canFuse,
  trainCost,
  evolveCost,
  seededRng,
  suggestedLevel,
  type GameState,
  type Action,
  type Build,
} from './index.ts'
const withItems = (inventory: Record<string, number>) => loadState({ version: 1, inventory, shards: 80 })
const equip = (s: GameState, id: string, index = 0) => apply(s, { type: 'equip', id, index })
function apply(s: GameState, a: Action) {
  const r = dispatch(s, a, { rng: () => 0.25 })
  assert.ok(r.ok, r.message)
  return r.state
}
const perfect = {
  type: 'play',
  game: 'reaction',
  score: 100,
  accuracy: 1,
  difficulty: 1,
  bestCombo: 7,
  chains: 1,
} as const
const ids = gearCatalog.filter((i) => i.storm).map((i) => i.id)
const always = { rng: () => 0.99 }

test('seeded gear has the specified counts for every tier and stable v2 results', () => {
  const rng = seededRng(880)
  for (const item of gearCatalog) {
    const rank = item.rarity
    assert.ok(item.element && item.slot)
    for (let i = 0; i < 150; i++) {
      const r = rollGear(item, { level: 2, locked: false, seed: Math.floor(rng() * 2 ** 32) })
      assert.ok([rank - 1, rank].includes(Object.keys(r.stats).length))
      assert.ok([[0], [0], [0, 1], [1], [1, 2], [2, 3]][rank - 1].includes(r.unique.length))
      assert.equal(new Set(r.unique).size, r.unique.length)
      assert.ok(!r.unique.includes(undefined as never))
      assert.ok(r.quality >= 1 && r.quality <= 100)
    }
  }
  const s = loadState({ version: 1, inventory: { sword: 3 }, equipped: { weapon: 'sword' }, xp: 1200 })
  assert.equal(s.version, 2)
  assert.equal(s.equipped.weapon, 'sword')
  assert.equal(s.gear.sword.length, 3)
  assert.deepEqual(
    rollGear(
      ITEMS.find((i) => i.id === 'sword')!,
      s.gear.sword[0],
    ),
    { quality: 24, stats: { luck: 2 }, unique: [], power: 3 },
  )
  assert.deepEqual(loadState(JSON.stringify(s)), s)
})
test('equipping, protecting, crafting and fusing use individual copies', () => {
  let s = withItems({ sword: 6, ruby: 2 })
  s = apply(s, { type: 'lock', id: 'sword', index: 3 })
  const chosen = s.gear.sword[3]
  s = equip(s, 'sword', 3)
  assert.deepEqual(s.gear.sword[0], chosen)
  s = equip(s, 'sword', 4)
  const worn = s.gear.sword[0]
  assert.equal(available(s, 'sword'), 4)
  const free = s.gear.sword.filter((g, i) => i && !g.locked)
  free[0].level = 99
  s = apply(s, { type: 'fuse', id: 'sword' })
  assert.deepEqual(s.gear.sword[0], worn)
  assert.ok(s.gear.sword.some((g) => g.level === 99))
  s = apply(s, { type: 'craft', id: 'rubySword' })
  assert.deepEqual(s.gear.sword, [worn, chosen])
  assert.equal(s.inventory.sword, 2)
  assert.equal(dispatch(s, { type: 'craft', id: 'rubySword' }).ok, false)
  assert.deepEqual(loadState(s), s)
})
test('storm thresholds and permanent unlock leave records untouched', () => {
  let s = withItems(Object.fromEntries(ids.map((id) => [id, 1])))
  const baseline = dispatch(s, perfect, always).state
  for (const id of ids) {
    s = equip(s, id)
    const n = setCount(s)
    const r = dispatch(s, perfect, always)
    const notes = r.loot!.bonuses!.join()
    assert.equal(notes.includes('폭풍 2세트'), n >= 2)
    assert.equal(notes.includes('폭풍 3세트 · 코인 +5'), n >= 3)
    assert.equal(notes.includes('폭풍 4세트'), n >= 4)
    assert.equal(!!s.pets.sparkfox, n === 5)
    assert.deepEqual(r.state.records, baseline.records)
    assert.deepEqual(r.state.history, baseline.history)
    assert.equal(suggestedLevel(r.state, 'reaction'), suggestedLevel(baseline, 'reaction'))
  }
  const off = loadState(equip(s, ids[0]))
  assert.ok(off.pets.sparkfox)
  assert.equal(setCount(off), 4)
  assert.equal(
    dispatch(withItems({ egg: 1 }), { type: 'hatch' }, { rng: () => 1 }).state.pets.sparkfox,
    undefined,
  )
})
test('chains count separate streaks and reset at a missed input', () => {
  const from = (s: string) => comboChains([...s].map((c) => ({ correct: c === '1' })))
  assert.equal(from('111101111'), 0)
  assert.equal(from('1111101111111111'), 3)
  assert.equal(from('1'.repeat(24)), 4)
})
test('matching equipment boosts only its power, decor stacks once and luck affects rare threshold', () => {
  const s = equip(createState(), 'sword')
  assert.equal(bonuses(s, AREAS[1]).power, 4)
  assert.equal(bonuses(s, AREAS[0]).power, 3)
  const placed = loadState({ inventory: { fountain: 2, bench: 1 }, decor: ['fountain', 'fountain', 'bench'] })
  assert.equal(bonuses(placed).stats.luck, 5)
  const play = { ...perfect, score: 0, accuracy: 0 }
  const fixed = { rng: () => 0.14 }
  assert.equal(dispatch(createState(), play, fixed).grade, 2)
  const result = dispatch(placed, play, fixed)
  assert.equal(result.grade, 3)
  assert.equal(result.loot!.coins, 7)
})
test('training and evolution use the displayed discounts', () => {
  const s = equip(
    loadState({ inventory: { campfire: 1, phoenix: 1 }, decor: ['campfire'], shards: 30 }),
    'phoenix',
  )
  const cost = trainCost(s.pets.fox, s),
    shards = evolveCost(s.pets.fox, s)
  assert.ok(cost < 25 && shards < 5)
  assert.equal(apply(s, { type: 'train', id: 'fox' }).coins, s.coins - cost)
  assert.equal(apply(s, { type: 'evolve', id: 'fox' }).shards, s.shards - shards)
})
test('mill keeps partial time, caps offline income once and stops when removed', () => {
  let time = Date.now()
  const clock = { now: () => new Date(time) }
  let s = dispatch(withItems({ windmill: 1 }), { type: 'place', slot: 0, id: 'windmill' }, clock).state
  const collect = () => dispatch(s, { type: 'mill' }, clock)
  time += 599999
  assert.equal(collect().ok, false)
  time += 600002
  s = collect().state
  assert.equal(s.coins, 110)
  assert.equal(s.millSince, time - 1)
  time += 86400000
  s = loadState(collect().state, clock)
  assert.equal(s.coins, 470)
  assert.equal(collect().ok, false)
  s = dispatch(s, { type: 'place', slot: 0, id: null }, clock).state
  time += 600000
  assert.equal(s.millSince, null)
  assert.equal(collect().ok, false)
})
test('all six previews apply exactly the recommended copies without mutating the original', () => {
  const s = withItems(Object.fromEntries(gearCatalog.map((i) => [i.id, 3])))
  const before = structuredClone(s)
  assert.equal(Object.keys(styles).length, 6)
  for (const id of Object.keys(styles) as Build[]) {
    const picks = recommend(s, id)
    assert.equal(picks.length, 5)
    const next = apply(s, { type: 'build', id })
    for (const p of picks) {
      assert.ok(Object.values(next.equipped).includes(p.id))
      assert.deepEqual(next.gear[p.id][0], s.gear[p.id][p.index])
    }
  }
  assert.deepEqual(s, before)
})
test('legendary fusion, guaranteed mythic roll and combo-only Phoenix proc', () => {
  const s = withItems({ star: 3 })
  const f = dispatch(s, { type: 'fuse', id: 'star' }, { rng: () => 0 }).state
  assert.equal(f.inventory.phoenix, 1)
  assert.equal(canFuse(f, 'phoenix'), false)
  const owner = equip(withItems({ phoenix: 1 }), 'phoenix')
  const play = (bestCombo: number, r: number) =>
    dispatch(
      owner,
      { ...perfect, game: 'coord', bestCombo, chains: Math.floor(bestCombo / 5) },
      { rng: () => r },
    )
  assert.equal(play(10, 0).grade, 6)
  assert.equal(play(9, 0).loot!.bonuses!.join().includes('불사조'), false)
  assert.equal(play(10, 0.149).loot!.bonuses!.join().includes('불사조'), true)
  assert.equal(play(10, 0.15).loot!.bonuses!.join().includes('불사조'), false)
})
test('crafted equipment takes the player level and boss-only effects trigger on a win', () => {
  const s = createState()
  s.xp = 360
  const item = apply(s, { type: 'craft', id: 'stormBoots' })
  assert.equal(item.gear.stormBoots[0].level, 4)
  const boss = equip(loadState({ inventory: { tent: 1, stormShield: 1 }, decor: ['tent'] }), 'stormShield')
  boss.pendingBoss = 'grove'
  const result = dispatch(boss, { ...perfect, game: 'memory' }, always)
  assert.equal(result.loot!.boss, 'grove')
  assert.match(result.loot!.bonuses!.join(), /보스 보상 \+15%/)
  assert.match(result.loot!.bonuses!.join(), /보물 사냥/)
})
