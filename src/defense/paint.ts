import { seededRng } from '../progress/state.ts'
import { Battle, cellSize, type Point, type Placement, type Kind, weapons } from './battle.ts'
import { drawEnemy } from './enemies.ts'
import { createEffects, drawTowerStatus, drawSiegeAim, drawTunnel } from './effects.ts'

type Ctx = CanvasRenderingContext2D
const ink = '#372843'
function block(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), w, h)
}
function disk(c: Ctx, x: number, y: number, r: number, color: string, stretch = 1) {
  for (let i = -r; i <= r; i++) {
    const half = Math.round(Math.sqrt((r + 0.25) ** 2 - i * i) * stretch)
    block(c, x - half, y + i, half * 2 + 1, 1, color)
  }
}
function sprite(c: Ctx, x: number, y: number, rows: string[], palette: string[]) {
  rows.forEach((row, i) => {
    Array.from(row).forEach((char, j) => {
      if (char !== '.') block(c, x + j, y + i, 1, 1, palette[Number(char)])
    })
  })
}
function turret(c: Ctx, x: number, y: number, kind: Kind, dx = 0, dy = 0, disabled = false) {
  const colors = {
    leaf: ['#216754', '#39b469', '#9be14e'],
    ice: ['#354392', '#538aef', '#69eeff'],
    fire: ['#912c3f', '#ed4c31', '#ffa635'],
    arc: ['#452879', '#9752ee', '#ed8fff'],
  }[kind]
  const palette = disabled
    ? [ink, '#594c61', '#7d6f76', '#a59497', '#ffb35b', '#493751', '#695663', '#a05f58']
    : [ink, '#7a6972', '#c6a590', '#fff0bc', '#fffcf4', ...colors]
  sprite(
    c,
    x - 9,
    y - 2,
    [
      '..000000000000000..',
      '..012333333333210..',
      '...0221333331220...',
      '...0122233322210...',
      '...0232300033220...',
      '...0223056502310...',
      '...0132077601220...',
      '..002320665023200..',
      '..022122000222110..',
      '.03333333333333210.',
      '.02221122212221110.',
      '.00000000000000000.',
    ],
    palette,
  )
  sprite(
    c,
    x - 10 + dx,
    y - 13 + dy,
    {
      arc: [
        '........00000........',
        '.......0777760.......',
        '......074447660......',
        '..00..074477560..00..',
        '.030..077765550..030.',
        '.0730..0666550..0370.',
        '.05630..00000..03650.',
        '..05670007470007650..',
        '...056777747777650...',
        '...000565565565000...',
        '..03330076567003330..',
        '..05567777777766550..',
        '...000000000000000...',
      ],
      leaf: [
        '..........0000.......',
        '.......00077770......',
        '....0.06777750.......',
        '...0700676500........',
        '...06700550000.......',
        '....00777666650......',
        '....077747766550.....',
        '...07747777666550....',
        '..0774777676665550...',
        '.077776776665665550..',
        '07776677666566655550.',
        '05666566655665555550.',
        '.000000000000000000..',
      ],
      ice: [
        '.........00..........',
        '........0770.........',
        '.......074760........',
        '....0.07447660.0.....',
        '...07007447660070....',
        '...04704777750770....',
        '...06706777650650....',
        '....067067650650.....',
        '...00067066065000....',
        '..0747007007007760...',
        '..0776677777666650...',
        '..0555555555555550...',
        '...00000000000000....',
      ],
      fire: [
        '...........00........',
        '..........0760.......',
        '.........07650.......',
        '.....0..077650.0.....',
        '....0600777665060....',
        '....0677744766760....',
        '...067774447776650...',
        '...067744444776650...',
        '...056774447776550...',
        '..0005667777665000...',
        '..0770005555000770...',
        '..0666770000776550...',
        '...00000000000000....',
      ],
    }[kind],
    palette,
  )
}

export function icon(kind: Kind) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 26
  turret(canvas.getContext('2d')!, 13, 14, kind)
  return canvas.toDataURL()
}

const palettes = [
  ['#aadd5b', '#9ed354', '#c9eb6e', '#73b741', '#43883c', 'oak', 'pine'],
  ['#7bdfa2', '#6fd49b', '#adf187', '#49bd82', '#2c8875', 'pine', 'oak'],
  ['#f9b751', '#f3a750', '#ffda6a', '#d98a39', '#ac504a', 'pinktree', 'oak'],
  ['#97c1ab', '#8bb69e', '#bad69c', '#699782', '#426979', 'pine', 'pinktree'],
  ['#9985c9', '#8f7cc2', '#b693dc', '#7869ac', '#4e4c86', 'pinktree', 'pine'],
]

type Role = 'mechanic' | 'ranger'
const uniforms = {
  mechanic: [ink, '#c25825', '#ffb21d', '#fff790', '#fff3c9', '#5682a6', '#d4fbff'],
  ranger: [ink, '#126169', '#24d9ae', '#beffbc', '#fff3c9', '#7665bb', '#d4fbff'],
}
function workerSprite(c: Ctx, role: Role, swing = false) {
  const palette = uniforms[role]
  sprite(
    c,
    -6,
    -8,
    [
      '...000000...',
      '..02322310..',
      '.0233222210.',
      '.0222222210.',
      '022222222210',
      '011111111110',
      '.0444444440.',
      '.0400440040.',
      '.0400440040.',
      '..04444440..',
      '.0102222100.',
      '05015115150.',
      '06055555560.',
      '.0053663500.',
      '..00000000..',
    ],
    palette,
  )
  if (role === 'mechanic') {
    sprite(c, 3, swing ? 0 : -5, ['.0.0.', '06060', '06660', '.060.', '.050.', '.050.', '.000.'], palette)
  } else {
    sprite(
      c,
      3,
      swing ? 0 : -5,
      ['.00000.', '0666660', '0.050.0', '..050..', '..050..', '..050..', '..000..'],
      palette,
    )
  }
}
export function workerIcon(role: Role) {
  const image = document.createElement('canvas')
  image.width = 18
  image.height = 16
  const ctx = image.getContext('2d')!
  ctx.translate(7, 8)
  workerSprite(ctx, role)
  return image.toDataURL()
}

function drawWorker(c: Ctx, game: Battle, role: Role, clock: number) {
  const worker = game[role]
  if (worker.phase === 'ready') return
  const { x, y } = worker.position
  const color = uniforms[role][2]
  const rest = worker.phase === 'rest'
  const work = worker.phase === 'work'
  c.save()
  if (worker.phase === 'travel' && worker.job) {
    const { site } = worker.job
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(site.x, site.y)
    c.setLineDash([3, 4])
    c.lineDashOffset = -clock * 20
    c.strokeStyle = ink
    c.lineWidth = 3
    c.stroke()
    c.strokeStyle = color
    c.lineWidth = 1.5
    c.stroke()
    c.setLineDash([])
  }
  if (rest) {
    // The crew rests inside HQ. Keep the roof and the exit visible.
    c.translate(Math.round(x) + (role === 'mechanic' ? -6 : 6), Math.round(y) - 11)
    block(c, -5, -3, 10, 7, ink)
    block(c, -3, -2, 6, 1, color)
    block(c, -1, -1, 2, 1, color)
    block(c, -2, 0, 2, 1, color)
    block(c, -3, 1, 6, 1, color)
    block(c, -4, 3, Math.round(worker.progress * 8), 1, color)
  } else {
    const swing = work && Math.sin(clock * 20) > 0
    disk(c, x, y + 3, 3, '#37284370', 2)
    c.translate(Math.round(x), Math.round(y - 4 + Math.sin(clock * 9)))
    if (!work) {
      block(c, -3, 7, 6, 2, '#ff8f32')
      block(c, -1, 7, 2, 3 + Math.round(Math.sin(clock * 20)), '#fffeab')
    }
    if (role === 'mechanic' && game.mechanic.job && game.mechanic.job.target.x < x) c.scale(-1, 1)
    workerSprite(c, role, swing)
    if (work) {
      if (swing) {
        block(c, 8, 0, 5, 1, '#fffac3')
        block(c, 10, -2, 1, 5, '#fff')
      }
      if (c.getTransform().a < 0) c.scale(-1, 1)
      block(c, -8, -14, 16, 5, ink)
      block(c, -7, -13, Math.round(14 * worker.progress), 3, color)
    }
  }
  c.restore()
}

export function scene(canvas: HTMLCanvasElement, game: Battle, team: string[], still: boolean) {
  const c = canvas.getContext('2d')!
  const land = document.createElement('canvas')
  const art = new Map<string, HTMLImageElement>()
  const effects = createEffects(c, still)
  const [base, dark, light, grass, shade, tree, pine] = palettes[game.region]
  const home = game.road.at(-1)!,
    start = game.road[0]
  const { custom, width, height } = game
  const dir = Math.sign(home.x - start.x),
    dy = Math.sign(home.y - start.y)
  let offsetX = 0,
    offsetY = 0,
    dirty = true
  for (const id of new Set([tree, pine, 'oak', 'cottage', 'flower', 'mushroom', 'flag', ...team])) {
    const img = new Image()
    img.onload = () => {
      dirty = true
    }
    img.src = './art/' + id + '.png'
    art.set(id, img)
  }
  function stamp(ctx: Ctx, id: string, x: number, y: number, w: number) {
    const img = art.get(id)!
    if (!img.naturalWidth) return
    const h = Math.round((img.naturalHeight / img.naturalWidth) * w)
    ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h), w, h)
  }
  function garden(ctx: Ctx) {
    if (!custom) return
    // Extend each layer only into orthogonally adjoining water cells.
    // This keeps islands, narrow channels and diagonal banks distinct.
    const layers = [shade, '#ab6848', '#e7b16d', '#fff3ad', '#b5f8e0', '#63dfdf', '#3dc6e4', '#2796d2']
    const water = new Set(custom.ponds.map(({ x, y }) => x + y * width))
    for (const [i, color] of layers.entries()) {
      const r = 13 - i
      for (const { x, y } of custom.ponds) {
        disk(ctx, x, y, r, color)
        if (water.has(x + cellSize + y * width)) block(ctx, x, y - r, cellSize, 2 * r + 1, color)
        if (water.has(x + (y + cellSize) * width)) block(ctx, x - r, y, 2 * r + 1, cellSize, color)
      }
    }
    for (const { x, y } of custom.ponds) {
      block(ctx, x - 5, y - 4, 5, 1, '#9ffafa')
      block(ctx, x - 3, y - 5, 2, 1, '#fff6d0')
      block(ctx, x + 1, y + 6, 4, 1, '#86edff')
      disk(ctx, x - 4, y + 4, 2, '#0b7f96', 1.6)
      disk(ctx, x - 4, y + 3, 2, '#78c857', 1.6)
      block(ctx, x - 6, y + 2, 4, 1, '#c6f864')
      block(ctx, x - 4, y + 1, 2, 2, '#ff89a0')
      block(ctx, x - 3, y + 1, 1, 1, '#fff7bf')
    }
    for (const { x, y } of custom.trees) {
      disk(ctx, x, y + 8, 4, '#549a424f', 2.9)
      disk(ctx, x, y + 10, 2, '#26504873', 3.1)
      stamp(ctx, 'oak', x, y + 13, 22)
    }
  }
  function terrain() {
    dirty = false
    land.width = canvas.width
    land.height = canvas.height
    const ctx = land.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    const rand = seededRng(277 + game.region)
    const pick = (max: number) => Math.floor(rand() * max)
    const dx = offsetX + 12,
      dh = offsetY + 12
    const extent = (width + 2 * dx) * (height + 2 * dh)
    ctx.translate(offsetX, offsetY)
    if (dir < 0) {
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
    }
    if (dy < 0) {
      ctx.translate(0, height)
      ctx.scale(1, -1)
    }
    block(ctx, -dx, -dh, width + 2 * dx, height + 2 * dh, base)
    for (let i = 0; i < extent / 35; i++) {
      const x = pick(width + 2 * dx) - dx,
        y = pick(height + 2 * dh) - dh
      if (i % 5 === 0) disk(ctx, x, y, 2 + pick(7), dark, 1.6)
      block(ctx, x, y, pick(5) + 2, 1, light)
    }
    for (let i = 0; i < extent / 125; i++) {
      const x = pick(width + 2 * dx) - dx,
        y = pick(height + 2 * dh) - dh
      block(ctx, x, y, 4, 1, grass)
      block(ctx, x + 1, y - 1, 1, 2, grass)
      block(ctx, x + 3, y - 2, 1, 2, grass)
      if (!custom && i % 3 === 0) block(ctx, x + 1, y - 2, 2, 2, ['#fffcc8', '#fa7255', '#ffd035'][pick(3)])
    }
    // Shallow pools at the edges of the meadow.
    if (!custom)
      for (const [x, y] of [
        [3, 156],
        [260, 11],
      ]) {
        const layers = [grass, shade, '#b2775a', '#f4d492', '#b7f8da', '#6de6de', '#36c3e0', '#209bce']
        layers.forEach((color, i) => {
          const r = 36 - [0, 2, 3, 5, 7, 9, 13, 21][i]
          disk(ctx, x, y, r, color, 1.08)
          disk(ctx, x + 10, y + 15, r - 6, color, 1.2)
          disk(ctx, x - 7, y - 18, r - 9, color, 0.85)
        })
        for (let i = 0; i < 26; i++) block(ctx, x + pick(36) - 18, y + pick(38) - 19, pick(7) + 1, 1, '#91f0f4')
        for (const [a, b] of [
          [12, 15],
          [-12, -9],
          [-4, -4],
          [0, 22],
        ]) {
          disk(ctx, x + a, y + b + 1, 2, '#007c93', 1.7)
          disk(ctx, x + a, y + b, 2, '#7dcb53', 1.7)
          block(ctx, x + a - 1, y + b - 1, 3, 1, '#dbf882')
        }
      }
    ctx.setTransform(1, 0, 0, 1, offsetX, offsetY)
    garden(ctx)
    // Rounded corners are built from pixel discs, keeping the trail sharp at any zoom.
    const path: Point[] = []
    game.road.slice(1).forEach((p, i) => {
      const prev = game.road[i],
        len = Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
      for (let j = 0; j < len; j++)
        path.push({ x: prev.x + Math.sign(p.x - prev.x) * j, y: prev.y + Math.sign(p.y - prev.y) * j })
    })
    ;[grass, shade, '#c8884c', '#efb761', '#fff5b2', '#fcd887'].forEach((color, i) => {
      const r = 13 - i
      if (!custom) {
        for (const { x, y } of path) disk(ctx, x, y, r, color)
        return
      }
      // Draw the straight sections once and round each joint. The largest
      // custom trail can cover nearly six thousand world pixels.
      game.road.forEach(({ x, y }, j) => {
        const next = game.road[j + 1]
        disk(ctx, x, y, r, color)
        if (!next) return
        if (x === next.x) block(ctx, x - r, Math.min(y, next.y), 2 * r + 1, Math.abs(next.y - y), color)
        else block(ctx, Math.min(x, next.x), y - r, Math.abs(next.x - x), 2 * r + 1, color)
      })
    })
    for (const { x, y } of path) {
      const a = x + pick(15) - 7,
        b = y + pick(15) - 7
      block(ctx, a, b, 1 + pick(4), 1, pick(2) ? '#efb768' : '#fff2b2')
      if (pick(10) === 0) {
        block(ctx, a, b, 3, 2, '#de995e')
        block(ctx, a, b - 1, 3, 2, '#fff5c4')
      }
    }
    const trees: { x: number; y: number; w: number; id: string }[] = []
    function cluster(x: number, y: number, n: number) {
      for (let i = 0; i < n; i++)
        trees.push({ x: x + pick(32) - 16, y: y - pick(15), w: 16 + pick(21), id: pick(3) ? tree : pine })
    }
    for (let x = -dx; x < width + dx; x += 15) {
      for (let y = -dh; y < 12; y += 16) cluster(x, y, 2)
      for (let y = height + 17; y < height + dh + 36; y += 16) cluster(x, y, 3)
    }
    for (let y = 22; y < height + 16; y += 19) {
      for (let x = -dx; x < -14; x += 16) cluster(x, y, 2)
      for (let x = width + dx; x > width + 14; x -= 16) cluster(x, y, 2)
    }
    if (!custom) {
      cluster(34, 28, 4)
      cluster(107, 28, 4)
      cluster(143, 21, 4)
      cluster(149, 186, 4)
      cluster(219, 187, 4)
    }
    trees.sort((a, b) => a.y - b.y)
    for (const { x, y, w, id } of trees) {
      if (custom) {
        if (x + w / 2 >= 0 && x - w / 2 <= width && y + 2 >= 0 && y - 2 * w <= height) continue
      } else {
        if (path.some((p) => Math.abs(x - p.x) < 21 && y > p.y - 10 && y < p.y + 38)) continue
      }
      disk(ctx, x, y - 2, 3, '#31494946', w / 9)
      stamp(ctx, id, x, y, w)
    }
    if (!custom)
      for (const [a, b] of [
        [41, 113],
        [75, 31],
        [112, 146],
        [183, 153],
        [215, 75],
        [113, 23],
        [15, 26],
        [154, 156],
        [89, 153],
      ]) {
        stamp(ctx, pick(2) ? 'flower' : 'mushroom', dir < 0 ? width - a : a, dy < 0 ? height - b + 7 : b, 10)
      }
    const x = start.x,
      y = start.y
    disk(ctx, x, y, 13, ink, 0.85)
    disk(ctx, x, y, 11, '#855277', 0.85)
    disk(ctx, x, y, 9, '#ca7bad', 0.85)
    disk(ctx, x, y, 7, '#543771', 0.8)
    const gateX = Math.sign(game.road[1].x - x),
      gateY = Math.sign(game.road[1].y - y)
    for (let i = -3; i <= 3; i++) {
      const d = 1 - Math.abs(i)
      block(
        ctx,
        x + gateX * d + gateY * i - Math.abs(gateX),
        y + gateY * d + gateX * i - Math.abs(gateY),
        1 + 2 * Math.abs(gateX),
        1 + 2 * Math.abs(gateY),
        '#ffeb96',
      )
    }
    if (custom) {
      disk(ctx, home.x, home.y + 9, 3, '#60453075', 3.8)
      stamp(
        ctx,
        'cottage',
        home.x,
        home.y + (custom.petSpaces.length ? 12 : 6),
        custom.petSpaces.length ? 27 : 21,
      )
    } else {
      const endX = home.x - 4 * dir
      stamp(ctx, 'cottage', endX, home.y + 6, 36)
      stamp(ctx, 'flag', endX - 17 * dir, home.y - 15, 17)
    }
  }
  function resize() {
    const scale = Math.min(canvas.clientWidth / width, canvas.clientHeight / height)
    if (!scale) return
    canvas.width = Math.round(canvas.clientWidth / scale)
    canvas.height = Math.round(canvas.clientHeight / scale)
    offsetX = Math.floor((canvas.width - width) / 2)
    offsetY = Math.floor((canvas.height - height) / 2)
    canvas.dataset.ready = 'true'
    dirty = true
  }
  function draw(time: number, selected: number, kind: Kind, preview?: Placement) {
    if (dirty) terrain()
    const clock = still ? 0 : time
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(land, 0, 0)
    c.translate(offsetX, offsetY)
    c.imageSmoothingEnabled = false
    if (game.tunnel) drawTunnel(c, game, clock, still)
    if (game.phase === 'prep') {
      for (let i = 1; i < game.road.length; i++) {
        if (custom && (i === 1 || i === game.road.length - 1)) continue
        const a = game.road[i - 1],
          b = game.road[i]
        const dx = Math.sign(b.x - a.x),
          dy = Math.sign(b.y - a.y)
        const move = still ? 0 : Math.round(Math.sin(clock * 3 - i) * 2)
        for (let j = -3; j <= 3; j++) {
          const d = move - Math.abs(j)
          const x = (a.x + b.x) / 2 + dx * d + dy * j,
            y = (a.y + b.y) / 2 + dy * d + dx * j
          block(c, x, y + 1, 2, 2, '#cf894f')
          block(c, x, y, 2, 2, '#fff9c8')
        }
      }
    }
    if (custom) {
      if (!still)
        for (const { x, y } of custom.ponds) {
          block(c, x + 2 + Math.sin(x + clock * 2) * 2, y - 1, 3, 1, '#93f9ff')
          block(c, x + 2 + Math.sin(y + clock * 2) * 2, y - 2, 1, 1, '#ffffff')
        }
      // Reserve nearby grass for companions. Even a completely filled map
      // has space for small companion portraits in front of the cottage.
      const spaces: Point[] = []
      for (const p of custom.petSpaces) {
        if (!game.towers.some((t) => t && t.x === p.x && t.y === p.y)) spaces.push(p)
        if (spaces.length >= team.length) break
      }
      const spot = spaces[0]
      team.forEach((id, i) => {
        if (!spot) stamp(c, id, home.x + (i - (team.length - 1) / 2) * 9, home.y + 14, 9)
        else if (spaces.length >= team.length) {
          const p = spaces[i]
          stamp(c, id, p.x, p.y + 10 - Math.abs(Math.sin(clock * 3 + i)) * 2, 20)
        } else {
          stamp(c, id, spot.x + [0, -7, 7][i], spot.y + (i ? 12 : 0), 13)
        }
      })
    } else {
      if (!still)
        for (let i = 0; i < 8; i++) {
          const x = dir * (i < 4 ? 1 : -1),
            y = dy * (i < 4 ? 1 : -1)
          const px = (x > 0 ? 12 : width - 12) + Math.sin(i * 3 + clock) * 4
          const py = y > 0 ? height - 8 - (i % 4) * 6 : 8 + (i % 4) * 6
          block(c, px, py, 3 + Math.round(Math.cos(clock * 2 + i) * 2), 1, '#d3fffb')
        }
      team.forEach((id, i) =>
        stamp(
          c,
          id,
          home.x - dir * (2 + 15 * i),
          home.y + (dy > 0 ? 23 : -29) - Math.abs(Math.sin(clock * 3 + i)) * 2,
          17,
        ),
      )
    }
    const pad = game.towers[selected] ?? preview?.point
    if (pad) {
      const tower = game.towers[selected],
        range = game.range(tower?.kind ?? kind, tower?.level)
      c.beginPath()
      c.arc(pad.x, pad.y, range, 0, 2 * Math.PI)
      const invalid = preview?.error
      const short = preview && game.funds < weapons[kind].cost
      c.fillStyle = invalid ? '#ff42432a' : short ? '#ffcd4645' : preview ? '#92ffe848' : '#fdfbea46'
      c.strokeStyle = invalid ? '#b52232' : short ? '#935419' : preview ? '#076048' : '#446185'
      c.fill()
      c.setLineDash([3, 2])
      c.stroke()
      c.setLineDash([])
      c.beginPath()
      c.arc(pad.x, pad.y, 14, 0, 2 * Math.PI)
      c.lineWidth = 2
      c.strokeStyle = invalid ? '#ff484b' : short ? '#ffbc35' : preview ? '#99ffcc' : '#fff093'
      c.stroke()
      c.lineWidth = 1
      if (preview) {
        c.save()
        c.globalAlpha = 0.72
        turret(c, pad.x, pad.y, kind, 0, 0, false)
        c.restore()
        if (invalid) {
          for (let i = -7; i <= 7; i++)
            for (const sign of [-1, 1]) block(c, pad.x + i - 1, pad.y + sign * i - 1, 3, 3, '#fc302b')
        }
      }
    }
    drawSiegeAim(c, game, clock, still)
    game.towers.forEach((tower) => {
      if (!tower) return
      const { x, y, level } = tower
      disk(c, x, y - 1, 12, shade, 1.1)
      const recoil = effects.recoil(tower, time)
      turret(c, x, y, tower.kind, recoil.x, recoil.y, tower.disabled > 0)
      for (let i = 0; i < level; i++) {
        const a = x + 5 * i - (level - 1) * 2.5
        disk(c, a, y + 10, 2, ink)
        disk(c, a, y + 10, 1, '#ffe131')
      }
      drawTowerStatus(c, tower, game.ward, clock, still)
    })
    for (const e of game.enemies) drawEnemy(c, e, clock, still, !!custom, offsetY, game.region)
    effects.draw(time)
    drawWorker(c, game, 'mechanic', clock)
    drawWorker(c, game, 'ranger', clock)
  }
  return {
    draw,
    resize,
    emit: effects.emit,
    pointer: (ev: MouseEvent): Point => {
      const r = canvas.getBoundingClientRect()
      return {
        x: ((ev.clientX - r.left) * canvas.width) / r.width - offsetX,
        y: ((ev.clientY - r.top) * canvas.height) / r.height - offsetY,
      }
    },
    position: (p: Point) =>
      'left:' +
      (100 * (p.x + offsetX)) / canvas.width +
      '%;top:' +
      (100 * (p.y + offsetY)) / canvas.height +
      '%;width:' +
      (25 * 100) / canvas.width +
      '%;min-width:0;--headroom:' +
      ((p.y + offsetY) * 100) / 25 +
      '%',
  }
}
