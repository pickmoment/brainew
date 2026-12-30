import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Challenges, counts, type Round } from '../games/challenges.ts'
import { beatAt, beatTime, rhythmBpm } from '../games/rhythm.ts'
import type { Paint } from '../games/paint.ts'

test('four count-in beats, quarter notes, offbeats and hold releases stay on the same clock', () => {
  for (let level = 1; level <= 5; level++) {
    const bpm = [60, 75, 90, 105, 120][level - 1]
    assert.equal(rhythmBpm(level), bpm)
    const bank = new Challenges(61, () => {})
    let elapsed = 0,
      offbeats = 0,
      holds = 0
    for (let i = 0; i < counts.coord; i++) {
      const round = bank.make('coord', level, i)
      const { at, hold, lanes } = round.note!
      const hit = elapsed + at
      const half = Math.round((hit * bpm) / 30000)
      assert.equal(hit, Math.round((half * 30000) / bpm))
      if (!i) assert.equal(half, 8)
      if (half % 2) offbeats++
      else {
        assert.equal(beatAt(level, hit - 0.1), half / 2 - 1)
        assert.equal(beatAt(level, hit), half / 2)
      }
      if (hold) {
        holds++
        assert.equal(lanes.length, 1)
        assert.equal(hit + hold, beatTime(level, half / 2 + 1))
      }
      elapsed += round.duration
    }
    assert.equal(offbeats, level === 5 ? 6 : level === 4 ? 3 : 0)
    assert.equal(holds, level >= 4 ? 3 : 0)
  }
})

// Only capture note sprites. Other effects and controls do not affect the chart.
function stars(round: Round, t: number, h: number) {
  const points: { x: number; y: number }[] = []
  const paint = {
    w: 360,
    room: h,
    x: 180,
    y: 300,
    box() {},
    fill() {},
    text() {},
    zone() {},
    icon(name: string, x: number, y: number) {
      if (name === 'star') points.push({ x, y })
    },
  }
  round.paint(paint as unknown as Paint, t, false)
  return points
}
for (let d = 1; d <= 5; d++) {
  test('rhythm ' + d + ' keeps note velocity across previews, chords, holds, misses and beat changes', () => {
    for (const h of [296, 512]) {
      const bank = new Challenges(45, () => {})
      const rounds = Array.from({ length: counts.coord }, (_, i) => bank.make('coord', d, i))
      for (const [i, r] of rounds.entries()) {
        const { at, hold, lanes, late, travel } = r.note!
        assert.equal(r.duration, at + hold + late)
        const line = 300 + h * 0.21
        for (const point of stars(r, at, h).slice(0, lanes.length)) assert.equal(point.y, line)
        const hit = i % 2 === 0
        if (hit) {
          for (const lane of lanes) r.answer(lane, at)
          r.tick!(at + hold)
          assert.equal(r.expire!().points, 100)
        } else assert.equal(r.expire!().points, 0)
        const next = rounds[i + 1]
        if (!next) break
        for (let j = 0; j < next.note!.lanes.length; j++) {
          const n = (hit || hold ? 0 : lanes.length) + j
          const a = stars(r, r.duration - 16, h)[n],
            b = stars(r, r.duration, h)[n]
          const c = stars(next, 0, h)[j],
            e = stars(next, 16, h)[j]
          assert.equal(b.x, c.x)
          assert.ok(Math.abs(b.y - c.y) < 0.001, 'transition at ' + i)
          assert.ok(Math.abs(b.y - a.y - (h * 0.31 * 16) / travel) < 0.001)
          assert.ok(Math.abs(e.y - c.y - (h * 0.31 * 16) / travel) < 0.001)
        }
      }
    }
  })
}

test('every independent left and right configuration uses every lane with no cross-hand chord on one side', () => {
  for (let left = 1; left <= 3; left++)
    for (let right = 1; right <= 3; right++) {
      const bank = new Challenges(931, () => {})
      bank.hands = { left, right }
      const used = new Set<number>()
      for (let i = 0; i < counts.coord; i++) {
        const { lanes } = bank.make('coord', 5, i).note!
        lanes.forEach((lane) => used.add(lane))
        if (lanes.length === 2) assert.ok(lanes[0] < left && lanes[1] >= left)
      }
      assert.deepEqual(
        [...used].sort(),
        Array.from({ length: left + right }, (_, i) => i),
      )
    }
})
test('partial chords, late second hits, wrong lanes and early hold release cannot score', () => {
  const bank = new Challenges(61, () => {})
  const make = (i: number) => bank.make('coord', 5, i)
  for (const gap of [undefined, 165, 35]) {
    const r = make(2)
    const { at, lanes } = r.note!
    r.answer(lanes[0], at)
    if (gap) r.answer(lanes[1], at + gap)
    assert.equal(r.expire!().correct, gap === 35)
  }
  for (const age of [0, 350, 500]) {
    const r = make(3)
    const { at, lanes } = r.note!
    r.answer(lanes[0], at)
    r.release!(lanes[0], at + age)
    r.tick!(at + 550)
    assert.equal(r.expire!().correct, age === 500)
  }
  const wrong = make(0)
  wrong.answer((wrong.note!.lanes[0] + 1) % 6, wrong.note!.at)
  assert.equal(wrong.expire!().correct, false)
})

test('the wider hand leads two phrases and every eight beats switch the lead', () => {
  for (let level = 1; level <= 5; level++) {
    const songs = new Set<string>()
    for (const seed of [17, 43, 108, 294, 525, 837])
      for (const left of [1, 2, 3])
        for (const right of [1, 2, 3]) {
          const bank = new Challenges(seed, () => {})
          bank.hands = { left, right }
          const notes = Array.from({ length: counts.coord }, (_, i) => bank.make('coord', level, i).note!)
          const countsByPhrase = [0, 0, 0]
          for (const [i, n] of notes.entries())
            for (const lane of n.lanes) countsByPhrase[Math.floor(i / 8)] += lane < left ? 1 : -1
          const [a, b, c] = countsByPhrase
          assert.ok(a * b < 0 && b * c < 0)
          if (left !== right) assert.equal(Math.sign(a + b + c), Math.sign(left - right))
          if (left === 1 && right === 1) songs.add(JSON.stringify(notes.map((n) => n.lanes)))
          assert.equal(new Set(notes.flatMap((n) => n.lanes)).size, left + right)
        }
    assert.ok(songs.size > 2)
  }
})

test('late hold starts where the player caught the star without snapping back', () => {
  const r = new Challenges(61, () => {}).make('coord', 5, 3)
  const t = r.note!.at + 90
  const before = stars(r, t, 436)[0]
  r.answer(r.note!.lanes[0], t)
  assert.deepEqual(stars(r, t, 436)[0], before)
})
