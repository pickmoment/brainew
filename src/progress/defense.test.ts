import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, distance } from '../defense/battle.ts'
import { AREAS, createState } from './index.ts'

const dt = 1 / 60
function march(wave: number, area = AREAS[0]) {
  const battle = new Battle(createState(), area)
  battle.wave = wave
  battle.build({ x: battle.road[0].x === 9 ? 28 : 236, y: battle.road[0].y === 46 ? 86 : 92 }, 'leaf')
  // Let the wave travel without being shot down.
  battle.towers[0]!.delay = 60
  return battle
}

test('units can pass a stopped or slowed leader at a corner in every region', () => {
  for (const area of AREAS) {
    for (const speed of [0, 38]) {
      const b = march(3, area)
      while (b.enemies.length < 2) b.tick(dt)
      const [first, wing] = b.enemies
      const bend = distance(b.road[0], b.road[1])
      first.speed = speed
      first.frost = 5
      first.dist = bend - (speed / 2) * 0.5
      wing.dist = bend - wing.speed * 0.5
      for (let i = 0; i < 30; i++) b.tick(dt)
      assert.ok(Math.abs(first.dist - bend) < 1e-8)
      assert.ok(Math.abs(wing.dist - bend) < 1e-8)
      assert.ok(distance(first, wing) < 1e-8)
      assert.ok(distance(first.view, wing.view) >= 7)
      const hp = first.hp
      b.towers[0]!.delay = 0
      b.tick(dt)
      assert.ok(wing.dist > first.dist)
      assert.equal(first.hp, hp)
      assert.ok(wing.hp < wing.max, 'the tower tracks the new leader')
    }
  }
})

test('every wave keeps independent speeds through crowds', () => {
  for (let wave = 1; wave <= 10; wave++) {
    const b = march(wave)
    let passed = false
    for (let frame = 0; frame < 1800 && b.phase === 'fight' && b.wave === wave; frame++) {
      const prior = new Map(b.enemies.map((e) => [e, e.dist]))
      const elapsed = b.clash ? 0 : dt
      b.tick(dt)
      for (const [i, e] of b.enemies.entries()) {
        assert.ok(Math.abs(e.dist - (prior.get(e) ?? 0) - e.speed * elapsed) < 1e-8)
        for (let j = 0; j < i; j++) {
          const leader = b.enemies[j]
          if (e.dist > leader.dist) passed = true
          if (Math.abs(e.dist - leader.dist) < 1) assert.ok(distance(e.view, leader.view) > 6)
        }
      }
    }
    if (wave > 2) assert.ok(passed, 'expected an overtake in wave ' + wave)
  }
})

test('lightning still freezes the group and a lone survivor merges back to center', () => {
  const b = march(3)
  while (b.enemies.length < 2) b.tick(dt)
  const [first, wing] = b.enemies
  first.dist = 55
  wing.dist = 45
  for (let i = 0; i < 15; i++) b.tick(dt)
  const start = { ...first.view }
  assert.notEqual(first.lane, 0)
  wing.hp = 1
  b.cast()
  for (let i = 0; i < 25; i++) b.tick(dt)
  assert.deepEqual(first.view, start)
  for (let i = 0; i < 60; i++) b.tick(dt)
  assert.equal(first.lane, 0)
  assert.ok(first.dist > 65)
})

test('a successful build starts combat and a last-hit bolt continues into the next wave', () => {
  const game = new Battle(createState(), AREAS[0])
  assert.equal(game.build({ x: -90, y: 20 }, 'leaf'), false)
  game.tick(1)
  assert.equal(game.phase, 'prep')
  assert.equal(game.enemies.length, 0)
  game.build({ x: 28, y: 86 }, 'leaf')
  assert.equal(game.phase, 'fight')
  game.sell(0)
  for (let i = 0; i < 280; i++) game.tick(dt)
  assert.equal(game.enemies.length, 6)
  const before = game.funds
  for (const e of game.enemies) e.hp = 1
  game.cast()
  assert.equal(game.wave, 2)
  assert.equal(game.phase, 'fight')
  assert.equal(game.funds, before + 24 + 30)
  game.tick(dt)
  assert.equal(game.enemies.length, 1)
  assert.ok(game.enemies[0].dist > 0)
  assert.ok(game.cooldown > 0)
})

test('boons allow one choice and time out after six active seconds at each speed', () => {
  for (const speed of [1, 2, 3]) {
    for (const choice of ['range', 'funds', 'auto'] as const) {
      const game = march(3)
      const lives = game.lives
      for (let i = 0; i < 400; i++) game.tick(dt, speed)
      assert.equal(game.enemies.length, 9)
      for (const enemy of game.enemies) enemy.hp = 1
      game.cast()
      assert.equal(game.wave, 4)
      const funds = game.funds
      assert.equal(game.boonSeconds, 6)
      if (choice !== 'auto') game.choose(choice)
      for (let i = 0; i < 360 * speed - 1; i++) {
        game.tick(dt, speed)
        // Keep the road clock running without triggering a base encounter.
        for (const enemy of game.enemies) enemy.speed = 0
      }
      assert.equal(game.lives, lives)
      game.tick(dt, speed)
      assert.equal(game.boonSeconds, 0)
      game.choose('lives')
      assert.equal(game.lives, choice === 'auto' ? lives + 2 : lives)
      assert.equal(game.reach, choice === 'range' ? 12 : 0)
      assert.ok(game.funds >= funds + (choice === 'funds' ? 125 : 0))
    }
  }
})
