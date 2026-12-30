import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../defense/battle.ts'
import { loadState, AREAS, GAMES } from './index.ts'
import { masteryCount, masteryText } from './mastery.ts'
const scored = (n: number) =>
  loadState({ version: 1, records: Object.fromEntries(GAMES.map((id) => [id, { best: n, last: 10 }])) })
test('training rewards unlock from existing best scores and are independent of later misses', () => {
  const past = scored(70)
  assert.equal(masteryCount(past), 10)
  assert.equal(masteryCount(scored(69)), 0)
  assert.equal(new Set(GAMES.map(masteryText)).size, 10)
  const base = new Battle(scored(69), AREAS[0])
  const b = new Battle(past, AREAS[0])
  assert.equal(b.lives, base.lives + 1)
  assert.equal(b.funds, base.funds + 15)
  assert.equal(b.range('ice'), base.range('ice') + 4)
  assert.equal(b.recharge, base.recharge - 1)
  assert.equal(b.lightning, Math.round(base.lightning * 1.15))
  assert.equal(b.attack('leaf'), base.attack('leaf'))
  assert.equal(b.range('leaf'), base.range('leaf') + 4 + 5)
  for (const game of [b, base]) {
    game.build({ x: 28, y: 86 }, 'leaf')
    game.tick(0.01)
  }
  assert.ok(b.towers[0]!.delay < base.towers[0]!.delay)
  for (const game of [b, base]) {
    game.upgrade(0)
    for (let i = 0; i < 1800 && game.wave === 1; i++) game.tick(1 / 60)
    assert.equal(game.kills, 6)
  }
  assert.equal(b.wave, 2)
  assert.equal(base.wave, 2)
  assert.equal(b.funds - base.funds, 20)
  assert.deepEqual(loadState(past), past)
})
