import { chart, defaultHands, rhythmRound, type Hands } from './rhythm.ts'
import { Paint, ink, teal, pink, gold, sky, cream } from './paint.ts'
import { fmt, t as tr } from '../i18n.ts'

type Report = { points: number; correct: boolean; label: string; ms?: number }
export type Round = {
  duration: number
  cueAt?: number
  note?: { lanes: number[]; at: number; hold: number; late: number; travel: number }
  release?: (i: number, time: number) => void
  prompt: (time: number) => string
  paint: (p: Paint, time: number, over: boolean) => void
  answer: (i: number, time: number) => Report | undefined
  expire?: () => Report
  tick?: (time: number) => void
  grid?: number
}

export function comboChains(results: readonly { correct: boolean }[]) {
  let streak = 0,
    chains = 0
  for (const r of results) {
    streak = r.correct ? streak + 1 : 0
    if (streak && streak % 5 === 0) chains++
  }
  return chains
}
export const counts: Record<string, number> = {
  memory: 4,
  reaction: 7,
  coord: 24,
  track: 4,
  switch: 12,
  logic: 6,
  space: 6,
  echo: 4,
  focus: 8,
  stop: 16,
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const mark = (
  correct: boolean,
  label = tr(correct ? '정답!' : '아쉬워요'),
  points = correct ? 100 : 0,
): Report => ({ points, correct, label })
type Beep = (note: number) => void

function options(
  p: Paint,
  n: number,
  answer: number,
  choice: number,
  over: boolean,
  draw: (x: number, y: number, i: number, size: number) => void,
) {
  const cell = Math.min((p.w - 18) / n, p.room * 0.45, 148)
  for (let i = 0; i < n; i++) {
    const x = p.x + (i - (n - 1) / 2) * cell,
      y = p.y + p.room * 0.245
    p.box(
      x,
      y,
      cell - 9,
      cell - 12,
      over && answer === i ? teal : over && choice === i ? pink : '#fff',
      '#465679',
    )
    draw(x, y - 9, i, cell)
    p.text(i + 1, x, y + cell / 2 - 21, 13, '#526480')
    p.zone(x, y, cell - 8, cell - 6, i)
  }
}

function grid(p: Paint, n: number, draw: (x: number, y: number, i: number, size: number) => string | void) {
  const cell = Math.min(p.room, p.w - 22) / n
  for (let i = 0; i < n * n; i++) {
    const x = p.x + ((i % n) - (n - 1) / 2) * cell,
      y = p.y + (Math.floor(i / n) - (n - 1) / 2) * cell
    p.zone(x, y, cell - 2, cell - 2, i)
    draw(x, y, i, cell - 8)
  }
}

// Reflect the displayed shape horizontally before applying clockwise quarter turns.
function transform(shape: number[], operation: number) {
  return shape.map((part) => {
    let x = part % 3,
      y = Math.floor(part / 3)
    if (operation >= 4) x = 2 - x
    for (let i = 0; i < operation % 4; i++) [x, y] = [2 - y, x]
    return y * 3 + x
  })
}

function block(p: Paint, x: number, y: number, size: number, shape: number[]) {
  const unit = Math.floor(size / 3)
  for (const [index, part] of shape.entries()) {
    const a = (part % 3) - 1,
      b = Math.floor(part / 3) - 1
    const l = x + a * unit - unit / 2,
      t = y + b * unit - unit / 2
    p.fill(l, t, unit, unit, ink)
    p.fill(l + 1, t + 1, unit - 2, unit - 2, index ? sky : gold)
    p.fill(l + 3, t + 2, unit - 6, 3, '#ffffffa0')
  }
}

// Each instance owns its seeded stream. Drawing and input never consume random values.
export class Challenges {
  state: number
  stopTargets: number[] = []
  rhythm: number[] = []
  hands?: Hands
  private song?: ReturnType<typeof chart>
  private switchRules: number[] = []
  beep: Beep
  private readonly onHit?: (index: number, kind: boolean | 'step') => void
  constructor(seed: number, beep: Beep, onHit?: (index: number, kind: boolean | 'step') => void) {
    this.state = seed >>> 0
    this.onHit = onHit
    this.beep = beep
    this.stopTargets = this.shuffle(range(counts.stop)).slice(0, 10)
    this.rhythm = range(counts.coord).map(() => this.rand(2))
  }
  rand(n: number) {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0
    return Math.floor((this.state * n) / 4294967296)
  }
  shuffle<T>(list: T[]) {
    const a = list.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const k = this.rand(i + 1)
      ;[a[i], a[k]] = [a[k], a[i]]
    }
    return a
  }
  make(id: string, d: number, r: number): Round {
    let choice = -1
    if (id === 'memory') {
      const n = d >= 3 ? 4 : 3,
        count = Math.min(6, 2 + d + Math.floor(r / 2) - Number(d >= 3))
      const order = this.shuffle(range(n * n))
      const stars = order.slice(0, count),
        hearts = d === 1 ? [] : order.slice(count, count + d)
      // A horizontal flip changes columns, a vertical flip changes rows.
      const flip = d < 3 ? 0 : d === 3 ? r % 2 : d === 4 ? 1 + (r % 2) : [1, 2, 3, 3][r]
      const targets = stars.map((i) => {
          const x = i % n,
            y = Math.floor(i / n)
          return (flip & 2 ? n - 1 - y : y) * n + (flip & 1 ? n - 1 - x : x)
        }),
        found: number[] = []
      const peek = d === 1 ? 1640 : 1900 + count * 65
      const preview = [
        d === 1 ? '별의 위치를 기억해요' : '별만 기억해요 · 하트는 무시',
        '별만 기억해요 · 좌우 반전',
        '별만 기억해요 · 상하 반전',
        '별만 기억해요 · 180° 회전',
      ][flip]
      const recall = [
        '별이 있던 칸을 골라요  {found} / {count}',
        '좌우를 바꿔 골라요  {found} / {count}',
        '상하를 바꿔 골라요  {found} / {count}',
        '180° 돌려서 골라요  {found} / {count}',
      ][flip]
      return {
        duration: peek + (flip ? 6900 : 4800),
        grid: n,
        prompt: (t) => (t < peek ? tr(preview) : tr(recall, { found: fmt(found.length), count: fmt(count) })),
        paint: (p, t, over) =>
          grid(p, n, (x, y, i, s) => {
            const seen = found.includes(i),
              visible = over ? targets.includes(i) : t < peek && stars.includes(i)
            p.box(x, y, s, s, seen ? teal : visible ? gold : choice === i ? pink : '#e8f3ff', '#415679')
            if (seen || visible) p.icon('star', x, y, s * 0.6)
            else if (!over && t < peek && hearts.includes(i)) p.icon('heart', x, y, s * 0.6)
            else if (choice === i) p.text('×', x, y, 31)
            else p.fill(x - 3, y - 3, 6, 6, '#b8d4ed')
          }),
        answer: (i, t) => {
          if (t < peek || found.includes(i)) return
          if (!targets.includes(i)) {
            choice = i
            return mark(
              false,
              tr('별을 {found}개 찾았어요', { found: fmt(found.length) }),
              Math.round((75 * found.length) / count),
            )
          }
          found.push(i)
          this.beep(found.length)
          if (found.length === count) return mark(true, tr('모두 찾았어요!'))
          this.onHit?.(i, 'step')
        },
        expire: () => mark(false, tr('시간 종료'), Math.round((75 * found.length) / count)),
      }
    }
    if (id === 'echo') {
      const reverse = d === 2 ? r >= 2 : d === 3 || (d === 4 && r % 2 === 0) || (d === 5 && r > 0)
      const mirror = d === 5 || (d === 4 && !reverse)
      const mode = Number(reverse) + 2 * Number(mirror)
      const seq = range(3 + Math.floor((r + Number(d >= 3)) / 2)).map(() => this.rand(4))
      const expected = seq.map((i) => (mirror ? i ^ 1 : i))
      if (reverse) expected.reverse()
      const preview = [
        '순서대로 기억해요',
        '기억해요 · 역순으로 재생',
        '기억해요 · 좌우 반전',
        '기억해요 · 역순 + 좌우 반전',
      ][mode]
      const recall = [
        '같은 순서로 눌러요  {progress} / {count}',
        '역순으로 눌러요  {progress} / {count}',
        '좌우를 바꿔 눌러요  {progress} / {count}',
        '역순 + 좌우 반전으로 눌러요  {progress} / {count}',
      ][mode]
      const step = 650 - d * 26,
        peek = seq.length * step + 330
      let progress = 0,
        last = -1,
        flash = -2000
      const index = (t: number) => Math.floor((t - 260) / step)
      return {
        duration: peek + 4300 + (mode ? 1000 : 0),
        grid: 2,
        prompt: (t) =>
          t < peek
            ? tr(preview)
            : tr(recall, {
                progress: fmt(progress),
                count: fmt(seq.length),
              }),
        tick: (t) => {
          const i = index(t)
          if (i >= 0 && i < seq.length && i > last) {
            last = i
            this.beep(seq[i] * 2)
          }
        },
        paint: (p, t, over) => {
          const active =
            t < peek
              ? (t - 260) % step < step * 0.7
                ? seq[index(t)]
                : -1
              : over && progress < seq.length
                ? expected[progress]
                : t - flash < 190
                  ? choice
                  : -1
          grid(p, 2, (x, y, i, s) => {
            const lit = active === i
            p.box(
              x,
              y,
              s,
              s,
              lit
                ? gold
                : over && choice === i && progress < seq.length
                  ? pink
                  : ['#c9f6eb', '#c1e1ff', '#ffd4e5', '#e1d4ff'][i],
              lit ? '#b15c21' : ink,
            )
            p.icon(['leaf', 'gem', 'heart', 'note'][i], x, y - 9, s * (lit ? 0.61 : 0.4))
            p.text(i + 1, x, y + s * 0.34, 18)
          })
        },
        answer: (i, t) => {
          if (t < peek) return
          flash = t
          choice = i
          if (i !== expected[progress])
            return mark(
              false,
              tr('다음은 {number}번이에요', { number: fmt(expected[progress] + 1) }),
              Math.round((progress / seq.length) * 70),
            )
          this.beep(2 * i)
          if (++progress === seq.length) return mark(true, tr('완벽한 메아리!'))
          this.onHit?.(i, 'step')
        },
      }
    }
    if (id === 'focus') {
      const n = d < 3 ? 4 : d === 3 ? 5 : 6
      const target = this.rand(n * n)
      const sprites = ['fruit', 'flower', 'shroom', 'leaf', 'bolt', 'heart', 'star', 'gem']
      const sprite = sprites[r]
      const alternate = sprites[(r + 1 + this.rand(sprites.length - 1)) % sprites.length]
      const pattern = d === 5 || (d === 4 && r % 2 === 1)
      const shape = pattern || (d >= 2 && r % 2 === 0)
      // Keep the palette independent of the silhouette, even for icons whose
      // original sprites share no colors. The target breaks exactly one rule.
      const palettes = [
        { g: teal, t: '#268b85', y: teal, d: '#268b85', p: teal, r: '#268b85', b: teal, a: '#268b85' },
        { g: pink, t: '#c45471', y: pink, d: '#c45471', p: pink, r: '#c45471', b: pink, a: '#c45471' },
      ]
      const base = this.rand(2)
      const noise = range(n * n).map(() => this.rand(2))
      return {
        duration: pattern ? 5600 : 4550,
        grid: n,
        prompt: () =>
          tr(
            pattern
              ? '번갈아 놓인 모양에서 오류를 찾아요'
              : shape
                ? '색 말고 다른 모양을 찾아요'
                : '색이 다른 하나를 찾아요',
          ),
        paint: (p, _t, over) =>
          grid(p, n, (x, y, i, s) => {
            p.box(x, y, s, s, over && target === i ? teal : choice === i ? pink : '#fff', '#687896', 2)
            const odd = i === target
            const parity = (Math.floor(i / n) + (i % n)) % 2
            const flip = pattern ? parity !== Number(odd) : shape && odd
            const color = !shape ? base ^ Number(odd) : d === 3 || d === 5 ? noise[i] : base
            p.icon(flip ? alternate : sprite, x, y, s * 0.72, palettes[color])
          }),
        answer: (i) => {
          choice = i
          return mark(i === target)
        },
      }
    }
    if (id === 'logic') {
      const increment = 1 + this.rand(3 + d)
      const offset = 1 + this.rand(4 * d)
      const other = increment + 1 + this.rand(3)
      const patterns = [
        [0, 1],
        [0, 1, 2],
        [2, 3, 0, 1],
        [2, 3, 4],
        [5, 4, 3],
      ][d - 1]
      const type = patterns[r % patterns.length]
      const blank = d === 1 || (d === 2 && r < 3) ? 5 : 2 + this.rand(2)
      const values = [type === 1 ? offset + increment * 5 : offset]
      for (let i = 1; i <= 5; i++) {
        if (type === 5) {
          // Two interleaved arithmetic sequences, each with two visible samples.
          values.push(i === 1 ? offset + other * 3 : values[i - 2] + (i % 2 ? other : increment))
        } else {
          const delta = [
            increment,
            -increment,
            i % 2 ? increment : other,
            increment + i - 1,
            i % 2 ? other : -increment,
          ][type]
          values.push(values[i - 1] + delta)
        }
      }
      const target = values[blank]
      const choices = this.shuffle([
        target,
        ...this.shuffle([-3, -2, -1, 1, 2, 3].map((v) => v + target).filter((x) => x >= 0)).slice(0, 2),
      ])
      const rule = tr(
        [
          '매번 +{increment}',
          '매번 −{increment}',
          '+{increment}와 +{other} 반복',
          '더하는 수가 1씩 증가',
          '+{other}와 −{increment} 반복',
          '홀수 칸 +{increment} · 짝수 칸 +{other}',
        ][type],
        { increment: fmt(increment), other: fmt(other) },
      )
      return {
        duration: 6400 + (type >= 2 ? 1400 : 0),
        prompt: () => tr(type === 5 ? '한 칸씩 건너뛰며 규칙을 찾아요' : '빈칸에 들어갈 수는?'),
        paint: (p, _t, over) => {
          const w = Math.min((p.w - 14) / 6, 83)
          values.forEach((val, i) => {
            const x = p.x + (i - 2.5) * w,
              y = p.y - p.room * 0.23
            p.box(x, y, w - 6, w + 8, i === blank ? gold : type === 5 && i % 2 ? '#d8ebff' : cream)
            p.text(i === blank && !over ? '?' : val, x, y, Math.min(28, w * 0.43))
          })
          options(p, 3, choices.indexOf(target), choice, over, (x, y, i) => p.text(choices[i], x, y, 29))
        },
        answer: (i) => {
          choice = i
          return mark(choices[i] === target, rule)
        },
        expire: () => mark(false, rule),
      }
    }
    if (id === 'switch') {
      const rules = [
        [0, 1],
        [0, 1, 3, 4],
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3, 4, 5],
        [0, 1, 2, 3, 4, 5, 6, 7],
      ][d - 1]
      if (!r || !this.switchRules.length) this.switchRules = this.shuffle(rules)
      const rule = this.switchRules.pop()!
      const prompts = [
        '같은 색을 골라요',
        '같은 모양을 골라요',
        '점 개수가 같은 카드를 골라요',
        '다른 색을 골라요',
        '다른 모양을 골라요',
        '점 개수가 다른 카드를 골라요',
        '색·모양·점 중 두 가지가 같아요',
        '색·모양·점 중 한 가지만 같아요',
      ]
      const colors = [pink, sky, gold, teal]
      const features = d < 3 ? [colors.length, 3] : [colors.length, 3, 3]
      const source = features.map((n) => this.rand(n))
      const different = features.map((n, i) => (source[i] + 1 + this.rand(n - 1)) % n)
      // One card matches a single feature. The other matches its complement.
      const single = rule >= 6 ? this.rand(3) : rule % 3
      const a = source.map((v, i) => (i === single ? v : different[i]))
      const b = source.map((v, i) => (i !== single ? v : different[i]))
      const choices = this.shuffle([a, b])
      const target = choices.indexOf(rule < 3 || rule === 7 ? a : b)
      const paint = (p: Paint, x: number, y: number, s: number, [c, k, dots = -1]: number[]) => {
        const ctx = p.ctx
        ctx.fillStyle = colors[c]
        ctx.strokeStyle = ink
        ctx.lineWidth = 4
        ctx.beginPath()
        if (k === 0) ctx.arc(x, y, s * 0.46, 0, Math.PI * 2)
        if (k === 1) ctx.rect(x - s * 0.43, y - s * 0.43, s * 0.86, s * 0.86)
        if (k === 2) {
          ctx.moveTo(x, y - s * 0.48)
          ctx.lineTo(x - s * 0.5, y + s * 0.42)
          ctx.lineTo(x + s * 0.5, y + s * 0.42)
          ctx.closePath()
        }
        ctx.fill()
        ctx.stroke()
        for (let j = 0; j <= dots; j++) {
          ctx.beginPath()
          ctx.arc(x + (j - dots / 2) * s * 0.16, y + s * 0.1, s * 0.052, 0, 2 * Math.PI)
          ctx.fillStyle = ink
          ctx.fill()
        }
      }
      return {
        duration: rule >= 6 ? 4400 : d < 3 ? 2700 : 3000,
        prompt: () => tr(prompts[rule]),
        paint: (p, _t, over) => {
          const y = p.y - p.room * 0.24
          p.box(p.x, y, p.room * 0.42, p.room * 0.41, rule >= 3 && rule < 6 ? '#ffe7d6' : '#d8ebff')
          paint(p, p.x, y, p.room * 0.29, source)
          options(p, 2, target, choice, over, (x, y, i, s) => paint(p, x, y, s * 0.5, choices[i]))
        },
        answer: (i) => {
          choice = i
          return mark(i === target)
        },
      }
    }
    if (id === 'space') {
      const shape = [
        [0, 1, 2, 5, 8],
        [0, 3, 6, 4, 5],
        [1, 0, 4, 7, 8],
        [0, 4, 3, 5, 8],
        [6, 3, 4, 1, 2],
      ][this.rand(5)]
      const base = transform(shape, this.rand(4))
      const operations = [[1], [1, 3], [1, 3, 4], [4, 2, 6], [5, 7, 6, 4, 7, 5]][d - 1]
      const op = operations[r % operations.length]
      const prompts = [
        '',
        '오른쪽으로 90° 돌리면?',
        '반 바퀴 돌리면?',
        '왼쪽으로 90° 돌리면?',
        '좌우를 뒤집으면?',
        '좌우 반전 후 오른쪽 90°',
        '상하를 뒤집으면?',
        '좌우 반전 후 왼쪽 90°',
      ]
      const arrows = ['', '↻', '↻', '↺', '↔', '↔  ↻', '↕', '↔  ↺']
      const distractors =
        op >= 4 ? [op === 4 ? 6 : 4, op % 4] : this.shuffle([0, 1, 2, 3].filter((i) => i !== op)).slice(0, 2)
      const choices = this.shuffle([op, ...distractors])
      return {
        duration: d === 5 ? 6900 : 5400,
        prompt: () => tr(prompts[op]),
        paint: (p, _t, over) => {
          const sz = Math.min(p.room * 0.34, 124)
          const x = p.x - 46,
            y = p.y - p.room * 0.24
          block(p, x, y, sz, base)
          const k = p.x + sz / 2 + 14
          const mirrorOnly = op === 4 || op === 6
          p.text(arrows[op], k, mirrorOnly ? y : y - 10, 39, '#258172', 100)
          if (!mirrorOnly) p.text(op === 2 ? '180°' : '90°', k, y + 25, 17)
          options(p, 3, choices.indexOf(op), choice, over, (x, y, i, s) =>
            block(p, x, y, s * 0.56, transform(base, choices[i])),
          )
        },
        answer: (i) => {
          choice = i
          return mark(choices[i] === op)
        },
      }
    }

    if (id === 'track') {
      const cols = d < 4 ? 3 : 4,
        rows = d < 2 ? 2 : 3,
        n = cols * rows
      const pair = d >= 4 || (d === 3 && r >= 2)
      const moves = 4 + Math.ceil(d / 2),
        step = (pair ? 900 : 790) - d * 42,
        peek = pair ? 1500 : 1050,
        end = peek + step * moves
      const targets = this.shuffle(range(n)).slice(0, pair ? 2 : 1)
      const found: number[] = []
      const frames = [range(n)]
      // Stars move in pairs along opposite arcs. Their paths never intersect.
      for (let j = 0; j < moves; j++) {
        const prev = frames[j],
          next = prev.slice()
        const stride = (d === 5 ? this.rand(2) : j % 2) ? cols : 1
        const used = new Set<number>()
        for (const a of [...targets, ...this.shuffle(range(n))]) {
          if (used.has(a)) continue
          const candidates = this.shuffle([prev[a] - stride, prev[a] + stride])
          const b = candidates
            .map((pos) => prev.indexOf(pos))
            .find(
              (k) =>
                k >= 0 &&
                !used.has(k) &&
                (stride !== 1 || Math.floor(prev[a] / cols) === Math.floor(prev[k] / cols)),
            )
          if (b === undefined) continue
          next[a] = prev[b]
          next[b] = prev[a]
          used.add(a)
          used.add(b)
        }
        frames.push(next)
      }
      return {
        duration: end + (pair ? 4500 : 2900),
        grid: cols,
        prompt: (t) =>
          pair
            ? tr(
                t < peek
                  ? '황금별 두 개를 기억해요'
                  : t < end
                    ? '두 별을 눈으로 따라가요'
                    : '황금별 두 개는 어디에?  {found} / 2',
                { found: fmt(found.length) },
              )
            : tr(t < peek ? '황금별을 기억해요' : t < end ? '눈으로 따라가요' : '황금별은 어디에 있을까요?'),
        paint: (p, t, over) => {
          const cell = Math.min((p.w - 18) / cols, p.room / (rows + 0.5))
          const f = Math.max(0, Math.min(moves, (t - peek) / step)),
            k = Math.floor(f)
          const phase = Math.PI * (f - k),
            alpha = (1 - Math.cos(phase)) / 2
          p.box(p.x, p.y, cols * cell + 4, (rows + 0.45) * cell, '#35456c')
          for (let i = 0; i < n; i++) {
            const a = frames[k][i],
              b = frames[Math.min(moves, k + 1)][i]
            const dx = (b % cols) - (a % cols),
              dy = Math.floor(b / cols) - Math.floor(a / cols)
            const x = p.x + ((a % cols) - (cols - 1) / 2 + alpha * dx - Math.sin(phase) * 0.35 * dy) * cell
            const y =
              p.y + (Math.floor(a / cols) - (rows - 1) / 2 + alpha * dy + Math.sin(phase) * 0.35 * dx) * cell
            // The first level demonstrates the swap before hiding the star.
            const reveal =
              targets.includes(i) &&
              (over || t < peek || (d === 1 && k === 0) || (t >= end && found.includes(a)))
            if (t >= end) {
              p.zone(x, y, cell * 0.9, cell * 0.9, a)
              p.box(x, y, cell * 0.82, cell * 0.82, reveal ? teal : choice === a ? pink : '#566a96', ink, 2)
            }
            p.icon('star', x, y, cell * 0.53, reveal ? {} : { y: '#edf7ff', d: '#90b7e2' })
          }
        },
        answer: (i, t) => {
          if (t < end || found.includes(i)) return
          choice = i
          if (!targets.some((target) => frames[moves][target] === i))
            return mark(false, tr('아쉬워요'), found.length * 40)
          found.push(i)
          if (found.length === targets.length) return mark(true)
          this.onHit?.(i, 'step')
        },
        expire: () => mark(false, tr('시간 종료'), found.length * 40),
      }
    }
    if (id === 'coord') {
      const hands = this.hands ?? defaultHands(d, !!this.rhythm[1])
      if (!this.song || r === 0) this.song = chart(d, this.rhythm, hands)
      return rhythmRound(d, r, hands, this.song, this.onHit, this.beep)
    }
    if (id === 'stop') {
      const go = this.stopTargets.includes(r)
      const paired = d >= 4
      const turns = d === 1 ? 0 : Math.floor(r / (d === 2 ? 8 : d === 5 ? 2 : 4))
      const target = paired ? [0, 3, 2, 1][turns % 4] : d === 3 ? turns : turns % 2
      // Bit 0 switches the main icon, bit 1 switches the badge. A near miss
      // changes only one detail; color never gives away the answer in advance.
      const card = go
        ? target
        : d === 3
          ? (target + 1 + this.rand(3)) % 4
          : target ^ (paired && this.rand(2) ? 2 : 1)
      const goal = paired
        ? ['새싹 + 별만 눌러요!', '가시 + 별만 눌러요!', '새싹 + 하트만 눌러요!', '가시 + 하트만 눌러요!'][
            target
          ]
        : ['새싹만 눌러요!', '가시만 눌러요!', '별만 눌러요!', '하트만 눌러요!'][target]
      return {
        duration: [1250, 1300, 1130, 1600, 1420][d - 1],
        prompt: () => tr(d === 1 ? (go ? '새싹을 눌러요!' : '가시예요. 멈춰요!') : goal),
        paint: (p, t, over) => {
          const s = Math.min(p.w - 40, p.room - 12)
          const verdict = d === 1 || over
          p.box(p.x, p.y, s, s, verdict ? (go ? '#b9f1dd' : '#ffd0d6') : cream)
          const draw = (value: number, y: number, size: number) => {
            const symbol = paired ? (value & 1 ? 'thorn' : 'leaf') : ['leaf', 'thorn', 'star', 'heart'][value]
            p.icon(symbol, p.x - (paired ? size * 0.53 : 0), y, size)
            if (paired) p.icon(value & 2 ? 'heart' : 'star', p.x + size * 0.53, y, size)
          }
          if (d > 1) {
            p.box(p.x, p.y - s * 0.34, s * 0.56, s * 0.22, '#b9f1dd')
            draw(target, p.y - s * 0.34, s * 0.16)
          }
          draw(card, p.y + (d === 1 ? -15 : s * 0.06), s * ((paired ? 0.34 : 0.45) + Math.min(t / 6000, 0.04)))
          p.text(tr(verdict ? (go ? '누르기' : '멈춤') : '위와 같으면 눌러요'), p.x, p.y + s * 0.38, 19)
          p.zone(p.x, p.h / 2, p.w, p.h, 0)
        },
        answer: () => mark(go, tr(go ? '성공!' : d === 1 ? '가시는 보내요' : '다르면 멈춰요')),
        expire: () => mark(!go, tr(go ? '놓쳤어요' : '잘 멈췄어요!')),
      }
    }
    const wait = 1100 + this.rand(1650)
    const fakes = d === 1 || (d === 2 && r % 2 === 0) ? [] : [wait - 390 - this.rand(260)]
    if (d >= 4 && wait > 1600 && (d === 5 || r % 2 === 1)) fakes.unshift(320 + this.rand(240))
    const decoy = (t: number) => fakes.findIndex((start) => t >= start && t < start + 195)
    return {
      cueAt: wait,
      duration: wait + 1700 - d * 150,
      prompt: (t) =>
        tr(t < wait ? (d === 1 ? '번개가 칠 때까지 기다려요' : '금빛 번개만 눌러요') : '지금 눌러요!'),
      paint: (p, t) => {
        const s = Math.min(p.w - 40, p.room - 14)
        const flash = decoy(t)
        const fake = flash >= 0
        // A gold star shares the real cue's color, a blue bolt shares its shape.
        const goldStar = fake && flash === 0 && fakes.length > 1 && (d === 5 || r % 3 === 0)
        p.box(p.x, p.y, s, s, fake ? '#d4c6ff' : t < wait ? '#d4e6f9' : gold)
        p.icon(
          fake ? (d === 2 || goldStar ? 'star' : 'bolt') : t < wait ? 'cloud' : 'bolt',
          p.x,
          p.y - 16,
          s * 0.5,
          fake && !goldStar ? { y: '#64baff', d: '#4072b5' } : {},
        )
        p.text(tr(fake ? '멈춤' : t < wait ? '준비...' : '지금!'), p.x, p.y + s * 0.31, 25)
        p.zone(p.x, p.h / 2, p.w, p.h, 0)
      },
      answer: (_i, t) => {
        if (t < wait) return mark(false, tr('너무 빨라요!'))
        const ms = Math.round(t - wait)
        return {
          ...mark(
            true,
            tr('{time} ms', { time: fmt(ms) }),
            Math.min(100, Math.max(20, Math.round(140 - (0.13 + 0.012 * d) * ms))),
          ),
          ms,
        }
      },
    }
  }
}
