import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createState,
  dispatch,
  emptyLayout,
  resizeLayout,
  loadState,
  partIds,
  partLimits,
  partRecipes,
  playable,
  starterParts,
  usedParts,
  validLayout,
  type Action,
  type Layout,
} from './index.ts'

const play: Action = { type: 'play', game: 'memory', score: 65, accuracy: 0.8, difficulty: 2 }
const options = { rng: () => 0, now: () => new Date(2026, 11, 30, 12) }
const start = () => createState(options)
const trained = () => dispatch(start(), play, options).state
const board: Layout = { columns: 9, rows: 6, path: [8, 17, 16], home: 15, trees: [53], ponds: [0] }

test('training gives a starter kit once and one random part on later games', () => {
  const initial = start()
  assert.deepEqual(initial.island.parts, usedParts(initial.island.layouts[0]))
  const first = dispatch(initial, play, options)
  assert.deepEqual(first.state.island.parts, starterParts)
  assert.match(first.loot!.bonuses!.join(' '), /기본 부품 세트/)
  const next = dispatch(loadState(JSON.stringify(first.state), options), { ...play, game: 'reaction' }, options)
  assert.deepEqual(next.state.island.parts, { ...starterParts, road: starterParts.road + 1 })
  assert.match(next.loot!.bonuses!.join(' '), /길 \+1/)
  const last = dispatch(first.state, play, { ...options, rng: () => 1 })
  assert.equal(last.state.island.parts.pond, starterParts.pond + 1)
  const denied = dispatch(initial, { ...play, score: 101 }, options)
  assert.equal(denied.ok, false)
  assert.deepEqual(denied.state.island, initial.island)
  initial.equipped.weapon = 'sword'
  const battle = dispatch(initial, { type: 'defend', id: 'grove' }, options)
  assert.equal(battle.ok, true)
  assert.deepEqual(battle.state.island, initial.island)
})

test('old saves with training records receive the kit once, untrained saves stay empty', () => {
  const old = loadState({ bestScores: { memory: 50 } }, options)
  assert.deepEqual(old.island.parts, starterParts)
  assert.deepEqual(loadState(old, options).island, old.island)
  assert.deepEqual(loadState({ xp: 200, defended: ['grove'] }, options).island, start().island)
  const current = trained()
  const legacy: Partial<typeof current> = { ...current }
  delete legacy.island
  assert.deepEqual(loadState(legacy, options).island, current.island)
})

test('all six recipes are affordable together on a new save and pay from real inventory', () => {
  let s = start()
  for (const id of partIds) {
    const recipe = partRecipes[id]
    const result = dispatch(s, { type: 'makePart', id }, options)
    assert.equal(result.ok, true, result.message)
    assert.equal(result.state.coins, s.coins - recipe.coins)
    for (const [material, n] of Object.entries(recipe.cost)) {
      assert.equal(result.state.inventory[material] ?? 0, s.inventory[material] - n)
    }
    assert.equal(result.state.island.parts[id], recipe.count)
    s = result.state
  }
  assert(validLayout(board, s.island.parts))
  const trainedAfterCraft = dispatch(s, play, options).state
  assert.equal(trainedAfterCraft.island.parts.road, starterParts.road + partRecipes.road.count)
  assert.equal(trainedAfterCraft.island.parts.gate, 1)
  assert.deepEqual(loadState(s, options).island, s.island)
})

test('unknown recipes, insufficient funds or materials and full stock never incur a cost', () => {
  const s = trained()
  s.island.parts.pad = 12
  delete s.inventory.shell
  for (const id of ['pad', 'gate', 'pond', '__proto__', 'sword']) {
    const before = structuredClone(s)
    const result = dispatch(s, { type: 'makePart', id } as Action, options)
    assert(!result.ok)
    assert.deepEqual(result.state, before)
  }
  s.coins = 0
  const before = structuredClone(s)
  const result = dispatch(s, { type: 'makePart', id: 'road' }, options)
  assert(!result.ok)
  assert.deepEqual(result.state, before)
})

test('save incomplete drafts, edit without spending, and reuse removed parts', () => {
  const s = trained()
  for (const draft of [s.island.layouts[0], { ...board, home: null }, { ...board, path: [16] }]) {
    const result = dispatch(s, { type: 'layout', layout: draft }, options)
    assert(result.ok)
    assert(!playable(draft))
    assert.deepEqual(loadState(result.state, options).island.layouts[0], draft)
  }
  assert(playable(board, 1))
  assert(!playable(board, 0))
  const layout = structuredClone(board)
  assert(playable(layout))
  assert.deepEqual(usedParts(layout), { gate: 1, road: 2, home: 1, pad: 0, tree: 1, pond: 1 })
  const result = dispatch(s, { type: 'layout', layout }, options)
  assert(result.ok)
  layout.path.pop()
  assert.deepEqual(result.state.island.layouts[0], board)
  assert.deepEqual(loadState(JSON.stringify(result.state), options).island, result.state.island)
  const cleared = dispatch(result.state, { type: 'layout', layout: start().island.layouts[0] }, options)
  assert.deepEqual(cleared.state.island, s.island)
})

test('invalid geometry, excess decorations, and malformed saves cannot grant or place tiles', () => {
  for (const bad of [
    null,
    {},
    { ...board, path: null },
    { ...board, home: undefined },
    { ...board, path: [8, 9], home: 10 },
    { ...board, path: [8, 17, 8], home: 9 },
    { ...board, path: [8, 16] },
    { ...board, home: 26 },
    { ...board, path: [17, 8], home: 9 },
    { ...board, home: 17 },
    { ...board, trees: [54] },
    { ...board, ponds: [-1] },
    { ...board, trees: [0.5] },
    { ...board, trees: [0] },
    { ...board, ponds: [8] },
    { ...board, ponds: [2, 2] },
  ]) {
    assert(!validLayout(bad, partLimits))
    assert(!playable(bad as Layout))
    const loaded = loadState({ island: { parts: starterParts, layout: bad } }, options)
    assert.deepEqual(loaded.island.layouts[0], start().island.layouts[0])
  }
  const noParts = start()
  const result = dispatch(noParts, { type: 'layout', layout: board }, options)
  assert(!result.ok)
  assert.deepEqual(result.state, noParts)
  const loaded = loadState({ island: { parts: { pad: 50, road: -1, gate: '1' }, layout: board } }, options)
  assert.deepEqual(loaded.island.layouts[0], noParts.island.layouts[0])
  assert.deepEqual(loaded.island.parts, { ...noParts.island.parts, pad: 12 })
})

test('resizing retains every coordinate, path order, home and decor without cropping or wrapping', () => {
  const original = structuredClone(board)
  const larger = resizeLayout(board, 18, 12)
  assert.deepEqual(larger, {
    columns: 18,
    rows: 12,
    path: [8, 26, 25],
    home: 24,
    trees: [98],
    ponds: [0],
  })
  assert(playable(larger))
  assert.deepEqual(resizeLayout(larger, 9, 6), board)
  assert.equal(resizeLayout(larger, 8, 12), undefined)
  assert.equal(resizeLayout(larger, 18, 5), undefined)
  assert.equal(resizeLayout({ ...emptyLayout(), path: [4, 5], home: 6 }, 6, 4), undefined)
  assert.deepEqual(resizeLayout(emptyLayout(), 6, 4), emptyLayout(6, 4))
  assert.deepEqual(board, original)
  assert(playable({ ...emptyLayout(18, 12), path: [179, 197], home: 215 }))
  assert(!playable({ ...emptyLayout(18, 12), path: [17, 18], home: 19 }))
  for (const [columns, rows] of [
    [5, 4],
    [19, 12],
    [6, 3],
    [6, 13],
    [6.5, 10],
    [9, NaN],
  ]) {
    assert.equal(resizeLayout(emptyLayout(), columns, rows), undefined)
    assert(!validLayout(emptyLayout(columns, rows), partLimits))
  }
})

test('three independent maps reuse the same part collection and save their own dimensions', () => {
  let s = trained()
  assert.equal(s.island.current, 0)
  assert.equal(s.island.layouts.length, 3)
  assert.notEqual(s.island.layouts[0].path, s.island.layouts[1].path)
  assert(s.island.layouts.every((l) => l.columns === 15 && l.rows === 10))
  const expected = [board, resizeLayout(board, 18, 12)!, resizeLayout(board, 10, 7)!]
  for (const [index, layout] of expected.entries()) {
    const selected = dispatch(s, { type: 'selectMap', index }, options)
    assert(selected.ok)
    assert.equal(selected.state.island.current, index)
    const result = dispatch(selected.state, { type: 'layout', layout }, options)
    assert(result.ok)
    assert.deepEqual(result.state.island.parts, starterParts)
    s = result.state
  }
  assert.deepEqual(loadState(JSON.stringify(s), options).island, {
    parts: starterParts,
    current: 2,
    layouts: expected,
  })
  for (const index of [-1, 0.5, 3, NaN]) {
    const result = dispatch(s, { type: 'selectMap', index }, options)
    assert(!result.ok)
    assert.deepEqual(result.state.island, s.island)
  }
  const restored = loadState(
    { island: { ...s.island, current: 3, layouts: [board, {}, expected[2], board] } },
    options,
  )
  assert.equal(restored.island.current, 0)
  assert.deepEqual(restored.island.layouts, [board, emptyLayout(), expected[2]])
})

test('single-board preview saves retain their original 9×6 indices and exact part counts', () => {
  const { columns, rows, ...layout } = board
  const parts = { gate: 1, road: 12, home: 1, pad: 3, tree: 2, pond: 1 }
  const loaded = loadState({ ...trained(), island: { parts, layout: { ...layout, pads: [7] } } }, options)
  assert.deepEqual(loaded.island, { parts, layouts: [board, emptyLayout(), emptyLayout()], current: 0 })
  assert.deepEqual(loadState(loaded, options).island, loaded.island)
  assert(!validLayout(layout, parts))
  assert(!dispatch(loaded, { type: 'layout', layout: layout as Layout }, options).ok)
})

test('old tower markers free up every slot without changing map tiles or capacity', () => {
  const state = trained()
  const layouts = [board, resizeLayout(board, 11, 8)!, resizeLayout(board, 18, 12)!]
  const legacy = layouts.map((l) => ({ ...l, pads: [7, l.columns * l.rows - 1] }))
  legacy[0].pads = [7]
  const restored = loadState({ ...state, island: { ...state.island, layouts: legacy, current: 2 } }, options)
  assert.deepEqual(restored.island, { parts: starterParts, layouts, current: 2 })
  assert.deepEqual(resizeLayout(restored.island.layouts[2], 9, 6), board)
  const reused = { ...restored.island.layouts[2], trees: [7] }
  assert.ok(dispatch(restored, { type: 'layout', layout: reused }, options).ok)
  assert.deepEqual(loadState(JSON.stringify(restored), options).island, restored.island)
})
