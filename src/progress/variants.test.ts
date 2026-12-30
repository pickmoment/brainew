import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Challenges, counts, type Round } from '../games/challenges.ts'
import { gold, sky, teal, type Paint } from '../games/paint.ts'
import { codes, setLanguage } from '../i18n.ts'

// Read the same cells, labels and cards as a player without a canvas or a DOM.
function draw(round: Round, time: number, over = false) {
  const boxes: string[] = [],
    icons: { name: string; cell: number; color?: string }[] = [],
    labels: (string | number)[] = []
  const zones: number[] = []
  const shapes: { color: string; kind: string; dots: number }[] = []
  const blocks: { x: number; y: number }[][] = []
  let kind = ''
  const paint = {
    w: 348,
    h: 464,
    x: 174,
    y: 262,
    room: 296,
    box(_x: number, _y: number, _w: number, _h: number, color: string) {
      boxes.push(color)
    },
    zone(_x: number, _y: number, _w: number, _h: number, cell: number) {
      zones.push(cell)
    },
    fill(x: number, y: number, _w: number, _h: number, color: string) {
      if (color === gold) blocks.push([])
      if (color === gold || color === sky) blocks.at(-1)!.push({ x, y })
    },
    text(value: string | number) {
      labels.push(value)
    },
    icon(name: string, _x: number, _y: number, _s: number, palette?: Record<string, string>) {
      icons.push({ name, cell: zones.at(-1)!, color: palette?.y })
    },
    ctx: {
      fillStyle: '',
      beginPath() {},
      closePath() {},
      lineTo() {},
      stroke() {},
      arc(_x: number, _y: number, r: number) {
        kind = r < 10 ? 'dot' : 'circle'
      },
      rect() {
        kind = 'square'
      },
      moveTo() {
        kind = 'triangle'
      },
      fill() {
        if (kind === 'dot') shapes.at(-1)!.dots++
        else shapes.push({ color: this.fillStyle, kind, dots: 0 })
      },
    },
  }
  round.paint(paint as unknown as Paint, time, over)
  return { boxes, icons, labels, zones, shapes, blocks }
}

function rounds(game: string, d: number, seed = 15) {
  const bank = new Challenges(seed, () => {})
  return Array.from({ length: counts[game] }, (_, i) => bank.make(game, d, i))
}

test('memory previews exclude heart decoys and reflect star coordinates as announced', () => {
  for (let d = 1; d <= 5; d++)
    for (const round of rounds('memory', d)) {
      const { icons } = draw(round, 0)
      assert.equal(
        icons.some((i) => i.name === 'heart'),
        d >= 2,
      )
      const n = round.grid!,
        time = round.duration - 1
      const prompt = round.prompt(time)
      const cells = icons
        .filter((i) => i.name === 'star')
        .map(({ cell }) => {
          if (prompt.includes('180°')) return n * n - 1 - cell
          if (prompt.includes('좌우')) return cell + n - 1 - 2 * (cell % n)
          if (prompt.includes('상하')) return cell + (n - 1 - 2 * Math.floor(cell / n)) * n
          return cell
        })
      assert(!round.answer(cells[0], 0))
      assert.equal(cells.map((cell) => round.answer(cell, time)).at(-1)?.points, 100)
    }
})

test('echo reproduces the visible pads in reverse, mirrored, or both', () => {
  for (let d = 1; d <= 5; d++)
    for (const round of rounds('echo', d)) {
      const seq: number[] = []
      let last = -1,
        t = 0
      for (; t < round.duration && round.prompt(t).includes('기억'); t += 50) {
        const active = draw(round, t).boxes.indexOf(gold)
        if (active >= 0 && last !== active) seq.push(active)
        last = active
      }
      assert(seq.length >= 3)
      const instruction = round.prompt(t)
      if (instruction.includes('역순')) seq.reverse()
      const answers = seq.map((cell) => round.answer(instruction.includes('좌우') ? cell ^ 1 : cell, t))
      assert.equal(answers.at(-1)?.points, 100)
    }
})

test('tracking two stars accepts either order, ignores duplicates and gives partial credit', () => {
  for (const round of rounds('track', 4)) {
    const t = round.duration - 1
    assert.equal(draw(round, 0).icons.filter((i) => !i.color).length, 2)
    const [a, b] = draw(round, t, true).icons.filter((i) => !i.color)
    assert.notEqual(a.cell, b.cell)
    assert(!round.answer(a.cell, 0))
    assert(!round.answer(b.cell, t))
    assert(!round.answer(b.cell, t))
    assert.equal(round.expire!().points, 40)
    assert.equal(round.answer(a.cell, t)?.points, 100)
  }
})

test('focus has exactly one broken color, silhouette or checkerboard position', () => {
  for (let d = 1; d <= 5; d++)
    for (const round of rounds('focus', d)) {
      const { icons } = draw(round, 0)
      const rule = round.prompt(0)
      const n = round.grid!
      const keys = icons.map(({ name, cell, color }) =>
        rule.includes('색이')
          ? color
          : rule.includes('번갈아')
            ? name + ((Math.floor(cell / n) + (cell % n)) % 2)
            : name,
      )
      const odd = icons.filter((_, i) => keys.filter((x) => x === keys[i]).length === 1)
      assert.equal(odd.length, 1)
      assert.equal(round.answer(odd[0].cell, 0)?.points, 100)
    }
})

test('switch cards match exactly the requested feature or number of features', () => {
  for (let d = 1; d <= 5; d++)
    for (const round of rounds('switch', d)) {
      const [sample, ...cards] = draw(round, 0).shapes
      const rule = round.prompt(0)
      const matches = cards.map((card) => {
        const attrs = [sample.color === card.color, sample.kind === card.kind, sample.dots === card.dots]
        if (rule.startsWith('색·')) return attrs.filter(Boolean).length === (rule.includes('두 가지') ? 2 : 1)
        const index = rule.includes('색') ? 0 : rule.includes('모양') ? 1 : 2
        return attrs[index] === rule.includes('같은')
      })
      assert.equal(matches.filter(Boolean).length, 1)
      assert.equal(round.answer(matches.indexOf(true), 0)?.points, 100)
    }
})

test('logic fills interior blanks correctly and spatial options expose a single winning choice', () => {
  for (const game of ['logic', 'space'])
    for (let d = 1; d <= 5; d++)
      for (const r of rounds(game, d)) {
        const { boxes, labels } = draw(r, 0, true)
        const answer = boxes.slice(-3).indexOf(teal)
        assert(answer >= 0)
        if (game === 'logic') {
          const blank = draw(r, 0).labels.indexOf('?')
          if (d >= 3) assert([2, 3].includes(blank))
          const options = [labels[6], labels[8], labels[10]]
          assert.equal(new Set(options).size, 3)
          assert.equal(options[answer], labels[blank])
          if (r.prompt(0).includes('건너뛰며'))
            assert.equal(Number(labels[blank]) * 2, Number(labels[blank - 2]) + Number(labels[blank + 2]))
        }
        assert.deepEqual(
          [0, 1, 2].map((i) => r.answer(i, 0)?.correct),
          [0, 1, 2].map((i) => i === answer),
        )
      }
})

test('every reflected or rotated choice matches its direction and gold anchor on the canvas', () => {
  // Index each tile by its position among the three visible x/y coordinates.
  const coordinates = (cells: { x: number; y: number }[]) => {
    const axis = (k: 'x' | 'y') => [...new Set(cells.map((c) => c[k]))].sort((a, b) => a - b)
    const xs = axis('x'),
      ys = axis('y')
    return cells.map((c) => ys.indexOf(c.y) * 3 + xs.indexOf(c.x))
  }
  for (let d = 1; d <= 5; d++)
    for (const round of rounds('space', d)) {
      const [source, ...choices] = draw(round, 0).blocks.map(coordinates)
      const rule = round.prompt(0)
      const expected = source.map((cell) => {
        if (rule.includes('좌우')) cell = [2, 1, 0, 5, 4, 3, 8, 7, 6][cell]
        if (rule.includes('상하')) cell = [6, 7, 8, 3, 4, 5, 0, 1, 2][cell]
        if (rule.includes('오른쪽')) return [2, 5, 8, 1, 4, 7, 0, 3, 6][cell]
        if (rule.includes('왼쪽')) return [6, 3, 0, 7, 4, 1, 8, 5, 2][cell]
        return rule.includes('반 바퀴') ? 8 - cell : cell
      })
      const key = ([anchor, ...rest]: number[]) => anchor + ':' + rest.sort().join()
      assert.equal(new Set(choices.map(key)).size, 3)
      const index = choices.map(key).indexOf(key(expected))
      assert.equal(round.answer(index, 0)?.points, 100)
    }
})

test('blue lightning is a false cue and actual response times start at the gold lightning', () => {
  for (const round of rounds('reaction', 5)) {
    const cue = round.cueAt!
    let fake = 0
    while (fake < cue && draw(round, fake).icons[0].name !== 'bolt') fake += 20
    assert(fake < cue)
    assert(!round.answer(0, fake)?.correct)
    assert.equal(draw(round, cue).boxes[0], gold)
    assert.equal(round.answer(0, cue + 155)?.ms, 155)
  }
})

test('stop trials use the visible sample and do not signal the verdict by color', () => {
  for (let d = 2; d <= 5; d++) {
    const trials = rounds('stop', d)
    let goCount = 0
    for (const round of trials) {
      const { icons } = draw(round, 0)
      const n = icons.length / 2
      assert.equal(n, d >= 4 ? 2 : 1)
      const go = icons.slice(0, n).every((icon, i) => icons[n + i].name === icon.name)
      if (go) goCount++
      assert.equal(round.answer(0, 100)?.correct, go)
      assert.equal(round.expire!().correct, !go)
    }
    assert.equal(goCount, 10)
  }
})

test('variant prompts resolve in all languages and never leave unfilled fields', () => {
  try {
    for (const code of codes) {
      setLanguage(code)
      for (const id of Object.keys(counts).filter((id) => id !== 'coord'))
        for (let d = 1; d <= 5; d++)
          for (const round of rounds(id, d)) {
            for (const text of [round.prompt(0), round.prompt(round.duration)]) {
              assert(text)
              assert.doesNotMatch(text, /[{}]/)
              if (code !== 'ko') assert.doesNotMatch(text, /[가-힣]/)
            }
          }
    }
  } finally {
    setLanguage('ko')
  }
})
