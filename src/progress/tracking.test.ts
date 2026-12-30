import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Challenges, type Round } from '../games/challenges.ts'
import { trackingDefaults, adjustTracking } from '../games/tracking.ts'
import type { Paint } from '../games/paint.ts'

function draw(round: Round, time: number, review = false) {
  const stars: { x: number; y: number; gold: boolean; cell?: number }[] = []
  let cell: number | undefined
  const paint = {
    x: 174,
    y: 262,
    w: 348,
    room: 296,
    box() {},
    fill() {},
    zone(_x: number, _y: number, _w: number, _h: number, n: number) {
      cell = n
    },
    icon(_name: string, x: number, y: number, _size: number, palette: Record<string, string>) {
      stars.push({ x, y, gold: !palette.y, cell })
    },
  } as unknown as Paint
  if (review) round.review!.paint(paint, time)
  else round.paint(paint, time, false)
  return stars
}
test('tracking keeps all sizes on screen, separated through motion and aligned for selection', () => {
  for (const mode of ['free', 'grid'] as const)
    for (const total of [6, 9, 12]) {
      for (let level = 1; level <= 5; level++) {
        const bank = new Challenges(42 + level, () => {})
        bank.tracking = { ...trackingDefaults(level), mode, total }
        bank.reduced = true
        const r = bank.make('track', level, 0)
        const final = draw(r, r.duration - 1)
        assert.deepEqual(
          final.map((s) => s.cell).sort((a, b) => a! - b!),
          Array.from({ length: total }, (_, i) => i),
        )
        const unit = final.find((s) => s.cell === 1)!.x - final.find((s) => s.cell === 0)!.x
        for (let time = 0; time < r.duration; time += 25) {
          const points = draw(r, time)
          assert.equal(points.length, total)
          for (const [i, p] of points.entries()) {
            assert.ok(p.x > unit * 0.25 && p.x < 348 - unit * 0.25 && Math.abs(p.y - 262) < 148 - unit * 0.25)
            for (let j = 0; j < i; j++) {
              const gap = Math.hypot(points[j].x - p.x, points[j].y - p.y) / unit
              assert.ok(gap > 0.64, [mode, total, level, time, i, j, gap].join(' '))
            }
          }
          if (points[0].cell !== undefined) break
        }
      }
    }
})
test('three gold stars replay their original paths, settle once and allow any selection order', () => {
  const tones: number[] = []
  const bank = new Challenges(101, (n) => tones.push(n))
  const r = bank.make('track', 5, 0)
  const start = draw(r, 0).filter((s) => s.gold)
  assert.equal(start.length, 3)
  assert.deepEqual(
    draw(r, 0, true).filter((s) => s.gold),
    start,
  )
  const end = r.duration - 1
  r.tick!(end)
  r.tick!(end)
  assert.equal(tones.length, 1)
  const final = draw(r, r.review!.duration, true).filter((s) => s.gold)
  const [a, b, c] = final.map((s) => s.cell!)
  assert.equal(r.answer(c, 0), undefined)
  assert.equal(r.answer(c, end), undefined)
  assert.equal(r.answer(c, end), undefined)
  assert.equal(r.answer(a, end), undefined)
  assert.equal(r.expire!().points, 53)
  assert.equal(r.answer(b, end)?.points, 100)
  assert.deepEqual(
    draw(r, end).filter((s) => s.gold),
    final,
  )
})
test('manual tracking options stay within playable limits', () => {
  const settings = trackingDefaults(3)
  for (const action of [11, 13, 15, 17])
    for (let i = 0; i < 5; i++) Object.assign(settings, adjustTracking(settings, action))
  assert.deepEqual(settings, trackingDefaults(5))
  for (const action of [10, 12, 14, 16])
    for (let i = 0; i < 5; i++) Object.assign(settings, adjustTracking(settings, action))
  assert.deepEqual(settings, trackingDefaults(1))
})
