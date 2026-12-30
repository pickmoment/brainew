import type { Battle, Effect, Point, Tower } from './battle.ts'

type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
const ink = '#332340',
  white = '#fffdea'
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const ease = (n: number) => 1 - (1 - n) ** 3
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const round = Math.round
const dirs = Array.from({ length: 32 }, (_, i) => ({
  x: Math.cos((tau * i) / 32),
  y: Math.sin((tau * i) / 32),
}))

function pixel(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(round(x), round(y), w, h)
}
function line(c: Ctx, color: string, width: number) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}
function stroke(c: Ctx, x: number, y: number, u: number, v: number, color: string, width = 1) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  line(c, color, width)
}
function orb(c: Ctx, x: number, y: number, r: number, color: string, ratio = 1) {
  c.beginPath()
  c.ellipse(x, y, r, r * ratio, 0, 0, tau)
  c.fillStyle = color
  c.fill()
}
function ring(c: Ctx, x: number, y: number, r: number, color: string, width = 1, sides = 0, angle = 0) {
  c.beginPath()
  if (sides) {
    for (let i = 0; i < sides; i++) {
      const a = (tau * i) / sides + angle
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    c.closePath()
  } else c.arc(x, y, r, 0, tau)
  line(c, color, width)
}
function star(c: Ctx, x: number, y: number, r: number, color: string) {
  const n = Math.max(1, round(r))
  pixel(c, x - n, y, 2 * n + 1, 1, color)
  pixel(c, x, y - n, 1, 2 * n + 1, color)
  if (n > 2) pixel(c, x - 1, y - 1, 3, 3, white)
}
function plus(c: Ctx, x: number, y: number) {
  pixel(c, x - 3, y - 1, 7, 3, '#007157')
  pixel(c, x - 1, y - 3, 3, 7, '#007157')
  star(c, x, y, 2, '#9effa0')
}
function gem(c: Ctx, x: number, y: number, r: number, color: string, light: string) {
  c.beginPath()
  c.moveTo(x - r, y)
  c.lineTo(x, y - r * 1.5)
  c.lineTo(x + r, y)
  c.lineTo(x, y + r * 1.5)
  c.closePath()
  c.fillStyle = color
  c.fill()
  line(c, light, 1)
  pixel(c, x - 1, y - r + 1, 1, Math.max(1, round(r)), white)
}

/** Draw the burrow under the actors and clip around every selectable tower slot. */
export function drawTunnel(c: Ctx, game: Battle, time: number, still: boolean) {
  const tunnel = game.tunnel
  if (!tunnel) return
  const { from, to, open } = tunnel
  const sealed = game.sealed
  const dx = to.x - from.x,
    dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length === 0) return
  const end = (open || sealed ? 1 : clamp(tunnel.progress)) * length
  c.save()
  c.beginPath()
  c.rect(0, 0, game.width, game.height)
  for (const p of game.towers) {
    if (!p) continue
    c.moveTo(p.x + 13, p.y)
    c.arc(p.x, p.y, 13, 0, tau)
  }
  c.clip('evenodd')
  c.save()
  c.translate(from.x, from.y)
  c.rotate(Math.atan2(dy, dx))
  c.setLineDash([4, 3])
  stroke(c, 0, 0, length, 0, sealed ? '#1e6781' : '#763548', 3)
  stroke(c, 0, 0, length, 0, sealed ? '#79edfc' : '#fff4ac')
  c.setLineDash([])
  if (!sealed) {
    stroke(c, 0, 0, end, 0, '#62313d', open ? 13 : 6)
    stroke(c, 0, 0, end, 0, '#c57943', open ? 10 : 4)
    c.setLineDash([5, 3])
    if (!still) c.lineDashOffset = -time * 12
    stroke(c, 0, 0, end, 0, open ? '#8d4437' : '#ffd586', open ? 7 : 2)
    c.setLineDash([])
    for (let n = 6; n < end - 3; n += 7) {
      const side = n % 2 === 0 ? -1 : 1
      pixel(c, n, side * (open ? 5 : 3), 3, 2, '#723d37')
      pixel(c, n, side * (open ? 5 : 3), 2, 1, '#f3b561')
    }
    if (open)
      for (let n = 16; n < length - 9; n += 23) {
        stroke(c, n - 3, -2, n, 0, white, 1.5)
        stroke(c, n, 0, n - 3, 2, white, 1.5)
      }
  }
  c.restore()
  if (!open && !sealed) {
    const x = from.x + (dx * end) / length,
      y = from.y + (dy * end) / length
    orb(c, x, y, 6, '#703530', 0.6)
    for (let i = 0; i < 5; i++) {
      const p = still ? 0.2 : (time * 2.5 + i / 5) % 1
      pixel(c, x + (i - 2) * 6 * p, y - 28 * p * (1 - p), 3, 3, i % 2 ? '#a7562d' : '#f1aa59')
    }
  }
  for (const { x, y } of [from, to]) {
    if (!open && !sealed && x === to.x && y === to.y) {
      ring(c, x, y, 5, '#693a48', 2)
      ring(c, x, y, 4, '#ffe388')
      continue
    }
    orb(c, x, y, 10, ink, 0.7)
    orb(c, x, y, 8, sealed ? '#62dcfe' : '#d58241', 0.65)
    orb(c, x, y + 1, 6, '#402338', 0.67)
    if (sealed) {
      ring(c, x, y - 2, 3, white, 2)
      pixel(c, x - 5, y - 1, 11, 7, ink)
      pixel(c, x - 4, y, 9, 5, '#50e9fc')
      pixel(c, x - 1, y + 1, 3, 3, ink)
    } else {
      pixel(c, x - 3, y, 2, 1, '#ffeb6e')
      pixel(c, x + 1, y, 2, 1, '#ffeb6e')
      pixel(c, x - 8, y + 3, 16, 2, '#c36a37')
      pixel(c, x - 5, y + 3, 9, 1, '#ffcb70')
    }
  }
  c.restore()
}

export function drawSiegeAim(c: Ctx, game: Battle, time: number, still: boolean) {
  for (const enemy of game.enemies) {
    const { aim, view, windup } = enemy
    if (!aim || windup <= 0) continue
    const p = clamp(1 - windup / 1.25)
    const danger = game.ward ? '#64f6ff' : '#ff472e'
    c.save()
    c.setLineDash([4, 3])
    if (!still) c.lineDashOffset = -time * 19
    stroke(c, view.x, view.y, aim.x, aim.y, ink, 3)
    stroke(c, view.x, view.y, aim.x, aim.y, danger, 1.5)
    c.setLineDash([])
    const r = still ? 16 : 20 - 5 * p
    ring(c, aim.x, aim.y, r, ink, 3)
    c.beginPath()
    c.arc(aim.x, aim.y, r, -tau / 4, -tau / 4 + tau * p)
    line(c, danger, 2)
    for (let i = 0; i < 32; i += 8) {
      const { x, y } = dirs[i]
      const a = aim.x + x * r,
        b = aim.y + y * r
      stroke(c, a, b, a + 4 * x, b + 4 * y, ink, 4)
      stroke(c, a, b, a + 4 * x, b + 4 * y, danger, 2)
    }
    c.restore()
  }
}

export function drawTowerStatus(c: Ctx, tower: Tower, ward: number, time: number, still: boolean) {
  const { x, y, armor, disabled } = tower
  if (ward > 0) {
    const a = still ? 0 : time * 0.8
    ring(c, x, y, 15, '#155277', 3, 6, a)
    ring(c, x, y, 15, '#93ffff', 1.5, 6, a)
    c.fillStyle = '#42edff24'
    c.fill()
    star(c, x + 15 * Math.cos(a), y + 15 * Math.sin(a), 3, '#d7ffff')
  }
  if (disabled > 0) {
    if (!still)
      for (let i = 0; i < 3; i++) {
        const p = (time * 1.4 + i / 3) % 1
        orb(c, x + 3 * Math.sin(4 * p + i), y - 9 - p * 10, 1 + p * 2, '#382a4190')
      }
    orb(c, x, y, 8, ink)
    c.beginPath()
    c.arc(x, y, 7, -tau / 4, -tau / 4 + tau * clamp(1 - disabled / 3.5))
    line(c, '#ffcf59', 2)
    stroke(c, x - 3, y - 3, x + 3, y + 3, '#ff6653', 2.5)
    stroke(c, x - 3, y + 3, x + 3, y - 3, '#ff6653', 2.5)
  } else if (armor < 2) {
    stroke(c, x + 6, y - 5, x + 2, y - 1, ink, 2)
    stroke(c, x + 2, y - 1, x + 6, y, ink, 2)
    stroke(c, x + 6, y, x + 2, y + 6, ink, 2)
  }
}

// Flight and aftershock durations use the visible clock, independent of simulation speed.
// Combat is resolved by Battle. Only the short flight follows the target, so the burst
// stays at the point of impact even when another enemy overtakes it.
const styles = {
  leaf: [0.095, 0.19, '#16874e', '#d1ff5c'],
  ice: [0.12, 0.4, '#187fd9', '#a3ffff'],
  fire: [0.15, 0.44, '#f13919', '#ffce36'],
  arc: [0.05, 0.24, '#852cff', '#f6adff'],
  bolt: [0.055, 0.31, '#ff9625', '#fff34c'],
  siege: [0.13, 0.34, '#582338', '#ff593a'],
  heal: [0.16, 0.37, '#159655', '#9aff99'],
  guard: [0, 0.36, '#168aae', '#65ffff'],
  reward: [0, 0.46, '#d52c5a', '#ffcf52'],
  leak: [0, 0.36, '#d52251', '#ff705d'],
  build: [0, 0.43, '#de7919', '#ffe33a'],
  dig: [0, 0.39, '#84412e', '#f0a55d'],
  break: [0, 0.39, '#b36136', '#ffd88a'],
  disable: [0, 0.46, '#543551', '#ff6436'],
  repair: [0, 0.4, '#1ca89b', '#bcff96'],
  shatter: [0, 0.42, '#3e6ae5', '#98fbff'],
} as const
type Burst = Effect & {
  at: number
  end: number
  impact: number
  x: number
  y: number
  seed: number
  level: number
  landed: boolean
}

function flight(c: Ctx, fx: Burst, t: number) {
  const { from, x, y, type, level, big, seed } = fx
  const [, , dark, light] = styles[type]
  const p = clamp((t - 0.13) / 0.87)
  const size = (big ? 2 : 0) + level
  const dx = x - from.x,
    dy = y - from.y
  const fire = type === 'fire',
    siege = type === 'siege'
  const lift = fire ? 15 + 2 * level : siege ? 10 : 0
  const bow = type === 'leaf' ? (seed % 2 ? -5 : 5) : type === 'heal' ? 7 : 0
  const curve = 4 * p * (1 - p)
  const u = from.x + dx * p + bow * curve,
    v = from.y + dy * p - lift * curve
  if (p < 0.45) {
    orb(c, from.x, from.y, 7 + size, dark + '55')
    star(c, from.x, from.y, (5 + size) * (1 - p * 2), light)
  }
  if (fire || siege) {
    orb(c, u, v + lift * curve + 3, 3 + size / 2, '#58304655', 0.45)
    for (let j = 5; j > 0; j--) {
      const q = clamp(p - j * 0.071)
      orb(
        c,
        from.x + dx * q,
        from.y + dy * q - 4 * lift * q * (1 - q),
        1 + (6 - j) * 0.62,
        j > 3 ? '#49304288' : dark,
      )
    }
    const r = 3 + size * 0.65
    orb(c, u, v, r + 1, fire ? '#a82016' : ink)
    orb(c, u, v, r, fire ? '#ff7512' : '#76475e')
    orb(c, u, v - 1, r * 0.66, fire ? '#fff25c' : light)
    star(c, u - 1, v - 2, 2, white)
  } else if (type === 'heal') {
    c.beginPath()
    c.moveTo(from.x, from.y)
    c.quadraticCurveTo(from.x + (dx / 2 + 2 * bow) * p, from.y + dy * p * 0.5, u, v)
    line(c, dark, 3)
    line(c, light, 1)
    plus(c, u, v)
  } else {
    for (let j = 1; j <= 4; j++) {
      const q = clamp(p - j * 0.1)
      const a = from.x + dx * q + 4 * bow * q * (1 - q),
        b = from.y + dy * q
      stroke(c, a, b, u, v, j % 2 ? dark : light, Math.max(1, 4 - j + level * 0.3))
    }
    if (type === 'ice') {
      c.save()
      c.translate(u, v)
      c.rotate(Math.atan2(dy, dx) + tau / 4)
      gem(c, 0, 0, 3 + level, '#56c6ff', white)
      c.restore()
    } else {
      // Two-tone spinning leaf blades, with a third blade on upgraded shots.
      for (let j = 0; j < (level === 1 ? 2 : 3); j++) {
        const a = p * tau + (j * tau) / (level === 1 ? 2 : 3)
        const endX = u + Math.cos(a) * (4 + size),
          endY = v + Math.sin(a) * (4 + size)
        c.beginPath()
        c.moveTo(u, v)
        c.quadraticCurveTo(u - Math.sin(a) * 4, v + Math.cos(a) * 4, endX, endY)
        line(c, dark, 3)
        line(c, light, 1.6)
      }
      pixel(c, u - 1, v - 1, 3, 3, white)
    }
  }
}

function discharge(c: Ctx, fx: Burst, age: number) {
  const { type, x, y, seed, from, level } = fx
  const [, , dark, light] = styles[type]
  const sky = type === 'bolt'
  const dx = x - from.x,
    dy = y - from.y
  const dist = Math.max(1, Math.hypot(dx, dy))
  const n = Math.max(4, Math.min(28, Math.ceil(dist / 6)))
  const phase = Math.floor(age * 26)
  c.beginPath()
  c.moveTo(from.x, from.y)
  for (let i = 1; i <= n; i++) {
    const p = i / n
    const d = i === n ? 0 : (i % 2 ? 1 : -1) * (((seed + phase * 3 + i * 7) % 5) + 1) * (sky ? 1.5 : 0.85)
    const a = from.x + dx * p - (dy * d) / dist,
      b = from.y + dy * p + (dx * d) / dist
    c.lineTo(round(a), round(b))
    if (i % 4 === 2) {
      c.lineTo(round(a - (dy * d * 1.8) / dist + 3), round(b + (dx * d * 1.8) / dist + 4))
      c.moveTo(round(a), round(b))
    }
  }
  c.globalAlpha = clamp(1 - age * 5)
  line(c, dark + '55', sky ? 9 : 6 + level)
  line(c, dark, sky ? 5 : 2 + level * 0.6)
  line(c, light, sky ? 3 : 1.8)
  line(c, white, 1)
  c.globalAlpha = 1
}

function shock(c: Ctx, fx: Burst, p: number, crowded: boolean) {
  const { x, y, type, level, big, seed } = fx
  const [, , dark, light] = styles[type]
  const power = level + (big ? 2 : 0)
  const radius = fx.radius || (type === 'arc' ? 6 + power : 10 + 2 * power)
  const front = radius * (1 - (1 - p) ** 4)
  const dim = clamp((1 - p) * 2.5)
  c.globalAlpha = dim
  if (type === 'fire' || type === 'siege') {
    orb(c, x, y, front, dark + '37')
    ring(c, x, y, front, dark, 3 * (1 - p) + 0.5)
    ring(c, x, y, front, light, 1.4)
    if (p > 0.15) ring(c, x, y, front * (p - 0.15), white, 1.5 * (1 - p))
    for (let i = 0; i < 32; i += crowded ? 8 : 4) {
      const d = dirs[(seed + i) % 32]
      const u = x + d.x * front * 0.55,
        v = y + d.y * front * 0.55 - 8 * p
      const r = (1 - p) * (4 + power)
      orb(c, u, v, r, dark)
      orb(c, u, v + 1, r * 0.65, light)
      if (p < 0.35) orb(c, u, v + 1, r * 0.4, white)
    }
  } else if (type === 'ice' || type === 'shatter') {
    ring(c, x, y, front, dark, 2, 6, tau / 12)
    c.fillStyle = '#71ecff2e'
    c.fill()
    ring(c, x, y, front, light, 1, 6, tau / 12)
    for (let i = 0; i < 6; i++) {
      const a = (tau * (i + 0.5)) / 6
      const u = x + Math.cos(a) * front,
        v = y + Math.sin(a) * front
      if (p < 0.4) stroke(c, x, y, u, v, light, 1)
      gem(c, u, v, Math.sin(Math.PI * p) * (2 + power * 0.55), '#3196f8', white)
    }
  } else if (type === 'leaf') {
    const a = ((seed % 8) * tau) / 8 + p * 0.4
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const dx = Math.cos(a + (tau * i) / 4) * front,
        dy = Math.sin(a + (tau * i) / 4) * front
      c.beginPath()
      c.moveTo(x - dx, y - dy)
      c.quadraticCurveTo(x - dy * 0.55, y + dx * 0.55, x + dx, y + dy)
      c.quadraticCurveTo(x - dy * 0.12, y + dx * 0.12, x - dx, y - dy)
      c.fillStyle = light
      c.fill()
      line(c, dark, 1.2)
      star(c, x + dx, y + dy, 2, white)
    }
  } else if (type === 'heal' || type === 'repair') {
    ring(c, x, y, front, light, 1.8)
    for (let j = 0; j < 3; j++) plus(c, x + (j - 1) * 7, y - 16 * p + (j % 2 ? 0 : 5))
  } else if (type === 'reward') {
    const r = big ? 5 : 3
    const v = y - 20 * ease(p) + 6 * p * p
    gem(c, x, v, r, '#ff425a', '#822044')
    if (big) for (const j of [-1, 1]) gem(c, x + j * 12 * p, v + 4, 3, '#ff7240', '#ffd548')
    star(c, x + 3, v - 3, 2, white)
  } else if (type === 'guard' || type === 'build' || (type === 'arc' && big) || type === 'bolt') {
    const sides = type === 'guard' ? 6 : type === 'arc' ? 4 : 0
    ring(c, x, y, front, dark, 3, sides, p * 2)
    ring(c, x, y, front, light, 1.6, sides, p * 2)
    if (type === 'build') for (let i = -1; i <= 1; i++) star(c, x + 10 * i, y - 20 * p, 3, white)
  } else if (type === 'disable' || type === 'leak') {
    ring(c, x, y, front, dark, 2)
    for (const s of [-1, 1]) stroke(c, x - 6, y + s * 6, x + 6, y - s * 6, light, 2)
  }
  if (p < 0.4 && type !== 'dig') star(c, x, y, (5 + power) * (1 - p * 2.5), white)

  // Deterministic ballistic debris. Each particle has its own velocity. Compute
  // from age rather than frame deltas, so pause and uneven cadence keep the arc.
  const count = crowded ? 2 + level : 5 + power + (big ? 4 : 0)
  const span = big ? 1.5 : 1
  for (let i = 0; i < count; i++) {
    const d = dirs[(i * 13 + seed * 5) % 32]
    const speed = span * (12 + ((seed + i * 7) % 15))
    const u = x + d.x * speed * p,
      v = y + (d.y * speed - 13) * p + 19 * p * p
    const color = i % 3 === 0 ? white : i % 3 === 1 ? light : dark
    if (type === 'shatter' || type === 'break' || type === 'dig') {
      stroke(c, u, v, u + d.x * 4, v + d.y * 4, color, 2)
    } else if (big && i % 3 === 0) star(c, u, v, 2, color)
    else pixel(c, u, v, 2, 2, color)
  }
  c.globalAlpha = 1
}

export function createEffects(c: Ctx, still: boolean) {
  const active: Burst[] = []
  const labels: Point[] = []
  const rest = { x: 0, y: 0 }
  let sequence = 0
  function emit(fx: Effect, time: number) {
    if (still) return
    const { type, from, to, big } = fx
    const [flightTime, life] = styles[type]
    let at = time
    // Sequence the chain through successive enemies and queue reactions at contact.
    for (let i = active.length - 1; i >= 0; i--) {
      const prior = active[i]
      if (prior.at < time - 0.01) break
      if (type === 'arc' && prior.type === 'arc' && prior.to === from) {
        at = prior.at + 0.027
        break
      }
      if (!flightTime && prior.to === to && styles[prior.type][0] > 0) {
        at = prior.impact
        break
      }
    }
    const tower = 'kind' in from
    const impact = at + flightTime
    // Damage is applied first for tower attacks. Synchronize the already queued
    // fragments and drops with this shot, including other victims in the blast.
    if (tower || type === 'arc') {
      for (let i = active.length - 1; i >= 0; i--) {
        const prior = active[i]
        if (prior.at < time || styles[prior.type][0]) break
        if (
          prior.at !== time ||
          (prior.type !== 'break' && prior.type !== 'reward' && prior.type !== 'shatter')
        )
          continue
        if (
          prior.to !== to &&
          !(fx.radius && Math.hypot(prior.to.x - to.x, prior.to.y - to.y) < fx.radius + 12)
        )
          continue
        prior.at = prior.impact = impact
        prior.end += impact - time
      }
    }
    if (active.length >= 52) active.shift()
    active.push({
      ...fx,
      from: type === 'arc' && !tower ? from : { x: from.x, y: from.y - (tower ? 7 : 0) },
      at,
      impact,
      end: impact + life + (big ? 0.15 : 0),
      seed: sequence++ % 32,
      level: fx.level ?? 1,
      x: to.x,
      y: to.y,
      landed: false,
    })
  }
  function recoil(tower: Tower, time: number) {
    if (still) return rest
    if (tower.disabled) return { x: 1, y: 3 }
    for (let i = active.length - 1; i >= 0; i--) {
      const fx = active[i],
        age = time - fx.at
      if (age < 0 || age > 0.18 || fx.from.x !== tower.x || fx.from.y !== tower.y - 7) continue
      if (fx.type === 'build') return { x: 0, y: round(-4 * Math.sin((age / 0.18) * Math.PI)) }
      const dx = tower.x - fx.x,
        dy = tower.y - fx.y
      const k =
        ((1 - age / 0.18) * Math.cos(age * 24) * (tower.kind === 'fire' ? 4 : 2)) /
        Math.max(1, Math.hypot(dx, dy))
      return { x: round(dx * k), y: round(dy * k) }
    }
    return rest
  }
  function draw(time: number) {
    if (!active.length) return
    c.save()
    c.lineJoin = 'round'
    const crowded = active.length > 20
    let count = 0
    for (const fx of active) {
      if (time >= fx.end) continue
      active[count++] = fx
      if (time < fx.at) continue
      if (!fx.landed) {
        fx.x = fx.to.x
        fx.y = fx.to.y
        fx.landed = time >= fx.impact
      }
      const age = time - fx.at
      if (fx.type === 'arc' || fx.type === 'bolt') {
        if (age < 0.2) discharge(c, fx, age)
      } else if (!fx.landed) flight(c, fx, age / (fx.impact - fx.at))
      if (fx.landed) shock(c, fx, (time - fx.impact) / (fx.end - fx.impact), crowded)
    }
    active.length = count
    // Keep only the newest distinct critical hits above the effects. Avoid
    // stacking several damage labels on the same cluster during a chain.
    labels.length = 0
    for (let i = count - 1; i >= 0 && labels.length < 3; i--) {
      const fx = active[i]
      if (
        !fx.landed ||
        !fx.amount ||
        !(fx.type === 'shatter' || (fx.type === 'leaf' && fx.big) || (fx.type === 'arc' && fx.big))
      )
        continue
      const p = (time - fx.impact) / (fx.end - fx.impact)
      const x = round(fx.x)
      const y = round(fx.y + (fx.y < 26 ? 1 : -1) * (13 + 9 * ease(p)))
      if (labels.some((q) => Math.abs(q.x - x) < 22 && Math.abs(q.y - y) < 12)) continue
      labels.push({ x, y })
      c.font = '900 10px Inter, sans-serif'
      c.textAlign = 'center'
      c.globalAlpha = clamp((1 - p) * 3)
      c.lineWidth = 2.5
      c.strokeStyle = ink
      c.fillStyle = fx.type === 'shatter' ? '#98fbff' : '#ffe36c'
      const label = String(round(fx.amount))
      c.strokeText(label, x, y)
      c.fillText(label, x, y)
    }
    c.restore()
  }
  return { emit, recoil, draw }
}
