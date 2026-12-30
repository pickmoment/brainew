import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, cellSize, distance } from '../defense/battle.ts'
import { AREAS } from './catalog.ts'
import { createState } from './state.ts'
import type { Layout } from './types.ts'

// The route enters and exits vertically and crosses several adjacent bends.
function withCapacity(count = 5) {
  const state = createState()
  state.island.parts.pad = count
  return state
}
const zigzag: Layout = {
  columns: 9,
  rows: 6,
  path: [0, 9, 10, 19, 18, 27, 28, 29, 20, 11, 2, 3],
  home: 12,
  trees: [30],
  ponds: [39, 40],
}
test('practice keeps the route and decorations while allowing free placement', () => {
  const game = new Battle(withCapacity(), AREAS[0], zigzag)
  assert.deepEqual(game.road[0], { x: 20, y: 19 })
  assert.deepEqual(game.road.at(-1), { x: 104, y: 47 })
  assert.deepEqual(
    [
      { x: 49, y: 17 },
      { x: 103, y: 71 },
    ].map((p) => game.placement(p).point),
    [
      { x: 48, y: 19 },
      { x: 104, y: 75 },
    ],
  )
  assert.deepEqual(game.custom?.trees, [{ x: 104, y: 103 }])
  assert.deepEqual(game.custom?.ponds, [
    { x: 104, y: 131 },
    { x: 132, y: 131 },
  ])
  assert.equal(game.length, cellSize * zigzag.path.length)
  assert.equal(game.build({ x: 104, y: 47 }, 'fire'), false)
  assert.ok(game.build({ x: 104, y: 75 }, 'leaf'))
  game.towers[0]!.delay = 90
  game.tick(0)
  const first = game.enemies[0]
  for (const waypoint of game.road.slice(1, -1)) {
    game.tick(cellSize / first.speed)
    assert.ok(distance(first, waypoint) < 1e-8)
  }
  const lives = game.lives
  first.hp = 300
  game.tick(cellSize / first.speed)
  assert.equal(game.lives, lives)
  game.tick(game.clash!.duration)
  assert.equal(game.lives, lives - 1)
})
test('a passing enemy keeps its own speed around a one-cell hairpin', () => {
  const game = new Battle(withCapacity(), AREAS[0], zigzag)
  game.wave = 3
  game.build({ x: 48, y: 19 }, 'ice')
  game.towers[0]!.delay = 90
  while (game.enemies.length < 2) game.tick(1 / 60)
  const [first, wing] = game.enemies
  first.speed = 0
  first.dist = cellSize * 3
  wing.dist = first.dist - wing.speed / 2
  for (let frame = 0; frame < 30; frame++) game.tick(1 / 60)
  assert.ok(distance(first, wing) < 1e-8)
  assert.ok(distance(first.view, wing.view) >= 7)
  game.tick(1 / 60)
  assert.ok(wing.dist > first.dist)
})
test('the tower limit depends on inventory and leaves empty tiles available to pets', () => {
  const game = new Battle(withCapacity(8), AREAS[0], {
    columns: 9,
    rows: 6,
    path: [45, 46, 47, 48, 49, 50, 51, 52],
    home: 53,
    trees: Array.from({ length: 36 }, (_, i) => i),
    ponds: [44],
  })
  assert.equal(game.custom?.petSpaces.length, 8)
  assert.equal(game.towers.length, 8)
})

test('board width and height are independent, including at the 18×12 limit', () => {
  for (const [columns, rows] of [
    [6, 4],
    [15, 10],
    [6, 12],
    [18, 4],
    [18, 12],
  ]) {
    const last = columns * rows - 1
    const game = new Battle(withCapacity(), AREAS[0], {
      columns,
      rows,
      path: [last - 2 * columns - 1, last - 2 * columns, last - columns],
      home: last,
      trees: [last - 2],
      ponds: [last - 3],
    })
    assert.equal(game.width, columns * cellSize + 12)
    assert.equal(game.height, rows * cellSize + 10)
    assert.deepEqual(game.road.at(-1), { x: game.width - 20, y: game.height - 19 })
    assert.deepEqual(game.placement({ x: game.width - 16, y: 16 }).point, { x: game.width - 20, y: 19 })
    assert.deepEqual(game.placement({ x: 18, y: game.height - 16 }).point, { x: 20, y: game.height - 19 })
    assert.equal(game.custom?.petSpaces.length, columns * rows - 6)
    assert.equal(game.length, 3 * cellSize)
  }
  const official = new Battle(createState(), AREAS[0])
  assert.deepEqual([official.width, official.height], [264, 178])
})

test('enemies can reach the last bend of a full 18×12 map', () => {
  const columns = 18,
    rows = 12
  const cells = Array.from({ length: columns * rows }, (_, i) => {
    const row = Math.floor(i / columns)
    return row % 2 === 0 ? i : (row + 1) * columns - 1 - (i % columns)
  })
  const game = new Battle(withCapacity(), AREAS[0], {
    columns,
    rows,
    path: cells.slice(0, -2),
    home: cells.at(-2)!,
    trees: [],
    ponds: [],
  })
  assert.equal(game.length, 214 * cellSize)
  game.build({ x: 20, y: game.height - 19 }, 'fire')
  game.towers[0]!.delay = 90
  game.tick(0)
  const enemy = game.enemies[0]
  enemy.dist = game.length - cellSize / 2
  game.tick(0)
  assert.equal(enemy.x, 20 + cellSize * 1.5)
  assert.equal(enemy.y, game.height - 19)
  assert.equal(distance(enemy.view, enemy), 0)
  const lives = game.lives
  enemy.hp = 300
  game.tick(cellSize / 2 / enemy.speed)
  assert.equal(game.lives, lives)
  game.tick(game.clash!.duration)
  assert.equal(game.lives, lives - 1)
})
