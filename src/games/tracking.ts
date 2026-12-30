import { t, fmt } from '../i18n.ts'
import { type Paint, ink, pink, teal, gold, cream } from './paint.ts'
import type { Challenges, Round } from './challenges.ts'

export type Tracking = { mode: 'grid' | 'free'; total: number; targets: number; speed: number }
export function trackingDefaults(level: number): Tracking {
  return {
    mode: level === 5 ? 'free' : 'grid',
    total: [6, 9, 9, 12, 12][level - 1],
    targets: [1, 1, 2, 2, 3][level - 1],
    speed: [0, 1, 1, 2, 2][level - 1],
  }
}

type Point = { x: number; y: number }
export function adjustTracking(current: Tracking, action: number): Partial<Tracking> {
  const delta = action % 2 ? 1 : -1
  if (action < 12) return { mode: action === 10 ? 'grid' : 'free' }
  if (action < 14) return { total: 6 + clamp(current.total - 6 + 3 * delta, 6) }
  if (action < 16) return { targets: 1 + clamp(current.targets - 1 + delta, 2) }
  return { speed: clamp(current.speed + delta, 2) }
}
const speeds = ['느리게', '보통', '빠르게']
const modes = ['자리 교환', '자유 이동']
export function trackingLabel(s: Tracking) {
  return [
    t(modes[s.mode === 'free' ? 1 : 0]),
    t('전체 별'),
    fmt(s.total),
    t('추적할 별'),
    fmt(s.targets),
    t(speeds[s.speed]),
    t('방향키로 설정 변경'),
  ].join('  ')
}

export function trackingIntro(p: Paint, settings: Tracking, level: number, focus: number) {
  const { x, w, h } = p
  const width = Math.min(w - 28, 400)
  p.fill(0, 0, w, h * 0.24, '#c2ebfd')
  p.icon('cloud', w * 0.08, h * 0.14, 72)
  p.icon('cloud', w * 0.9, h * 0.08, 90)
  p.icon('star', x - 103, h * 0.081, 32)
  p.text(t('별 추적') + '  ·  Lv. ' + fmt(level), x, h * 0.081, 25, ink, 166)
  p.text(t('황금별을 끝까지 모두 따라가요.'), x, h * 0.158, 16)
  for (let i = 0; i < 2; i++) {
    const cx = x + ((i ? 1 : -1) * width) / 4
    const selected = i === Number(settings.mode === 'free')
    p.box(cx, h * 0.254, width / 2 - 7, 42, selected ? teal : cream, focus === 0 ? '#265be7' : ink)
    p.text((selected ? '✓  ' : '') + t(modes[i]), cx, h * 0.254, 17, ink, width / 2 - 18)
    p.zone(cx, h * 0.254, width / 2 - 4, 48, 10 + i)
  }
  const labels = ['전체 별', '추적할 별', '이동 속도']
  const values = [fmt(settings.total), fmt(settings.targets), t(speeds[settings.speed])]
  const positions = [settings.total / 3 - 2, settings.targets - 1, settings.speed]
  for (let i = 0; i < 3; i++) {
    const y = h * (0.385 + 0.115 * i)
    p.box(x, y, width, 46, focus === i + 1 ? '#d1eeff' : cream, focus === i + 1 ? '#265be7' : ink, 2)
    p.text(t(labels[i]), x - width / 2 + (width - 186) / 2, y, 16, ink, width - 193)
    p.text(values[i], x + width / 2 - 96, y, 17, ink, 83)
    for (let j = 0; j < 2; j++) {
      const cx = x + width / 2 - (j ? 28 : 164)
      const disabled = positions[i] === j * 2
      p.box(cx, y - 1, 38, 33, disabled ? '#dedfe4' : gold, ink, 2)
      p.text(j ? '+' : '−', cx, y - 1, 21, disabled ? '#798191' : ink)
      p.zone(cx, y, 48, 46, 12 + 2 * i + j)
    }
  }
  p.text(t('방향키로 설정 변경'), x, h * 0.71, 14, '#52627e')
}
type Motion = (i: number, step: number) => Point
const position = (i: number, cols: number) => ({ x: i % cols, y: Math.floor(i / cols) })
const mix = (a: Point, b: Point, u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })
const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x))

// Leave a lane between simultaneous arcs so passing stars stay distinguishable.
function gridMotion(
  bank: Challenges,
  level: number,
  cols: number,
  rows: number,
  moves: number,
  targets: number[],
): Motion {
  const frames = [Array.from({ length: cols * rows }, (_, i) => i)]
  const swaps: boolean[] = []
  const phase = bank.rand(2)
  for (let step = 0; step < moves; step++) {
    const prev = frames[step]
    const dest = prev.map((_, i) => i)
    const kind = level === 1 ? 0 : step % (level === 2 ? 2 : 3)
    const focus = position(prev[targets[step % targets.length]], cols)
    swaps.push(kind === 0)
    if (!kind) {
      const horizontal = (phase + step + Math.floor(step / 2)) % 2 === 0
      const size = horizontal ? cols : rows
      const offset = size === 3 ? clamp((horizontal ? focus.x : focus.y) - bank.rand(2), 1) : 0
      const delta = horizontal ? 1 : cols
      for (let i = 0; i < dest.length; i++) {
        const { x, y } = position(i, cols)
        if ((horizontal ? y - focus.y : x - focus.x) % 2 !== 0) continue
        const a = (horizontal ? x : y) - offset
        if (a >= 0 && a % 2 === 0 && a + offset + 1 < size) {
          dest[i] = i + delta
          dest[i + delta] = i
        }
      }
    } else {
      // A four-star turn or a relay around the entire perimeter.
      const x = kind === 1 ? clamp(focus.x - bank.rand(2), cols - 2) : 0
      const y = kind === 1 ? clamp(focus.y - bank.rand(2), rows - 2) : 0
      const right = kind === 1 ? x + 1 : cols - 1
      const bottom = kind === 1 ? y + 1 : rows - 1
      const ring: number[] = []
      for (let i = x; i < right; i++) ring.push(y * cols + i)
      for (let i = y; i < bottom; i++) ring.push(i * cols + right)
      for (let i = right; i > x; i--) ring.push(bottom * cols + i)
      for (let i = bottom; i > y; i--) ring.push(i * cols + x)
      if (bank.rand(2)) ring.reverse()
      ring.forEach((v, i) => (dest[v] = ring[(i + 1) % ring.length]))
    }
    frames.push(prev.map((v) => dest[v]))
  }
  return (i, step) => {
    const k = Math.min(moves - 1, Math.floor(step))
    const a = position(frames[k][i], cols),
      b = position(frames[k + 1][i], cols)
    const angle = (step - k) * Math.PI
    const v = mix(a, b, (1 - Math.cos(angle)) / 2)
    if (swaps[k]) {
      const arc = Math.sin(angle) * 0.34
      v.x -= (b.y - a.y) * arc
      v.y += (b.x - a.x) * arc
    }
    return v
  }
}

// Simulate backwards from the answer grid. This gives continuous landings without
// snapping nearby stars into the wrong slots or depending on the render frame rate.
function freeMotion(bank: Challenges, cols: number, rows: number, moves: number): Motion {
  const rate = 48
  const balls = Array.from({ length: cols * rows }, (_, i) => {
    const angle = (bank.rand(360) * Math.PI) / 180
    return { ...position(i, cols), vx: (Math.cos(angle) * 1.5) / rate, vy: (Math.sin(angle) * 1.5) / rate }
  })
  const frames: Point[][] = []
  for (let frame = 0; frame <= moves * rate; frame++) {
    frames.push(balls.map(({ x, y }) => ({ x, y })))
    for (const b of balls) {
      b.x += b.vx
      b.y += b.vy
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]
        for (let j = 0; j < i; j++) {
          const b = balls[j]
          const distance = Math.hypot(b.x - a.x, b.y - a.y)
          if (distance >= 0.73) continue
          const nx = (b.x - a.x) / distance,
            ny = (b.y - a.y) / distance
          const push = (0.73 - distance) / 2
          a.x -= push * nx
          a.y -= push * ny
          b.x += push * nx
          b.y += push * ny
          const impact = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
          if (impact > 0) {
            a.vx -= impact * nx
            a.vy -= impact * ny
            b.vx += impact * nx
            b.vy += impact * ny
          }
        }
      }
      for (const b of balls) {
        const x = Math.min(cols - 0.75, Math.max(-0.25, b.x))
        const y = Math.min(rows - 0.75, Math.max(-0.25, b.y))
        if ((b.x - x) * b.vx > 0) b.vx *= -1
        if ((b.y - y) * b.vy > 0) b.vy *= -1
        b.x = x
        b.y = y
      }
    }
  }
  return (i, step) => {
    const f = (moves - step) * rate,
      k = Math.floor(f)
    return mix(frames[k][i], frames[Math.min(frames.length - 1, k + 1)][i], f - k)
  }
}

export function trackingRound(
  bank: Challenges,
  level: number,
  options: Tracking,
  reduced: boolean,
  onHit?: (index: number, kind: 'step') => void,
): Round {
  const { total, targets: count, speed, mode } = options
  const cols = total === 12 ? 4 : 3,
    rows = total / cols
  const ids = Array.from({ length: total }, (_, i) => i)
  const targets = bank.shuffle(ids).slice(0, count)
  const moves = 4 + Math.ceil(level / 2)
  const step = [850, 720, 600][speed]
  const peek = 1050 + 360 * (count - 1),
    end = peek + moves * step
  const motion =
    mode === 'grid' ? gridMotion(bank, level, cols, rows, moves, targets) : freeMotion(bank, cols, rows, moves)
  const cells = ids.map((i) => {
    const { x, y } = motion(i, moves)
    return Math.round(y) * cols + Math.round(x)
  })
  const found = new Set<number>()
  const partial = () => Math.round((80 * found.size) / count)
  let wrong = -1,
    sounded = false
  const reviewTime = reduced ? 1450 : moves * 335 + 850
  function draw(p: Paint, time: number, over: boolean, review = false) {
    const cell = Math.min((p.w - 22) / (cols + 0.45), (p.room - 8) / (rows + 0.45))
    const f = clamp((time - peek) / step, moves)
    const settled = time >= end
    const point = (i: number, at: number) => {
      const { x, y } = motion(i, at)
      return { x: p.x + (x - (cols - 1) / 2) * cell, y: p.y + (y - (rows - 1) / 2) * cell }
    }
    p.box(p.x, p.y, (cols + 0.45) * cell, (rows + 0.45) * cell, '#35456c')
    // Draw the cards underneath the path, including the static reduced-motion review.
    if (settled) {
      for (const i of ids) {
        const { x, y } = point(i, moves)
        const a = cells[i]
        const correct = found.has(a) || (over && targets.includes(i))
        p.box(x, y, cell * 0.84, cell * 0.84, correct ? teal : wrong === a ? pink : '#566a96', ink, 2)
      }
    }
    if (review || (!reduced && f > 0 && !settled)) {
      for (const i of review ? targets : ids) {
        const length = review ? (reduced ? moves : 1.35) : 0.24
        const samples = review ? (reduced ? moves * 10 : 18) : 4
        for (let j = samples; j > 0; j--) {
          const at = f - (length * j) / samples
          if (at < 0) continue
          const { x, y } = point(i, at)
          const size = (review ? 6 : 8) * (1 - j / (samples * 1.4))
          p.fill(x - size / 2, y - size / 2, size, size, review ? '#ffda75bb' : '#a6d5ff75')
        }
      }
    }
    for (const i of ids) {
      const { x, y } = point(i, f)
      const a = cells[i]
      const reveal = targets.includes(i) && (over || time < peek || (level === 1 && f < 1) || found.has(a))
      if (settled) p.zone(x, y, cell * 0.93, cell * 0.93, a)
      const pulse = !reduced && reveal && time < peek ? Math.sin((Math.PI * 2 * time) / peek) ** 2 : 0
      if (pulse > 0.35) {
        const d = cell * 0.32
        for (const sign of [-1, 1]) {
          p.fill(x + sign * d - 4, y - 1, 8, 3, gold)
          p.fill(x + sign * d - 1, y - 4, 3, 9, gold)
        }
      }
      p.icon('star', x, y, cell * (0.5 + pulse * 0.12), reveal ? {} : { y: '#edf7ff', d: '#90b7e2' })
    }
  }
  return {
    grid: cols,
    duration: end + 2900 + (count - 1) * 1600,
    prompt: (time) =>
      time < peek
        ? t('황금별 {n}개를 기억해요', { n: fmt(count) })
        : time < end
          ? t('황금별을 끝까지 모두 따라가요.')
          : t('황금별은 어디에 있을까요?') + '  ' + fmt(found.size) + ' / ' + fmt(count),
    paint: (p, time, over) => draw(p, time, over),
    review: {
      duration: reviewTime,
      paint(p, ms) {
        const progress = reduced ? 1 : clamp((ms - 200) / (moves * 335), 1)
        draw(p, peek + progress * moves * step, true, true)
      },
    },
    tick(time) {
      if (time >= end && !sounded) {
        sounded = true
        bank.beep(7)
      }
    },
    answer(a, time) {
      if (time < end || found.has(a)) return
      if (!targets.some((i) => cells[i] === a)) {
        wrong = a
        return { correct: false, points: partial(), label: t('아쉬워요') }
      }
      found.add(a)
      if (found.size === count) return { correct: true, points: 100, label: t('모두 찾았어요!') }
      onHit?.(a, 'step')
      bank.beep(7 + 2 * found.size)
    },
    expire: () => ({ correct: false, points: partial(), label: t('시간 종료') }),
  }
}
