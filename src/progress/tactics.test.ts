import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, refund, repairCost, type Effect, type Kind } from '../defense/battle.ts'
import { AREAS, createState } from './index.ts'

const dt = 1 / 60
function fixture(wave: number, kind: Kind = 'leaf') {
  const b = new Battle(createState(), AREAS[0])
  b.wave = wave
  b.lives = 50
  b.build({ x: 28, y: 86 }, kind)
  const tower = b.towers[0]!
  tower.delay = 60
  const effects: Effect[] = []
  b.effect = (e) => effects.push(e)
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      b.tick(dt)
      // Crew travel and stamina use road time.
      while (b.clash && b.phase === 'fight') b.tick(b.clash.duration)
    }
  }
  advance(1)
  return { b, tower, effects, advance }
}

test('difficulty changes resources, enemies and ward cooldown and locks at first purchase', () => {
  const games = (['easy', 'normal', 'hard'] as const).map((mode) => {
    const b = new Battle(createState(), AREAS[0])
    b.setMode('hard')
    b.setMode(mode)
    b.build({ x: 28, y: 86 }, 'leaf')
    b.setMode('normal')
    assert.equal(b.mode, mode)
    b.tick(dt)
    b.defend()
    return b
  })
  const [easy, normal, hard] = games
  assert.equal(easy.funds, normal.funds + 55)
  assert.equal(hard.lives, normal.lives - 2)
  assert.equal(easy.lives, normal.lives + 3)
  assert.deepEqual(
    games.map((b) => b.wardCooldown),
    [12, 16, 20],
  )
  for (const key of ['max', 'speed'] as const) {
    const [a, b, c] = games.map((g) => g.enemies[0][key])
    assert.ok(a < b && b < c)
  }
})

test('ranger closes a shared shortcut without ejecting units or rewinding survivors', () => {
  const { b, advance, tower } = fixture(4)
  const tunnel = b.tunnel!
  assert.ok(b.enemies[0].digging)
  assert.equal(b.dispatchRemoval(), false)
  b.defend()
  advance(99)
  assert.ok(tunnel.open && !b.sealed)
  b.funds = 7
  assert.equal(b.dispatchRemoval(), false)
  b.funds = 12
  tower.armor = 1
  assert.ok(b.dispatchRemoval())
  assert.ok(b.dispatchRepair(0))
  assert.equal(b.funds, 0)
  assert.equal(b.dispatchRemoval(), false)
  advance(90)
  assert.equal(b.ranger.phase, 'work')
  assert.equal(b.mechanic.phase, 'work')
  assert.equal(b.sealed, false)
  advance(50)
  assert.equal(b.sealed, true)
  assert.equal(tower.armor, 2)
  const [miner, rock, , follower] = b.enemies
  assert.ok(miner.progress > tunnel.end && rock.shortcut && rock.progress < tunnel.end)
  const point = { x: (tunnel.from.x + tunnel.to.x) / 2, y: (tunnel.from.y + tunnel.to.y) / 2 }
  assert.equal(b.placement(point).error, 'road')
  for (let i = 0; i < 130; i++) {
    const progress = miner.progress
    advance(1)
    assert.ok(Math.abs(miner.progress - progress - miner.speed * dt) < 1e-6)
  }
  assert.equal(b.tunnel, undefined)
  assert.equal(b.placement(point).error, undefined)
  assert.ok(follower.dist > tunnel.start && !follower.shortcut)
  assert.equal(rock.progress, rock.dist)
  assert.equal(b.ranger.energy, 2)
})

test('a wave change leaves an open shortcut and damage intact and allows work to continue', () => {
  const { b, tower, advance } = fixture(4)
  advance(560)
  tower.armor = 1
  const tunnel = b.tunnel
  assert.ok(tunnel?.open)
  assert.ok(b.dispatchRemoval())
  assert.ok(b.dispatchRepair(0))
  for (const e of b.enemies) {
    e.hp = 1
    e.shield = 0
  }
  b.cast()
  assert.equal(b.wave, 5)
  assert.equal(b.tunnel, tunnel)
  assert.equal(tower.armor, 1)
  advance(155)
  assert.equal(tower.armor, 2)
  assert.equal(b.tunnel, undefined)
})

test('killing a digging miner prevents the bypass and straight roads get siege units', () => {
  const { b, advance } = fixture(4)
  b.enemies[0].hp = 1
  b.cast()
  advance(200)
  assert.equal(b.tunnel, undefined)
  const straight = new Battle(createState(), AREAS[0], {
    columns: 6,
    rows: 4,
    path: [0, 1, 2, 3, 4],
    home: 5,
    trees: [],
    ponds: [],
  })
  straight.wave = 4
  assert.ok(!straight.preview.includes('miner') && straight.preview.includes('siege'))
})

test('ward protects without repairing, zero armor restarts at half speed until serviced', () => {
  const { b, tower, advance, effects } = fixture(6)
  const foe = b.enemies[0]
  foe.speed = 0
  assert.equal(foe.aim, tower)
  advance(268)
  assert.ok(tower.disabled > 3)
  b.defend()
  assert.equal(tower.armor, 0)
  assert.ok(tower.disabled > 3)
  advance(215)
  assert.equal(tower.disabled, 0)
  assert.equal(tower.armor, 0)
  assert.ok(tower.delay > 0.5)
  assert.ok(effects.some((e) => e.type === 'guard'))
  assert.ok(!effects.some((e) => e.type === 'repair'))
  const cooldown = b.wardCooldown
  b.defend()
  assert.equal(b.wardCooldown, cooldown)
})

test('mechanic accepts one tower, charges the quoted price and restores only after travel and work', () => {
  const { b, tower, advance, effects } = fixture(6)
  assert.ok(b.build({ x: 166, y: 90 }, 'leaf'))
  const other = b.towers[1]!
  other.armor = 1
  const value = refund(tower)
  const initial = b.funds
  assert.equal(b.dispatchRepair(0), false)
  assert.equal(b.dispatchRepair(7), false)
  assert.equal(b.funds, initial)
  advance(78)
  assert.equal(repairCost(tower), 4)
  assert.ok(b.dispatchRepair(0))
  assert.equal(tower.armor, 1)
  assert.equal(b.dispatchRepair(1), false)
  assert.deepEqual(b.mechanic.position, b.road.at(-1))
  advance(48)
  assert.equal(b.mechanic.phase, 'travel')
  assert.notDeepEqual(b.mechanic.position, b.road.at(-1))
  tower.armor = 0
  advance(48)
  assert.equal(b.mechanic.phase, 'work')
  assert.equal(tower.armor, 0)
  assert.equal(b.dispatchRepair(0), false)
  advance(60)
  assert.equal(tower.armor, 2)
  assert.equal(other.armor, 1)
  assert.equal(refund(tower), value)
  assert.equal(b.wardCooldown, 0)
  assert.equal(b.funds, initial - 4)
  assert.equal(effects.filter((e) => e.type === 'repair').length, 1)
  b.phase = 'lost'
  assert.equal(b.dispatchRepair(1), false)
})

test('repair fees vary by tower and damage, selling recalls the mechanic and refunds the original fee', () => {
  for (const [kind, price] of [
    ['leaf', 4],
    ['ice', 5],
    ['arc', 6],
    ['fire', 7],
  ] as const) {
    const { b, tower, advance } = fixture(1, kind)
    tower.armor = 1
    assert.equal(repairCost(tower), price)
    tower.armor = 0
    assert.equal(repairCost(tower), 2 * price)
    const funds = b.funds
    assert.ok(b.dispatchRepair(0))
    advance(90)
    assert.ok(b.sell(0))
    assert.equal(b.mechanic.phase, 'return')
    assert.equal(b.funds, funds + refund(tower))
    assert.ok(b.build(tower, 'leaf'))
    const next = b.towers[0]!
    next.armor = 1
    advance(120)
    assert.equal(next.armor, 1)
  }
})

test('consecutive orders exhaust energy and only time at headquarters restores it', () => {
  const { b, tower, advance } = fixture(1)
  for (let i = 0; i < 3; i++) {
    tower.armor = 1
    assert.ok(b.dispatchRepair(0))
    for (let j = 0; j < 160 && b.mechanic.job; j++) advance(1)
    assert.equal(b.mechanic.phase, 'return')
    assert.equal(b.mechanic.energy, 2 - i)
  }
  tower.armor = 1
  const funds = b.funds
  assert.equal(b.dispatchRepair(0), false)
  assert.equal(b.funds, funds)
  advance(65)
  assert.equal(b.mechanic.energy, 0)
  assert.equal(b.mechanic.phase, 'return')
  advance(300)
  assert.equal(b.mechanic.phase, 'rest')
  assert.deepEqual(b.mechanic.position, b.road.at(-1))
  assert.equal(b.mechanic.energy, 0)
  advance(20)
  assert.equal(b.mechanic.energy, 1)
  assert.ok(b.canRepair(0))
  advance(600)
  assert.equal(b.mechanic.energy, 3)
  assert.equal(b.mechanic.phase, 'ready')
})

test('paid repair restarts a disabled tower, insufficient funds leave it untouched', () => {
  const { b, tower, advance } = fixture(6)
  b.enemies[0].speed = 0
  advance(268)
  assert.equal(tower.armor, 0)
  assert.equal(repairCost(tower), 8)
  b.funds = 7
  const before = { ...tower }
  assert.equal(b.canRepair(0), false)
  assert.equal(b.dispatchRepair(0), false)
  assert.deepEqual(tower, before)
  assert.equal(b.funds, 7)
  b.funds = 8
  assert.ok(b.dispatchRepair(0))
  assert.equal(b.funds, 0)
  advance(150)
  assert.equal(tower.armor, 2)
  assert.equal(tower.disabled, 0)
  assert.equal(tower.shots, 1)
})

test('lightning and arc tower cancel siege windup, arc jumps to distinct enemies', () => {
  const { b, tower, effects, advance } = fixture(6, 'arc')
  b.cast()
  assert.equal(b.enemies[0].aim, undefined)
  for (let i = 0; i < 167; i++) {
    for (const enemy of b.enemies) enemy.speed = 0
    advance(1)
  }
  assert.equal(b.enemies[0].aim, tower)
  tower.delay = 0
  advance(1)
  assert.equal(b.enemies[0].aim, undefined)
  const strikes = effects.filter((e) => e.type === 'arc')
  assert.equal(strikes.length, 3)
  assert.equal(new Set(strikes.map((e) => e.to)).size, 3)
})

test('frost suppresses healing and fire consumes frost for a stronger impact', () => {
  const { b, advance, tower, effects } = fixture(4, 'ice')
  advance(270)
  const healer = b.enemies.find((e) => e.type === 'healer')!
  const ally = b.enemies.at(-2)!
  ally.hp -= 10
  healer.frost = 0.2
  advance(1)
  assert.equal(ally.hp, ally.max - 10)
  advance(14)
  assert.equal(ally.hp, ally.max)
  assert.ok(effects.some((e) => e.type === 'heal'))
  tower.priority = 'special'
  tower.delay = 0
  advance(1)
  assert.ok(healer.frost > 0)
  const before = healer.hp
  tower.kind = 'fire'
  tower.delay = 0
  advance(1)
  assert.equal(healer.frost, 0)
  assert.equal(before - healer.hp, Math.min(before, Math.round(b.attack('fire') * 1.55)))
  assert.ok(effects.some((e) => e.type === 'shatter'))
})

test('fire spends half the damage to break a shield and every fourth leaf shot is critical', () => {
  const { b, advance, tower, effects } = fixture(7, 'fire')
  advance(42)
  const enemy = b.enemies[1]
  assert.ok(enemy.shield > 0)
  const shield = enemy.shield
  tower.delay = 0
  advance(1)
  const damage = b.attack('fire')
  assert.equal(enemy.shield, Math.max(0, shield - 2 * damage))
  assert.equal(enemy.max - enemy.hp, Math.max(0, damage - Math.ceil(shield / 2)))
  tower.kind = 'leaf'
  tower.shots = 3
  tower.delay = 0
  advance(1)
  assert.equal(effects.at(-1)?.big, true)
  assert.equal(effects.at(-1)?.amount, Math.round(b.attack('leaf') * 1.75))
})

test('free placement protects roads, occupied ground and map edges without spending rubies', () => {
  const b = new Battle(createState(), AREAS[0])
  const funds = b.funds
  assert.equal(b.placement({ x: 12, y: 80 }).error, 'edge')
  assert.equal(b.placement({ x: 13, y: 80 }).error, undefined)
  assert.equal(b.placement({ x: 84, y: 80 }).error, 'road')
  assert.equal(b.placement({ x: 85, y: 80 }).error, undefined)
  assert.equal(b.placement({ x: 250, y: 98 }).error, 'home')
  assert.equal(b.placement({ x: 250, y: 97 }).error, undefined)
  for (const p of [...b.road, { x: 62, y: 80 }, { x: 80, y: 78 }, { x: 1, y: 4 }, { x: NaN, y: 40 }])
    assert.equal(b.build(p, 'leaf'), false)
  assert.equal(b.phase, 'prep')
  assert.equal(b.funds, funds)
  assert.ok(b.build({ x: 94, y: 70 }, 'leaf'))
  assert.equal(b.towers[0]!.x, 94)
  assert.equal(b.placement({ x: 94, y: 94 }).error, 'tower')
  assert.equal(b.placement({ x: 94, y: 95 }).error, undefined)
  assert.equal(b.build({ x: 95, y: 78 }, 'ice'), false)
  assert.equal(b.funds, funds - 55)
  assert.ok(b.sell(0))
  assert.ok(b.build({ x: 98, y: 79 }, 'ice'))
  assert.equal(b.towers[0]!.y, 79)
})

test('new towers redirect future digs and active tunnels remain clear', () => {
  const { b } = fixture(4)
  const { from, to } = b.tunnel!
  const point = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  assert.equal(b.placement(point).error, 'road')
  assert.equal(b.build(point, 'leaf'), false)
  const fresh = new Battle(createState(), AREAS[0])
  fresh.wave = 4
  assert.ok(fresh.build(point, 'leaf'))
  fresh.tick(dt)
  assert.ok(fresh.tunnel)
  assert.notDeepEqual(fresh.tunnel.from, from)
})

test('custom maps need no marked pads, snap to empty tiles, use owned parts and leave the layout intact', () => {
  const s = createState()
  s.island.parts.pad = 1
  const layout = { columns: 6, rows: 4, path: [0, 1, 2], home: 3, trees: [6], ponds: [7] }
  const before = structuredClone(layout)
  const b = new Battle(s, AREAS[0], layout)
  for (const x of [20, 48]) {
    assert.equal(b.placement({ x, y: 47 }).error, 'scenery')
    assert.equal(b.build({ x, y: 47 }, 'leaf'), false)
  }
  assert.ok(b.build({ x: 79, y: 48 }, 'leaf'))
  assert.equal(b.towers[0]!.x, 76)
  assert.equal(b.towers[0]!.y, 47)
  assert.equal(b.placement({ x: 104, y: 75 }).error, 'limit')
  assert.ok(b.sell(0))
  assert.ok(b.build({ x: 104, y: 75 }, 'arc'))
  assert.deepEqual(layout, before)
  assert.equal(s.island.parts.pad, 1)
})
