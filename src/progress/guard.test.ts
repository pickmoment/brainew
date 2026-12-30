import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, weapons, type Kind } from '../defense/battle.ts'
import { Clash, guardStats } from '../defense/guard.ts'
import { AREAS, createState } from './index.ts'

const rolls =
  (...values: number[]) =>
  () =>
    values.shift()!
const rookie = guardStats(createState().pets.fox)

test('only deployed companion levels set the team attack and defense, independent of tower upgrades', () => {
  const s = createState()
  assert.deepEqual(rookie, { attack: 6, defense: 2 })
  s.pets.fox.level = 5
  s.pets.fox.stars = 3
  s.pets.fox.copies = 4
  s.pets.owl = { ...s.pets.fox, id: 'owl', level: 2 }
  s.pets.bear = { ...s.pets.fox, id: 'bear', level: 9 }
  s.team.push('owl')
  s.equipped.weapon = 'stormBlade'
  s.gear.stormBlade = [{ level: 1, locked: false, seed: 9 }]
  const snapshot = structuredClone(s)
  const b = new Battle(s, AREAS[1])
  assert.deepEqual(b.guard, { attack: 22, defense: 9 })
  b.funds = 500
  b.build({ x: 28, y: 92 }, 'leaf')
  b.boonSeconds = 6
  b.choose('range')
  for (const kind of Object.keys(weapons) as Kind[]) {
    assert.deepEqual(
      [1, 2, 3].map((level) => b.attack(kind, level)),
      [1, 2, 3.6].map((f) => Math.round(weapons[kind].damage * f)),
    )
  }
  assert.ok(b.upgrade(0))
  assert.equal(b.attack('leaf', b.towers[0]!.level), 18)
  assert.deepEqual(b.guard, { attack: 22, defense: 9 })
  assert.deepEqual(s, snapshot)
})

test('the actual symbols decide the hit, block, delay and kill bonus', () => {
  const mixed = new Clash(rookie, 'imp', 12, rolls(0, 0.25, 0.5))
  assert.deepEqual(mixed.reels, ['sword', 'shield', 'bolt'])
  assert.deepEqual([mixed.multiplier, mixed.damage, mixed.block, mixed.reward], [1, 12, 6, 4])
  const pair = new Clash(rookie, 'imp', 27, rolls(0, 0.5, 0))
  assert.deepEqual([pair.multiplier, pair.damage, pair.block, pair.reward], [1.5, 27, 6, 7])
  const stars = new Clash(rookie, 'boss', 108, () => 0.75)
  stars.time = pair.time = 0.91
  assert.equal(pair.landed, 3)
  assert.equal(stars.landed, 2)
  assert.deepEqual([stars.multiplier, stars.damage, stars.block, stars.reward], [3, 108, 6, 37])
  const shields = new Clash(rookie, 'boss', 48, () => 0.25)
  assert.deepEqual(
    [shields.damage, shields.block, shields.counter, shields.result, shields.reward],
    [0, 24, 24, 'repel', 0],
  )
})

function siege(random: () => number) {
  const b = new Battle(createState(), AREAS[0], undefined, random)
  b.build({ x: 28, y: 86 }, 'leaf')
  b.towers[0]!.delay = 60
  for (let i = 0; i < 300; i++) b.tick(1 / 60)
  assert.equal(b.enemies.length, 6)
  return b
}

test('arrivals keep HP and shields, freeze road and boon clocks and resolve exactly once in order', () => {
  const b = siege(rolls(0, 0.25, 0.5, 0.75, 0.75, 0.75))
  const [first, second, waiting] = b.enemies
  first.dist = second.dist = b.length
  first.hp = 11
  first.shield = 14
  b.boonSeconds = 4
  b.tick(0)
  const clash = b.clash!
  assert.equal(clash.hp, 25)
  assert.equal(clash.counter, 7)
  const { lives, funds } = b
  const dist = waiting.dist
  b.tick(0.8)
  assert.equal(b.lives, lives)
  assert.equal(b.remaining, 6)
  b.choose('lives')
  b.cast()
  b.defend()
  assert.equal(b.ward + b.cooldown, 0)
  assert.equal(b.upgrade(0), false)
  b.tick(0.2)
  assert.equal(b.lives, lives - 1)
  b.tick(1)
  assert.notEqual(b.clash, clash)
  assert.equal(b.remaining, 5)
  b.tick(1.4)
  assert.equal(b.funds, funds + 16)
  b.tick(1.3)
  assert.equal(b.clash, undefined)
  assert.equal(b.funds, funds + 16)
  assert.equal(b.lives, lives - 1)
  assert.equal(b.kills, 1)
  assert.equal(b.boonSeconds, 4)
  assert.equal(waiting.dist, dist)
  b.tick(1 / 60)
  assert.ok(waiting.dist > dist)
})

test('a final boss can be blocked without loot, or break through even with lives left', () => {
  for (const hp of [48, 49]) {
    const b = siege(() => 0.25)
    for (const e of b.enemies) e.hp = 0
    const boss = b.enemies[0]
    Object.assign(boss, { type: 'boss', hp, dist: b.length })
    const { funds, lives } = b
    b.tick(0)
    assert.equal(b.remaining, 1)
    b.tick(1.4)
    assert.equal(b.wave, 1)
    assert.equal(b.phase, 'fight')
    b.tick(1.3)
    assert.equal(b.kills, 0)
    assert.equal(b.phase, hp === 48 ? 'fight' : 'lost')
    assert.equal(b.wave, hp === 48 ? 2 : 1)
    assert.equal(b.lives, hp === 48 ? lives : 0)
    assert.equal(b.funds, funds + (hp === 48 ? b.waveReward : 0))
  }
})
