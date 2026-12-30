import { trackingDefaults, trackingIntro, trackingLabel, adjustTracking, type Tracking } from './tracking.ts'
import { beatAt, beatTime, countIn, defaultHands, laneKeys, rhythmBpm, type Hands } from './rhythm.ts'
import Phaser from 'phaser'
import { games } from './catalog.ts'
import { Challenges, counts, comboChains, type Round } from './challenges.ts'
import { Paint, ink, gold, teal, pink, cream } from './paint.ts'
import { Feedback } from './feedback'
import { fmt, t } from '../i18n.ts'
export { games }

export type TrainingResult = {
  score: number
  detail: string
  accuracy: number
  active: boolean
  bestCombo: number
  chains: number
}
type Check = NonNullable<ReturnType<Round['answer']>>

const instructions: Record<string, [string, string]> = {
  memory: ['star', '타일 선택  /  방향키 + Enter'],
  reaction: ['bolt', '화면 누르기  /  Space'],
  coord: ['note', '별이 오는 쪽을 눌러요  /  F · J'],
  track: ['star', '멈춘 별 선택  /  방향키 + Enter'],
  switch: ['heart', '카드 선택  /  숫자 1 · 2'],
  logic: ['gem', '정답 선택  /  숫자 1 · 2 · 3'],
  space: ['block', '블록 선택  /  숫자 1 · 2 · 3'],
  echo: ['note', '소리판 선택  /  숫자 1 ~ 4'],
  focus: ['eye', '그림 선택  /  방향키 + Enter'],
  stop: ['leaf', '화면 누르기  /  Space'],
}

export function mountGame(
  host: HTMLElement,
  id: string,
  level: number,
  seed: number,
  onDone: (result: TrainingResult) => void,
  muted = false,
  still = false,
  options: {
    autoStart?: boolean
    hands?: Hands
    tracking?: Partial<Tracking>
    onTrackingChange?: (settings: Partial<Tracking>) => void
    onStart?: () => void
    onHandsChange?: (hands: Hands) => void
  } = {},
): () => void {
  const meta = games.find((g) => g.id === id) ?? games[0]
  id = meta.id
  const d = Phaser.Math.Clamp(Math.round(level), 1, 5)
  const [icon, controls] = instructions[id]
  let hint = t(controls)
  const extra: Record<string, string> = {
    memory: '별만 기억하고 지시에 맞춰 골라요.',
    reaction: '금빛 번개만 눌러요',
    stop: '위의 보기와 일치할 때만 눌러요.',
    echo: '외운 순서에 표시된 규칙을 적용해요.',
    switch: '규칙에 맞는 카드를 골라요.',
    ...(d >= 3 ? { space: '회전과 반전을 순서대로 적용해요.', track: '황금별을 끝까지 모두 따라가요.' } : {}),
  }
  const description =
    id === 'coord'
      ? t(
          d >= 4
            ? '연결은 동시에 · 꼬리는 길게'
            : d >= 3
              ? '연결된 별은 양손으로!'
              : '판정선에서 해당 줄을 눌러요',
        )
      : d > 1 && extra[id]
        ? t(extra[id])
        : meta.description
  const tracking = { ...trackingDefaults(d), ...options.tracking }
  let trackingFocus = -1
  const introLabel = () =>
    [meta.name, description, id === 'track' ? trackingLabel(tracking) : '', hint, t('Enter로 시작')]
      .filter(Boolean)
      .join('  ')
  const total = counts[id]
  let disposed = false
  const reduced = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fx = new Feedback(reduced)
  const listeners = new AbortController()
  const signal = listeners.signal
  let rhythmHit = false
  const bank = new Challenges(
    seed,
    (note) => fx.voice.tone(329.63 * 2 ** (note / 12), 0, 0.22, 0.06, 'sine'),
    (index, kind) => {
      if (id === 'coord' && kind !== 'step') rhythmHit = true
      fx.pulse(p, clock, index, kind, id === 'coord')
    },
  )
  const hands = (bank.hands = options.hands ? { ...options.hands } : defaultHands(d, !!bank.rhythm[1]))
  bank.tracking = tracking
  bank.reduced = reduced
  let keys = laneKeys(hands)
  const updateKeys = () => {
    keys = laneKeys(hands)
    hint =
      t('왼손 {left}줄 · 오른손 {right}줄', hands) +
      '   ' +
      keys.slice(0, hands.left).join(' ') +
      '   /   ' +
      keys.slice(hands.left).join(' ')
  }
  if (id === 'coord') updateKeys()
  const sources = new Map<string, number>()
  function release(source: string) {
    const lane = sources.get(source)
    sources.delete(source)
    if (lane !== undefined && phase === 'play' && ![...sources.values()].includes(lane))
      round.release?.(lane, elapsed)
  }
  function releaseAll() {
    for (const source of sources.keys()) release(source)
  }
  let phase: 'intro' | 'countdown' | 'play' | 'result' | 'end' = 'intro'
  let elapsed = 0,
    clock = 0,
    pause = 0,
    cursor = -1,
    active = false
  let round: Round, report: Check | undefined
  let p: Paint
  const progress: Check[] = []
  let cueFrame: number | undefined
  let hiddenAt: number | undefined
  let nextBeat = 0
  function scheduleBeat() {
    // Schedule slightly ahead on the audio clock, keeping the chart's pausable timeline.
    const delay = beatTime(d, nextBeat) - clock
    if (delay > 75) return
    fx.voice.beat(nextBeat++, Math.max(0, delay) / 1000)
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        hiddenAt = performance.now()
        releaseAll()
        if (id === 'coord') {
          fx.voice.stop()
          nextBeat = beatAt(d, clock) + 1
        }
      } else {
        if (cueFrame !== undefined && hiddenAt !== undefined) cueFrame += performance.now() - hiddenAt
        hiddenAt = undefined
      }
    },
    { signal },
  )
  let announced = ''
  const announce = document.createElement('div')
  announce.setAttribute('role', 'status')
  announce.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'
  host.append(announce)
  function say(message: string) {
    if (message === announced) return
    announced = message
    announce.textContent = message
  }
  function next(carry = 0) {
    rhythmHit = false
    cueFrame = undefined
    elapsed = carry
    report = undefined
    cursor = -1
    if (progress.length === total) {
      phase = 'end'
      const correct = progress.filter((a) => a.correct).length
      const score = Math.round(progress.reduce((s, a) => s + a.points, 0) / total)
      const times = progress.flatMap((a) => (a.ms === undefined ? [] : [a.ms]))
      const result = t(id === 'coord' ? '{correct} / {total} 박자 성공' : '{correct} / {total} 성공', {
        correct: fmt(correct),
        total: fmt(total),
      })
      const detail = times.length
        ? t('평균 {time} ms  ·  {result}', {
            time: fmt(Math.round(times.reduce((a, b) => a + b, 0) / times.length)),
            result,
          })
        : result
      onDone({
        score,
        detail,
        accuracy: correct / total,
        active,
        bestCombo: fx.best,
        chains: comboChains(progress),
      })
      return
    }
    phase = 'play'
    round = bank.make(id, d, progress.length)
  }
  function evaluate(check: Check, index?: number) {
    if (!rhythmHit) fx.pulse(p, clock, index, check.correct, id === 'coord')
    report = check
    progress.push(check)
    phase = 'result'
    pause = id === 'stop' ? 390 : id === 'coord' ? 0 : id === 'logic' || id === 'space' ? 1100 : 790
    if (!check.correct && round.review) pause = round.review.duration
    // Rhythm rounds are contiguous. Keep any partial frame past the beat.
    if (!pause && progress.length !== total) next(Math.max(0, elapsed - round.duration))
    else if (!pause) pause = 650
  }
  function press(index: number, eventTime = performance.now(), source = '') {
    if (disposed || document.hidden) return
    if (phase === 'intro') {
      if (id === 'track' && index >= 10) {
        trackingFocus = Math.floor((index - 10) / 2)
        const change = adjustTracking(tracking, index)
        Object.assign(tracking, change)
        options.onTrackingChange?.(change)
        host.querySelector('canvas')?.setAttribute('aria-label', introLabel())
        return
      }
      if (id === 'coord' && index >= 10) {
        const side = index >= 12 ? 'right' : 'left'
        hands[side] = Math.max(1, Math.min(3, hands[side] + (index % 2 ? 1 : -1)))
        options.onHandsChange?.({ ...hands })
        updateKeys()
        host.querySelector('canvas')?.setAttribute('aria-label', introLabel())
        return
      }
      if (!muted) fx.voice.unlock()
      options.onStart?.()
      phase = 'countdown'
      clock = 0
      p.zones = []
      if (id === 'coord') {
        next()
        scheduleBeat()
      }
      return
    }
    if (phase !== 'play' || !p.zones.some((z) => z.value === index)) return
    if (id === 'coord') {
      if (clock < beatTime(d, countIn) - round.note!.late) return
      if (source) sources.set(source, index)
      fx.voice.drum(keys[index], round.note?.lanes.length === 2)
    }
    active = true
    // Measure from the frame that draws the cue, including sub-frame input time.
    // Ordinary puzzles continue to use the pausable Phaser clock.
    const t = round.cueAt !== undefined && cueFrame !== undefined ? round.cueAt + eventTime - cueFrame : elapsed
    const check = round.answer(index, t)
    if (check) evaluate(check, index)
  }
  function key(e: KeyboardEvent) {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.repeat ||
      e.target instanceof HTMLButtonElement ||
      e.target instanceof HTMLSelectElement
    )
      return
    const go = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter'
    const arrow = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.code)
    if (phase === 'intro' && id === 'track' && arrow >= 0) {
      e.preventDefault()
      if (arrow >= 2) trackingFocus = (Math.max(0, trackingFocus) + (arrow === 2 ? 3 : 1)) % 4
      else press(10 + 2 * Math.max(0, trackingFocus) + arrow)
      return
    }
    if (phase === 'intro' && id === 'coord') {
      const adjustment = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'].indexOf(e.code)
      if (adjustment >= 0) {
        e.preventDefault()
        press(10 + adjustment)
        return
      }
    }
    if (phase === 'intro' && go) {
      e.preventDefault()
      press(0)
      return
    }
    if (phase !== 'play') return
    if (arrow >= 0 && round.grid) {
      e.preventDefault()
      if (cursor < 0) {
        cursor = 0
        return
      }
      const dest = cursor + [-1, 1, -round.grid, round.grid][arrow]
      if (p.zones.some((z) => z.value === dest)) cursor = dest
      return
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
    let index = go ? Math.max(0, cursor) : digit ? Number(digit[1]) - 1 : -1
    if (id === 'coord') {
      const lane = keys.indexOf(e.code.replace(/^Key/, ''))
      if (lane >= 0) index = lane
      if (arrow === 0) index = hands.left - 1
      if (arrow === 1) index = hands.left
      if (go) return
    }
    if (id === 'switch') {
      if (e.code === 'KeyF' || arrow === 0) index = 0
      if (e.code === 'KeyJ' || arrow === 1) index = 1
    }
    if (index >= 0) {
      e.preventDefault()
      press(index, e.timeStamp, e.code)
    }
  }

  function showIntro() {
    const { x, h, w } = p
    if (id === 'track') trackingIntro(p, tracking, d, trackingFocus)
    else showTitle()
    p.box(x, h * 0.804, 223, 58, teal)
    p.text(t('시작하기  ▶'), x, h * 0.804, 21, ink, 200)
    p.text(t('Enter  /  Space'), x, h * 0.922, 13, '#59708a')
    p.zone(x, h * 0.804, 223, 63, 0)
    say(introLabel())
  }
  function showTitle() {
    const { x, h, w } = p
    const bob = Math.round(Math.sin(clock * 0.003) * 4)
    const rhythm = id === 'coord'
    const y = h * 0.275
    p.fill(0, 0, w, h * 0.35, '#c2ebfd')
    p.fill(0, h * 0.35, w, 4, '#92d6e6')
    p.icon('cloud', w * 0.13, h * 0.23, 99)
    p.icon('cloud', w * 0.86, h * 0.12, 131)
    p.icon('cloud', w * 0.68, h * 0.31, 57)
    if (rhythm) {
      const gap = Math.min(98, (w - 14) / 4)
      for (let i = 0; i < 2; i++) {
        const mid = x + (i ? gap : -gap)
        const count = i ? hands.right : hands.left
        p.box(mid, y, gap * 2 - 9, 98, i ? pink : '#9fddff')
        p.text(t(i ? '오른손' : '왼손'), mid, y - 25, 17)
        p.text(count, mid, y + 15, 24)
        for (const j of [0, 1]) {
          const u = mid + (j ? 1 : -1) * (gap - 30)
          p.box(u, y + 14, 39, 37, count === (j ? 3 : 1) ? '#e4e7e8' : cream)
          p.text(j ? '+' : '−', u, y + 14, 22)
          p.zone(u, y + 14, 46, 48, 10 + 2 * i + j)
        }
      }
    } else {
      p.box(x, y, 112, 112, cream)
      p.icon(icon, x, y + bob, 65)
      p.icon('star', x - 81, y + 15 + bob, 29)
      p.icon('star', x + 80, y - 23 - bob, 22)
    }
    p.box(x, h * 0.08, rhythm ? 270 : 220, 31, '#ffe390', ink, 2)
    const title = t('{area}  ·  Lv. {level}', { area: meta.area, level: fmt(d) })
    p.text(rhythm ? title + '  ·  ' + rhythmBpm(d) + ' BPM' : title, x, h * 0.08, 14, ink, rhythm ? 250 : 200)
    p.text(meta.name, x, h * 0.47, 30)
    p.text(description, x, h * 0.565, 17, ink, w - 29)
    p.text(hint, x, h * 0.635, 15, '#536486')
    if (rhythm)
      p.text('D − / F +    ' + t('양쪽 줄 수를 따로 바꿔 보세요.') + '    J − / K +', x, h * 0.7, 13, '#52627e')
  }
  function drawPlay() {
    const { w, h, x } = p
    const finished = phase === 'result'
    const roundNo = Math.min(total, progress.length + (finished ? 0 : 1))
    p.box(55, 30, 88, 32, cream, ink, 2)
    p.text(fmt(roundNo) + ' / ' + fmt(total), 55, 30, 15)
    const left = 105,
      width = w - 222
    let flash = 0
    let ready = ''
    if (id === 'coord') {
      const beat = beatAt(d, clock)
      const age = clock - beatTime(d, beat)
      if (!reduced && !finished) flash = Math.max(0, 1 - age / 165) * (beat % 4 === 0 ? 1 : 0.6)
      if (beat < countIn && clock < beatTime(d, countIn) - round.note!.late)
        ready = t('준비하세요') + '  ' + fmt(beat + 1)
      const gap = Math.min(width / 4, 52)
      for (let i = 0; i < 4; i++) {
        const cx = x + (i - 1.5) * gap
        const lit = !finished && i === beat % 4
        p.box(cx, 30, gap - 5, 28, lit ? (i ? teal : gold) : '#d5dce8', ink, 2)
        p.text(i + 1, cx, 30, 15)
      }
    } else {
      p.box(left + width / 2, 29, width, 16, '#d5dce8', ink, 0)
      const fraction = Math.max(0, 1 - elapsed / round.duration)
      p.fill(left + 2, 23, (width - 4) * fraction, 12, fraction > 0.25 ? teal : pink)
    }
    // Clear the previous result before the next star can be played.
    const recent =
      round.note && !finished && elapsed < Math.min(280, round.note.at - round.note.late)
        ? progress.at(-1)
        : undefined
    const verdict = report || recent
    const review = finished && report && !report.correct ? round.review : undefined
    const message = review
      ? report!.label + ' · ' + t('황금별 경로')
      : verdict?.label || ready || round.prompt(elapsed)
    const verdictWidth = Math.min(w - 18, 303)
    if (verdict) p.box(x, 82, verdictWidth, 42, verdict.correct ? teal : pink, ink, 2)
    p.text(message, x, 82, 21, ink, verdict ? verdictWidth - 18 : w - 26)
    say(t('{round}번  {message}', { round: fmt(roundNo), message }))
    if (review) review.paint(p, review.duration - pause)
    else round.paint(p, elapsed, finished, flash)
    if (cursor >= 0 && !finished) {
      const z = p.zones.find((z) => z.value === cursor)
      if (z) {
        p.ctx.strokeStyle = '#265be7'
        p.ctx.lineWidth = 4
        p.ctx.strokeRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h)
      }
    }
    fx.paint(p, clock, finished, id === 'coord')
    if (!fx.showingCombo(clock, finished || id === 'coord')) p.text(hint, x, h - 24, 14, '#516780')
  }
  let resizeObserver: ResizeObserver | undefined
  class Training extends Phaser.Scene {
    create() {
      if (disposed) return
      const canvas = this.game.canvas
      const ctx = canvas.getContext('2d')!
      p = new Paint(ctx)
      canvas.style.cssText =
        'display:block;width:100%;height:100%;touch-action:none;user-select:none;cursor:pointer'
      canvas.tabIndex = 0
      canvas.setAttribute('aria-label', introLabel())
      const resize = () => {
        // Cap the backing buffer on high-DPI monitors without shrinking the play area.
        const scale = Math.min(
          2,
          window.devicePixelRatio || 1,
          Math.sqrt(8294400 / (host.clientWidth * host.clientHeight)),
        )
        const w = Math.round(host.clientWidth * scale),
          h = Math.round(host.clientHeight * scale)
        if (w && h && (canvas.width !== w || canvas.height !== h)) this.scale.resize(w, h)
      }
      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(host)
      resize()
      canvas.focus({ preventScroll: true })
      if (options.autoStart) press(0)
      canvas.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button !== 0) return
          e.preventDefault()
          canvas.focus({ preventScroll: true })
          const rect = canvas.getBoundingClientRect()
          const index = p.hit(
            ((e.clientX - rect.left) * p.w) / rect.width,
            ((e.clientY - rect.top) * p.h) / rect.height,
          )
          cursor = -1
          if (index !== undefined) {
            if (
              id === 'coord' &&
              phase === 'play' &&
              e.pointerType === 'mouse' &&
              round.note?.lanes.length === 2 &&
              round.note.lanes.includes(index)
            ) {
              for (const lane of round.note.lanes) press(lane, e.timeStamp)
            } else press(index, e.timeStamp, 'p' + e.pointerId)
          }
        },
        { signal },
      )
      window.addEventListener('keydown', key, { signal })
      if (id === 'coord') {
        window.addEventListener('keyup', (e) => release(e.code), { signal })
        window.addEventListener('pointerup', (e) => release('p' + e.pointerId), { signal })
        window.addEventListener('pointercancel', (e) => release('p' + e.pointerId), { signal })
        window.addEventListener('blur', releaseAll, { signal })
      }
      this.game.events.on(Phaser.Core.Events.POST_RENDER, () => {
        if (disposed || phase === 'end') return
        const zoom = Math.max(1, Math.min(host.clientWidth / 460, host.clientHeight / 610))
        const ratio = Math.min(host.clientWidth / 348, host.clientHeight / 464, zoom)
        if (!ratio) return
        const w = Math.round(host.clientWidth / ratio),
          h = Math.round(host.clientHeight / ratio)
        ctx.save()
        ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
        p.base(w, h)
        if (phase === 'intro') showIntro()
        else if (phase === 'countdown') {
          say(t('준비하세요'))
          p.text(t('준비하세요'), p.x, h * 0.29, 23)
          p.box(p.x, h * 0.49, 116, 116, gold)
          p.text(3 - Math.floor(clock / 550), p.x, h * 0.49, 54)
          p.text(description, p.x, h * 0.73, 18)
          p.text(hint, p.x, h * 0.82, 15)
        } else {
          drawPlay()
          if (phase === 'play' && round.cueAt !== undefined && elapsed >= round.cueAt && cueFrame === undefined)
            cueFrame = performance.now()
        }
        ctx.restore()
      })
    }
    update(_time: number, delta: number) {
      if (disposed || phase === 'end' || document.hidden) return
      const dt = Math.min(100, delta)
      clock += dt
      if (phase === 'countdown' && clock >= 1650) next()
      else if (phase === 'play') {
        if (id === 'coord') scheduleBeat()
        elapsed += dt
        round.tick?.(elapsed)
        if (elapsed >= round.duration)
          evaluate(round.expire?.() ?? { points: 0, correct: false, label: t('시간 종료') })
      } else if (phase === 'result') {
        pause -= dt
        if (pause <= 0) next()
      }
    }
  }
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: host,
    width: host.clientWidth || 348,
    height: host.clientHeight || 464,
    backgroundColor: '#fff9eb',
    banner: false,
    audio: { noAudio: true },
    autoFocus: false,
    input: { mouse: false, touch: false, keyboard: false },
    scene: Training,
  })
  return () => {
    if (disposed) return
    disposed = true
    listeners.abort()
    resizeObserver?.disconnect()
    announce.remove()
    game.destroy(true)
    fx.voice.stop()
  }
}
