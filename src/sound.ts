// Short, locally synthesized sounds. One audio context across screen changes.
let context: AudioContext | undefined
export class Voice {
  private notes = new Set<OscillatorNode>()
  private ctx?: AudioContext
  unlock() {
    if (!window.AudioContext) return
    try {
      this.ctx = context ??= new AudioContext()
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch {
      /* The game can also be played silently. */
    }
  }
  stop() {
    for (const n of this.notes) n.stop()
    this.notes.clear()
  }
  tone(hz: number, delay = 0, length = 0.16, level = 0.056, type: OscillatorType = 'triangle', end = hz) {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed') return
    const n = ctx.createOscillator(),
      envelope = ctx.createGain(),
      start = ctx.currentTime + delay
    n.type = type
    n.frequency.setValueAtTime(hz, start)
    if (hz !== end) n.frequency.exponentialRampToValueAtTime(end, start + length)
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(level, start + 0.006)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
    n.connect(envelope).connect(ctx.destination)
    this.notes.add(n)
    n.onended = () => this.notes.delete(n)
    n.start(start)
    n.stop(start + length + 0.005)
  }
  hit(combo: number) {
    if (!combo) {
      this.tone(200, 0, 0.16, 0.065, 'triangle', 96)
      return
    }
    const key = [523, 587, 659, 784, 880, 1047, 1175, 1319][(combo - 1) % 8]
    this.tone(175, 0, 0.105, 0.098, 'sine', 55)
    this.tone(key, 0, 0.22, 0.075)
    this.tone(key * 1.5, 0.045, 0.18, 0.037, 'sine')
    if (combo % 3 === 0) {
      this.tone(key * 2, 0.08, 0.24, 0.038, 'sine')
      this.tone(392, 0.03, 0.38, 0.047, 'triangle')
    }
  }
  fanfare(grade: number, wait: number) {
    if (wait) {
      this.tone(210, 0, wait, 0.058, 'triangle', 640)
      for (let t = 0; t < wait - 0.04; t += 0.105) this.tone(380 + 600 * t, 0.01 + t, 0.1, 0.035)
    }
    this.tone(210, wait, 0.32, 0.15, 'sine', 44)
    const melody = [523, 659, 784, 1047, 1319, 1568, 2093, 2637]
    melody.slice(0, grade + 2).forEach((freq, i) => {
      this.tone(freq, wait + i * 0.067, 0.45, 0.052)
      this.tone(freq / 2, wait + i * 0.067, 0.55, 0.035, 'sine')
    })
    if (grade >= 4) [262, 330, 392, 523].forEach((hz) => this.tone(hz, wait + 0.34, 0.76, 0.033))
  }
}
