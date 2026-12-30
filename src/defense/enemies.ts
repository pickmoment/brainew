import type { Enemy, Foe } from './battle.ts'

type Ctx = CanvasRenderingContext2D
type Palette = readonly [
  shadow: string,
  middle: string,
  light: string,
  highlight: string,
  accent: string,
  accentShadow: string,
]
const ink = '#292237'
const pigments = '#smlhabwx'

function art(palette: Palette, drawing: string) {
  const rows = drawing.trim().split(/\s+/)
  return { palette, rows, width: Math.max(...rows.map((row) => row.length)), height: rows.length }
}

const violet: Palette = ['#553184', '#9250ca', '#bd71e8', '#eab3ff', '#ffc05c', '#f06a9d']
const plum: Palette = ['#573172', '#9953b9', '#da79d9', '#ffc4f0', '#ffef9e', '#b64c83']
const slate: Palette = ['#3b485f', '#65788e', '#93abb9', '#cbdbd6', '#ffbd47', '#b66642']
const copper: Palette = ['#64383d', '#b45739', '#eb8a3a', '#ffbc57', '#fff098', '#925b4c']
const brass: Palette = ['#465470', '#7c657a', '#b28c7c', '#ecc29a', '#ffd85d', '#a06a42']
const spring: Palette = ['#255f56', '#43a978', '#79d999', '#c5f69e', '#f9ffd0', '#e891ae']
const pearl: Palette = ['#245b69', '#3b9294', '#69cdc0', '#b0f1d8', '#ffe289', '#ed8c83']

const imp = art(
  violet,
  `
#...........#..
##.........##..
#l##.....##l#..
#mlm#####mll#..
.#lhllllhlm#...
.##llmllmm##...
.#m##lm##mm#...
.#mxa##xa#m#...
#smxa##xa#ms#..
#bmmmllmmmmb#..
.#smmxwwmms#...
..##smmms##..#.
...#######..#s#
..#s#...#s##m#.
...#.....####..
`,
)

const wing = art(
  plum,
  `
..#.....#..
.###...###.
.#hl###mh#.
.#lhlhlml#.
.#llmmmlm#.
#mxwmmwxms#
#mxamlaxms#
#blllmllmb#
.#sllxlms#.
..#ssmss#..
...##s##...
....###....
`,
)

const batWing = [
  art(
    plum,
    `
.....#..
....###.
..##ll#.
.##hml#.
##hlls#.
#lll#s#.
#l##.#..
##......
`,
  ),
  art(
    plum,
    `
........
........
.....##.
...##h##
###hllm#
#mllms##
.##ss#..
...##...
`,
  ),
  art(
    plum,
    `
........
........
........
###.....
#ml##...
#mmlh##.
.#smmh##
..######
`,
  ),
]

const rock = art(
  slate,
  `
.....####......
..###hhll##....
.#lhlhllmmm#...
.#hllllmssmm#..
.#llm#mmmmms#..
##m#h###h#ms##.
#slxahmhaxlsss#
#mmlxlllxmsmms#
#mlm#mmlsmmlss#
#slmllmssmhsms#
.##lmmmmsmmm##.
.#sls#####sms#.
.#ss#....#sss#.
..##......###..
`,
)

const miner = art(
  copper,
  `
.....####.....
...##hhhl##...
..#hhhlwlmh#..
.#hlll#wa#lh#.
.#lmlh#wa#lm#.
##hhhlm##lll##
#blllllllllsb#
.#mmxsmsxmms#.
.#mlwsmswlms#.
..#bbbhsbbb#..
..#smlmlmss#..
.#mmshhlsmms#.
.#sss###ssss#.
..###...####..
`,
)

const drill = [
  art(
    slate,
    `
.###....
#hhm##..
#lmlhl#.
.#lmsmh#
..#mmms#
...####.
`,
  ),
  art(
    slate,
    `
.###....
#hlm##..
#lmhmm#.
.#mslsh#
..#hmmm#
...####.
`,
  ),
]

const siege = art(
  brass,
  `
.....###......
..###hhl###...
.#hlhlhlmml##.
.#lmmmmmmmbl#.
.#lma###ammm#.
.#lmaxxxammss#
##hl#######s##
#slllmlmllmss#
#shlmlmllmsms#
#s#s#s#s#s#ss#
#shxlhxlhxlsm#
.#ssmssmssm##.
..#########...
`,
)

const cannon = art(
  brass,
  `
..###...###.
.##h####hhl#
##hlllmlsaa#
#ssmmmmmsxx#
.#ssssss###.
..#######...
`,
)

const healer = art(
  spring,
  `
........#..
....#..###.
...###.hl#.
..#lh##h#..
.#lhhlm#...
.#lhhlml#..
#lhlwlhml#.
#lwswlwsw#.
.#aawaaab#.
..#llhmb#..
.##lmhms#..
#llmlmls#..
.###ms##...
....##.....
`,
)

const fairyWing = [
  art(
    spring,
    `
...##.
.##wh#
#whhm#
#hhms#
#hm#..
##....
`,
  ),
  art(
    spring,
    `
......
..###.
##wwh#
#whhs#
.##s#.
...#..
`,
  ),
  art(
    spring,
    `
......
......
###...
#wh##.
.#whh#
..###.
`,
  ),
]

const shell = art(
  pearl,
  `
.....#####......
...##whhhl##....
..#whlhhhlhl#...
.#hlh#lhlmmlm#..
.#llsllslmmsm#..
#hllslllsmsmm#..
#llslllsmmmsml##
#lmslmmmsmshlls#
#lmsmmmsmm#xaax#
#slmmmsmm#lxaax#
.#s##sss#llmms#.
.#smlssmmmmms#..
..##s###ss###...
....#...##......
`,
)

const grove = art(
  ['#384a53', '#4e9b70', '#78c475', '#c1e980', '#ffc576', '#ba538d'],
  `
.#...........#...........
.##..#.......##...#......
.#l#.#.......#l#..##.....
..#m##....#..#m#.#l#.....
#..#m#...###..#m##l#.....
##..#m###hah###mmml#..#..
#l###ml##aaa##lmmm#..##..
.#mlmlh#lwaal#lhml###l#..
..#lmmml#####lmmmmmlm#...
..#lhlmmlhlmmlhlmmms#....
..#hllb#mlhlm#bllmms#....
.##lmbba#mlm#aabmms##....
#lmhlmaaa#l#aaaammshs#...
#mllmllmlmlmlmlmmmsms#...
#smslmlmmmmmmmmsmsmsm#...
.#mssm#lxlxxl#msmmsm#....
..##lm#mlwllw#msmm##.....
.#ms#smm#####mss##lm#....
#sml##lmmmmmmms##lmls#...
#hms##shlmlmms##lmmss#...
.###.#mslmmss#..#####....
.....#ms####s#...........
....#ms#....#ms#.........
....###......###.........
`,
)

const brook = art(
  ['#294b70', '#3d95b4', '#60cee2', '#b9f5ff', '#ffed9d', '#718ddd'],
  `
..........#..............
.........###.............
........#whh#............
....##.#hhlh#....##......
...#hh###hlhh####hh#.....
..#lwhlmlhhlhlhhlhll#....
..#llsmlhhlhhlhlmlsl#....
...#ms#lhlhlhlhlmlm#.....
....##hhlhlllhlmss#......
....#lhhl#lhll#lmlm#.....
..###lhlxa#l#xa#lmm###...
.#hhlhhlxa#l#xa#lmlhlh#..
#wllmlhllhlhllhlmlmhlml#.
#lmm##lhllxlhlmms##mmlm#.
.#m#..#llllllmms#..#mm#..
..#...#lhhlmmsb#....##...
.....#lhwllmms#....#.....
.....#lhlmmlms#...#l#....
......#lhlmmms#...##.....
.......##lmlms#..........
.........#hhlms##.##.....
......##..#hlmlmmmlh#....
.....#wl#..####mmls#.....
......##.......####......
`,
)

const ridge = art(
  ['#722c4c', '#b9433a', '#f07538', '#ffb74b', '#ffe88f', '#9e442f'],
  `
.....#....#......#.......
.....##..###....##.......
....#h###hah#..#h##......
..###lhhhaahl###lhh#..#..
.#lh#lllhlhhlhhllhl###h#.
.#hhllhllmlllhlllllmmhl#.
#hlllhl#hlllh#lhlllmsl#..
#hllm###hhlhh###lmlml#...
.#m##b#lhhhhhhl#b##ms#...
.#lblaalhlhhlhlaalblm##..
#hmlhaxaahhhaaxahlmllm#..
#mlllhhhlahhlahhhlmllm#..
#sllmlhhaaxxaaahlmllmm#..
.#slmllhwwhhwwhllmlms#...
..#sllmlawwaawalmlms#....
..#sllmlaxxxalmlmls#.....
...#mllmlhhhhlmlmms#.....
...#smmmllmllmmmss#......
..#mssmlmmmllmsss###.....
.#ls##mllmmmms###hhl#....
.#hml##mmsms##lmllmms#...
#hlmms##sss##smlmmmss#...
#hmmss#.....#hmmms##.....
.#####.......#####.......
`,
)

const ruins = art(
  ['#2f2d50', '#4e4c77', '#7475a9', '#a6b5cf', '#f3cf7d', '#9869b3'],
  `
............###..........
...........#bhb#.........
.........##blmb#.........
......###lbbmb#..........
......#hl###b#...........
.....#hhlhll###..........
.....#hlllllmms#.........
....#lmllllmmlms#........
...##lhlmllmmlms##.......
..#lml##########sm#......
.#hm#xaaaxxaaaax#m##.....
.#lm#xssssssssxx#mlm#....
#lhm#hmllmlmmlms#mlms#...
#mhm#hlmmlmlmsms#bmls#...
#smm#lmmlmmlmmms#bmls#...
.#ss##lmlmmlmms##ms##....
..#lm###########mms#...#.
.##mmmhlllmlmmssmm#...#l#
#hhl#lmlmlmlmms#ls#..#h#.
#hll#mmllmlmmss#ms#.#l#..
#hml#mssmmsmsss#ms##h#...
.#ms##sssss###s#ms#l#....
..##.#slss#..#ssss##.....
.....#smss#..#lmss#......
......####....####.......
`,
)

const spire = art(
  ['#392f68', '#564297', '#7871cb', '#b6beff', '#ffe9a2', '#b763c3'],
  `
...#....................#..
..###....#.......#.....###.
.#lm#....##.....##.....#ml#
.#ll##...#l#...#l#...##llm#
.#lmlm#...#l###l#...#mlhlm#
.##lhl##..#lhllm#..##hllm#.
..#llmlm##hhlhlm###llhls#..
..#lmlsml#hllhlm#mlmhls#...
...##mhllhlhhlmlhlhml##....
.....#lmlhllhlllmlhlm#.....
......##hlh##lh##mm##......
.......#hlxalmlaxmm#.......
......#lhllalllaalms#......
......#lwhlhlhlhlmms#......
.......#llwxllxwlms#.......
.......#mlmwwlwwlms#.......
........#mllmlmmms##.......
.......##smlmlmms#m#.......
...#..#mlhllmlmms#ls#......
..#l##hmlmllmmmss#lm#......
..#lsllsmlmmmlmssmlm#......
...#mlmslmsmsmsmslm#.......
....###slssmsmssm##........
......#ss#########.........
.......##..................
`,
)

const bosses = [grove, brook, ridge, ruins, spire]
const enemies = { imp, wing, rock, miner, siege, healer, shell }

type Art = ReturnType<typeof art>
const stamps = new WeakMap<Art, Map<number, HTMLCanvasElement>>()
const icons = new Map<string, string>()

function pixel(c: Ctx, color: string, x: number, y: number, width = 1, height = 1) {
  c.fillStyle = color
  c.fillRect(x, y, width, height)
}

function bitmap(sprite: Art, flash: boolean, mirror: boolean) {
  let variants = stamps.get(sprite)
  if (!variants) {
    variants = new Map()
    stamps.set(sprite, variants)
  }
  const key = Number(flash) + Number(mirror) * 2
  const cached = variants.get(key)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = sprite.width
  canvas.height = sprite.height
  const c = canvas.getContext('2d')!
  const palette = flash
    ? [ink, '#8d3a53', '#ef7971', '#ffc285', '#fff7d2', '#fff8df', '#e88c83', '#fffdf2', '#261b31']
    : [ink, ...sprite.palette, '#fff9d9', '#1d1a32']
  sprite.rows.forEach((row, y) => {
    for (let start = 0, end = 1; start < row.length; start = end, end = start + 1) {
      const code = row[start]
      while (row[end] === code) end++
      if (code !== '.')
        pixel(c, palette[pigments.indexOf(code)], mirror ? sprite.width - end : start, y, end - start)
    }
  })
  variants.set(key, canvas)
  return canvas
}

function stamp(
  c: Ctx,
  sprite: Art,
  x: number,
  y: number,
  flash = false,
  mirror = false,
  height = sprite.height,
) {
  c.drawImage(bitmap(sprite, flash, mirror), x, y, sprite.width, height)
}

function ground(c: Ctx, x: number, y: number, width: number) {
  const color = '#46304959'
  pixel(c, color, x - width, y - 1, width * 2 + 1, 2)
  pixel(c, color, x - width + 3, y - 2, width * 2 - 5)
  pixel(c, color, x - width + 3, y + 1, width * 2 - 5)
}

function barrel(c: Ctx, x: number, y: number, angle: number, flash: boolean, charged: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  stamp(c, cannon, -2, -3, flash)
  if (charged) {
    pixel(c, '#ff823d', 10, -2, 2, 3)
    pixel(c, '#fff0a1', 11, -1, 3)
  }
  c.restore()
}

function sparkle(c: Ctx, x: number, y: number, color: string) {
  pixel(c, color, x - 1, y, 3)
  pixel(c, color, x, y - 1, 1, 3)
}

function shield(c: Ctx, x: number, y: number, color: string) {
  pixel(c, color, x - 10, y + 4, 1, 4)
  pixel(c, color, x - 9, y + 2, 2)
  pixel(c, color, x - 9, y + 8, 2)
  pixel(c, color, x + 10, y + 4, 1, 4)
  pixel(c, color, x + 8, y + 2, 2)
  pixel(c, color, x + 8, y + 8, 2)
}

function body(type: Foe, region: number) {
  return type === 'boss' ? (bosses[region] ?? grove) : enemies[type]
}

type Pose = { phase?: number; flash?: boolean; angle?: number; charged?: boolean; digging?: boolean }

function figure(
  c: Ctx,
  type: Foe,
  sprite: Art,
  x: number,
  y: number,
  { phase = 0, flash = false, angle = -Math.PI / 6, charged = false, digging = false }: Pose = {},
) {
  if (type === 'wing') {
    const wing = batWing[[0, 1, 2, 1][phase % 4]]
    stamp(c, wing, x - 9, y - 2, flash, true)
    stamp(c, wing, x + 2, y - 2, flash)
  }
  if (type === 'healer') {
    const wings = fairyWing[[0, 1, 2, 1][phase % 4]]
    stamp(c, wings, x - 8, y + 3, flash, true)
    stamp(c, wings, x + 2, y + 3, flash)
  }
  const squat = phase % 2 && (type === 'imp' || type === 'rock' || type === 'shell') ? 1 : 0
  stamp(c, sprite, x - Math.floor(sprite.width / 2), y + squat, flash, false, sprite.height - squat)
  if (type === 'siege') {
    barrel(c, x - 1, y + 3, angle, flash, charged)
    if (phase % 2) {
      pixel(c, '#edc99f', x - 4, y + 10)
      pixel(c, '#edc99f', x + 3, y + 10)
    }
  }
  if (type === 'miner') {
    const bit = drill[digging ? phase % 2 : 0]
    stamp(c, bit, x + 2, y + 6 + (digging ? phase % 2 : 0), flash)
    if (digging) {
      pixel(c, '#fff0a0', x + 9 + (phase % 2), y + 9 - (phase % 3))
      pixel(c, '#bd7649', x + 10 + (phase % 3), y + 12 + (phase % 2), 2)
    }
  }
}

export function drawEnemy(
  c: Ctx,
  e: Enemy,
  clock: number,
  still: boolean,
  custom: boolean,
  offsetY: number,
  region: number,
) {
  const { type, view } = e
  const sprite = body(type, region)
  const boss = type === 'boss'
  const flying = type === 'wing' || type === 'healer' || (boss && (region === 1 || region === 4))
  const phase = still ? 0 : Math.floor(clock * (flying ? 14 : e.digging ? 18 : 8) + e.dist / 11)
  const bob = still ? 0 : flying ? [0, 1, 2, 1][phase % 4] : phase % 2
  const x = Math.round(view.x)
  const groundY = Math.round(view.y) + (boss ? 7 : 5)
  const top = groundY - sprite.height - (flying ? 4 : 0) - bob
  const y = custom ? Math.max(7 - offsetY, top) : top

  ground(c, x, groundY, boss ? 12 : type === 'rock' || type === 'siege' ? 8 : 6)
  let angle: number | undefined,
    charged = false
  if (type === 'siege' && e.aim && e.windup > 0) {
    const tx = Math.round(e.aim.x),
      ty = Math.round(e.aim.y) - 5
    const angleStep = Math.PI / 8
    angle = Math.round(Math.atan2(ty - (y + 3), tx - (x - 1)) / angleStep) * angleStep
    charged = e.windup <= 0.35
  }
  figure(c, type, sprite, x, y, { phase, flash: !!e.flash && !still, angle, charged, digging: e.digging })

  if (boss && !still) {
    const sides = phase % 2 ? -1 : 1
    const glint = ['#ffdf85', '#b1f8ff', '#ffcc71', '#e8b5ff', '#fff1be'][region] ?? '#ffdf85'
    sparkle(c, x + sides * 11, y + 6 - (phase % 3), glint)
    pixel(c, glint, x - sides * 13, y + 6 + (phase % 3))
  }
  if (e.shield > 0) shield(c, x, y, phase % 2 ? '#d2fbff' : '#8decf4')
  if (e.frost > 0) {
    const edge = Math.floor(sprite.width / 2) + 1
    sparkle(c, x - edge, y + 6, '#bdfbff')
    sparkle(c, x + edge, y + sprite.height - 4, '#81dafa')
  }
  if (type === 'healer') {
    if (e.skill > 2.42) {
      sparkle(c, x - 8, y + 1, '#e7ffe3')
      sparkle(c, x + 8, y + 3, '#aefd9c')
    } else if (!still && phase % 4 < 2) {
      pixel(c, '#e7ffe3', x - 8, y + 1)
      pixel(c, '#aefd9c', x + 7, y + 2)
    }
  }

  const barY = y - 5
  const width = boss ? 25 : 13,
    left = x - Math.floor(width / 2)
  const health = Math.max(0, Math.min(1, e.hp / e.max))
  pixel(c, ink, left, barY, width, 3)
  if (health) pixel(c, boss ? '#ff9466' : '#b6f474', left + 1, barY + 1, Math.ceil((width - 2) * health))
  if (e.shield > 0) {
    const ward = Math.min(1, e.shield / (e.max * 0.65))
    pixel(c, ink, left, barY - 2, width, 2)
    pixel(c, '#8fe9ff', left + 1, barY - 1, Math.ceil((width - 2) * ward))
  }
}

export function enemyIcon(type: Foe, region: number): string {
  const key = type === 'boss' ? type + region : type
  const cached = icons.get(key)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = type === 'boss' ? 32 : 24
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  const sprite = body(type, region)
  const x = canvas.width / 2,
    y = Math.ceil((canvas.height - sprite.height) / 2)
  figure(c, type, sprite, x, y)
  const url = canvas.toDataURL()
  icons.set(key, url)
  return url
}
