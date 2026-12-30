import { fmt, fontFamily } from '../i18n.ts'

export const ink = '#283350',
  cream = '#fff9e9',
  teal = '#45d6b2',
  gold = '#ffd164',
  pink = '#ff96a5',
  sky = '#96dbff'
const palette: Record<string, string> = {
  '#': ink,
  y: gold,
  w: '#fffefa',
  b: sky,
  g: teal,
  p: pink,
  r: '#e36270',
  d: '#d59b5a',
  t: '#278b85',
  a: '#8f87c7',
}
const art: Record<string, string> = {
  star: '.....#...../....#y#..../....#y#..../.###ywy###./#yywyyyyyy#/.#yyyyyyy#./..#yyyyy#../..#yyydy#../..#yy#yd#../.#yd#.#yd#./.###...###.',
  bolt: '.....####./....#ywy#./...#ywy#../..#ywy#.../.#yyy####./#yyyyyyy#./####ydy#../..#ydy#.../..#yy#..../.#yy#...../.#y#....../.##........',
  heart:
    '.###...###./#ppp#.#ppp#/#pwpp#pppp#/#wpppppppp#/#ppppppppr#/.#ppppppr#./..#ppppr#../...#ppr#.../....#r#..../.....#.....',
  leaf: '.......####/......#wgg#/####.#wgtt#/#wgg##gtt#./#ggtg###.../.###g#...../.....#...../..#######../.#wyyyyyy#./.#yy#yy#y#./.#dyyyyyy#./..#######..',
  thorn:
    '.....#...../.#..#r#..#./#r##rpr##r#/#pprppprpp#/.#ppppppp#./.#p##p##p#./#rpw#p#wpr#/#ppppppppp#/.#rrr#rrr#./#r###.###r#/.#.......#.',
  flower:
    '....###..../...#wyw#.../.###yyy###./#wyypypyyw#/#yypwwwpyy#/.#yypypyy#./..##yyy##../..#g###.##./..#gg#.#gg#/...###ggg#./.....####..',
  shroom:
    '...#####.../..#ppppp#../.#ppwwppp#./.#ppwwppw#./#wpppppppw#/#wpppwwppp#/.#########./..#wwwww#../..#w#w#w#../..#wwwww#../...#####...',
  fruit:
    '.....##..../.....#g##../.###.#ggg#./#ppp###pp#./#pwppppppp#/#wpppppppp#/#ppppppppr#/#ppppppppr#/.#pppprrr#./..###.###..',
  note: '....######./....#pppp#./....######./....#....#./....#....#./..###..###./.#pp#.#pp#./.#rr#.#rr#./..##...##..',
  block:
    '#####....../#wbb#....../#bbb#....../#bbb#....../##########./#wgg##wyy#./#ggg##yyy#./#ggg##yyy#./##########.',
  eye: '....###..../..##www##../.#wwbbbww#./#wwb##wbww#/#wwb###bww#/.#wwbbbww#./..##www##../....###....',
  gem: '..#######../.#wbbbwwb#./#wbbbwwbbb#/###########/.#abbabba#./..#babbb#../...#bab#.../....#a#..../.....#.....',
  cloud: '....www..../...wwwww.../..wwwwwww../.wwwwwwwww./wwwwwwwwwww',
}

export type Zone = { x: number; y: number; w: number; h: number; value: number }

export class Paint {
  ctx: CanvasRenderingContext2D
  private sprites = new Map<string, HTMLCanvasElement>()
  private dots?: CanvasPattern
  sx = 1
  sy = 1
  w = 0
  h = 0
  zones: Zone[] = []
  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }
  get x() {
    return this.w / 2
  }
  get y() {
    return (this.h + 60) / 2
  }
  get room() {
    return this.h - 168
  }

  fill(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    const left = Math.round(x * this.sx),
      top = Math.round(y * this.sy)
    this.ctx.fillRect(
      left / this.sx,
      top / this.sy,
      (Math.round((x + w) * this.sx) - left) / this.sx,
      (Math.round((y + h) * this.sy) - top) / this.sy,
    )
  }
  box(x: number, y: number, w: number, h: number, color: string, border = ink, rise = 4) {
    const l = x - w / 2,
      t = y - h / 2
    const cut = (d: number, base: string, offset = 0) => {
      this.fill(l + d, t + 4 + d + offset, w - 2 * d, h - 8 - 2 * d, base)
      this.fill(l + 4 + d, t + d + offset, w - 8 - 2 * d, h - 2 * d, base)
      this.fill(l + 2 + d, t + 2 + d + offset, w - 4 - 2 * d, h - 4 - 2 * d, base)
    }
    if (rise) cut(0, border, rise)
    cut(0, border)
    cut(2, color)
    this.fill(l + 6, t + 3, w - 12, 3, '#ffffff80')
  }
  text(label: string | number, x: number, y: number, size = 16, color = ink, max = this.w - 18, bold = true) {
    const c = this.ctx
    const value = typeof label === 'number' ? fmt(label) : label
    const family = fontFamily()
    const weight = bold ? 700 : 400
    c.font = `${weight} ${size}px ${family}`
    const width = c.measureText(value).width
    if (width > max) c.font = `${weight} ${Math.max(11, Math.floor((size * max) / width))}px ${family}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(value, Math.round(x), Math.round(y), max)
  }
  icon(name: string, x: number, y: number, size: number, colors: Record<string, string> = {}, mirror = false) {
    // Only the small set of source palettes is cached. Scaling and movement
    // reuse the same native-size sprite at every viewport and difficulty.
    const key = name + JSON.stringify(colors) + mirror
    let sprite = this.sprites.get(key)
    if (!sprite) {
      const rows = (art[name] || art.star).split('/')
      sprite = document.createElement('canvas')
      sprite.width = rows[0].length
      sprite.height = rows.length
      const pen = sprite.getContext('2d')!
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j]
        for (let i = 0; i < row.length; i++) {
          const color = colors[row[i]] || palette[row[i]]
          if (!color) continue
          pen.fillStyle = color
          pen.fillRect(mirror ? row.length - i - 1 : i, j, 1, 1)
        }
      }
      this.sprites.set(key, sprite)
    }
    const n = Math.max(1, Math.round(size / Math.max(sprite.width, sprite.height)))
    const w = sprite.width * n,
      h = sprite.height * n
    this.ctx.drawImage(sprite, Math.round(x - w / 2), Math.round(y - h / 2), w, h)
  }
  zone(x: number, y: number, w: number, h: number, value: number) {
    this.zones.push({ x, y, w, h, value })
  }
  hit(x: number, y: number) {
    return this.zones.find((z) => Math.abs(x - z.x) <= z.w / 2 && Math.abs(y - z.y) <= z.h / 2)?.value
  }
  base(w: number, h: number) {
    this.sx = this.ctx.getTransform().a
    this.sy = this.ctx.getTransform().d
    this.w = w
    this.h = h
    this.zones = []
    this.ctx.imageSmoothingEnabled = false
    if (!this.dots) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 22
      const pen = tile.getContext('2d')!
      pen.fillStyle = '#fff9eb'
      pen.fillRect(0, 0, 22, 22)
      pen.fillStyle = '#efe6d5'
      pen.fillRect(10, 10, 2, 2)
      this.dots = this.ctx.createPattern(tile, 'repeat')!
    }
    this.ctx.fillStyle = this.dots
    this.ctx.fillRect(0, 0, w, h)
    this.icon('cloud', 42, h - 15, 96, { w: '#dcf2ef' })
    this.icon('cloud', w - 45, h - 20, 125, { w: '#d1eef1' })
  }
}
