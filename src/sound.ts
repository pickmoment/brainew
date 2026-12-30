// Short, locally synthesized sounds. One audio context across screen changes.
let context: AudioContext | undefined
export class Voice {
  private notes = new Set<AudioScheduledSourceNode>()
  private noise?: AudioBuffer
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
  private play(
    node: AudioScheduledSourceNode,
    start: number,
    length: number,
    level: number,
    filter?: BiquadFilterNode,
  ) {
    const envelope = node.context.createGain()
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(level, start + 0.006)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
    if (filter) node.connect(filter).connect(envelope)
    else node.connect(envelope)
    envelope.connect(node.context.destination)
    this.notes.add(node)
    node.onended = () => this.notes.delete(node)
    node.start(start)
    node.stop(start + length + 0.005)
  }
  tone(hz: number, delay = 0, length = 0.16, level = 0.056, type: OscillatorType = 'triangle', end = hz) {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed') return
    const n = ctx.createOscillator(),
      start = ctx.currentTime + delay
    n.type = type
    n.frequency.setValueAtTime(hz, start)
    if (hz !== end) n.frequency.exponentialRampToValueAtTime(end, start + length)
    this.play(n, start, length, level)
  }
  private rattle(hz: number, delay: number, length: number, level: number) {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed') return
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.25), ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    this.play(source, ctx.currentTime + delay, length, level, filter)
  }
  beat(index: number, delay: number) {
    const accent = index % 4 === 0
    if (index % 2 === 0) this.tone(135, delay, 0.21, accent ? 0.084 : 0.059, 'sine', 40)
    else this.rattle(3400, delay, 0.13, 0.082)
    this.tone(accent ? 1300 : 920, delay, 0.07, accent ? 0.036 : 0.022, 'sine', 670)
  }
  drum(key: string, chord: boolean) {
    const gain = chord ? Math.SQRT1_2 : 1
    const tom = 'SDF'.indexOf(key)
    if (tom >= 0) {
      const hz = [130, 174, 233][tom]
      this.tone(hz, 0, 0.34, 0.17 * gain, 'sine', hz * 0.62)
      this.tone(hz * 2.4, 0, 0.11, 0.063 * gain, 'triangle', hz)
    } else {
      const snare = 'JKL'.indexOf(key)
      if (snare < 0) return
      const hz = [245, 330, 440][snare]
      this.tone(hz, 0, 0.17, 0.112 * gain, 'triangle', hz * 0.72)
      this.rattle([1600, 2900, 4900][snare], 0, 0.2, 0.25 * gain)
    }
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
