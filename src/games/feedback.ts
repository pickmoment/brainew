import { Paint, gold, ink, teal, pink, cream } from './paint'
import { Voice } from '../sound'
import { fmt, fontFamily, t } from '../i18n.ts'

type Bloom = { x: number; y: number; time: number; size: number }
const colors = ['#fff7ac', '#ff9a37', '#fff', '#48e5d0', '#ff7294']

/** Render-only effects use the pausable game clock, never puzzle time or RNG. */
export class Feedback {
  readonly voice = new Voice()
  private blooms: Bloom[] = []
  private combo = 0
  private at = -1000
  best = 0
  constructor(private readonly still: boolean) {}

  pulse(p: Paint, time: number, index: number | undefined, kind: 'step' | boolean, rhythm = false) {
    if (kind !== 'step') {
      this.combo = kind ? this.combo + 1 : 0
      this.best = Math.max(this.best, this.combo)
      this.at = time
      if (!rhythm) this.voice.hit(this.combo)
    }
    if (this.still || !kind) return
    const z = p.zones.find((a) => a.value === index)
    const x = z?.x ?? p.x,
      y = rhythm ? p.y + p.room * 0.21 : z && z.h < p.h ? z.y : p.y
    // Partial hits stay small enough to leave adjacent memory tiles readable.
    const size = kind === 'step' ? 0.34 : rhythm ? 0.6 : this.combo % 3 === 0 ? 1.42 : 1
    this.blooms.push({ x: x / p.w, y: y / p.h, time, size })
    if (this.blooms.length > 8) this.blooms.shift()
  }

  showingCombo(time: number, permitted: boolean) {
    return !this.still && permitted && this.combo > 0 && this.combo % 3 === 0 && time - this.at < 425
  }
  paint(p: Paint, time: number, finished: boolean, rhythm: boolean) {
    const age = time - this.at,
      hot = this.combo >= 3
    const intensity = this.still ? 0 : Math.max(0, 1 - age / 380)
    const width = 94,
      center = p.w - 59
    if (this.combo > 0) {
      const scale = 1 + intensity * 0.16 * Math.sin(Math.min(1, age / 245) * Math.PI)
      p.ctx.save()
      p.ctx.translate(center, 30)
      p.ctx.scale(scale, scale)
      p.box(0, 0, width, 32, hot ? gold : '#c5fff0', ink, 2)
      p.icon(hot ? 'bolt' : 'star', -32, 0, 17)
      p.text(t('{count} 콤보', { count: fmt(this.combo) }), 10, 0, 15, ink, 62)
      p.ctx.restore()
    } else {
      p.box(center, 30, width, 32, cream, ink, 2)
      p.text(t('콤보 대기'), center, 30, 14, '#635c78', width - 14)
    }
    if (!intensity && !this.blooms.length && !this.showingCombo(time, finished || rhythm)) return
    p.ctx.save()
    if (intensity > 0) {
      p.ctx.globalAlpha = intensity * 0.85
      const c = this.combo ? (hot ? gold : teal) : pink
      const stroke = Math.ceil(8 * intensity)
      p.fill(0, 0, p.w, stroke, c)
      p.fill(0, 0, stroke, p.h, c)
      p.fill(0, p.h - stroke, p.w, stroke, c)
      p.fill(p.w - stroke, 0, stroke, p.h, c)
    }
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i],
        t = (time - b.time) / (b.size < 0.8 ? 250 : 465)
      if (t >= 1) {
        this.blooms.splice(i, 1)
        continue
      }
      const x = b.x * p.w,
        y = b.y * p.h
      if (b.size >= 1 && finished) {
        // A collected star arcs to the streak counter after the hit.
        for (let trail = 3; trail >= 0; trail--) {
          const f = Math.min(1, Math.max(0, t * 1.32 - 0.12 - trail * 0.04))
          if (!f || f === 1) continue
          p.ctx.globalAlpha = 1 - trail * 0.22
          const tx = x + (center - x) * f
          const ty = y + (30 - y) * f - 4 * f * (1 - f) * Math.min(85, y * 0.24)
          p.icon('star', tx, ty, 33 - trail * 8)
        }
      }
      const n = Math.ceil(18 * b.size)
      const reach = Math.min(p.w * 0.29, 125) * b.size
      p.ctx.globalAlpha = Math.max(0, 0.89 - 1.6 * t)
      p.ctx.strokeStyle = '#ffbd35'
      p.ctx.lineWidth = 5 * (1 - t)
      p.ctx.beginPath()
      p.ctx.arc(x, y, (0.12 + 0.86 * Math.sqrt(t)) * reach, 0, 2 * Math.PI)
      p.ctx.stroke()
      p.ctx.globalAlpha = Math.min(1, (1 - t) * 2.6)
      for (let j = 0; j < n; j++) {
        const a = (j * Math.PI * 2) / n + i * 0.2
        const r = reach * (0.22 + 1.02 * (1 - (1 - t) ** 2)) * (0.64 + ((j * 7) % 11) / 24)
        const u = x + r * Math.cos(a),
          v = y + r * Math.sin(a) + reach * (t * t * 0.52 - 0.31 * t)
        const s = Math.ceil((1 - t) * b.size * 7)
        if (j % 4 === 0 && b.size > 0.45) p.icon('star', u, v, s * 3.4)
        else {
          p.fill(u - s * 1.5, v - s * 0.5, s * 3, s, colors[j % colors.length])
          p.fill(u - s * 0.5, v - s * 1.5, s, s * 3, colors[j % colors.length])
        }
      }
    }
    if (this.showingCombo(time, finished || rhythm)) {
      const c = p.ctx
      const scale = Math.min(1, age / 65) * (0.95 + 0.24 * Math.sin(Math.min(1, age / 225) * Math.PI))
      c.globalAlpha = Math.min(1, (425 - age) / 130)
      c.translate(p.x, p.h - 26)
      c.rotate(-0.038)
      c.scale(scale, scale)
      c.font = `700 26px ${fontFamily()}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      const label = t('{count} 콤보!', { count: fmt(this.combo) })
      const max = p.w - 110
      const boltX = Math.min(c.measureText(label).width, max) / 2 + 24
      c.strokeStyle = ink
      c.lineWidth = 8
      c.strokeText(label, 0, 1, max)
      c.fillStyle = '#ed6932'
      c.fillText(label, 0, 3, max)
      c.fillStyle = '#fff277'
      c.fillText(label, 0, 0, max)
      p.icon('bolt', -boltX, 0, 26)
      p.icon('bolt', boltX, 0, 26)
    }
    p.ctx.restore()
  }
}
