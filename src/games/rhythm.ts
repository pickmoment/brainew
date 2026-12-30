import { t } from '../i18n.ts'
import type { Round } from './challenges.ts'
import { gold, ink, pink, sky, teal } from './paint.ts'

export type Hands = { left: number; right: number }
export function defaultHands(level: number, mirror: boolean): Hands {
  const left = Math.ceil(level / 2),
    right = Math.floor(level / 2) + 1
  return mirror ? { left: right, right: left } : { left, right }
}
export function laneKeys({ left, right }: Hands) {
  return ('SDF'.slice(3 - left) + 'JKL'.slice(0, right)).split('')
}
type Beat = { lanes: number[]; hold: number; spacing: number }
// Two hands trade the lead every eight beats. Colour and key positions stay fixed
// for a song. Spacing changes the beat pattern without changing scroll velocity.
export function chart(level: number, seed: number[], hands: Hands): Beat[] {
  const { left, right } = hands
  const base = 1130 - 78 * level
  // L marks the lead hand, R the other hand, B a chord. When lane
  // counts differ, give the wider hand two of the three lead phrases.
  const lead = left === right ? seed[0] : Number(right > left)
  const phrases = [
    ['LRLLRLLR', 'LLRLRLRL', 'LRLRLLRL'],
    ['LLRLLRLR', 'LRLLLRLR', 'LLRLRLLR'],
    ['LLRBLRLB', 'LRBLLBLR', 'LBLLRRBL'],
    ['LRLBLRLB', 'BLLRLLRB', 'LLBRLRBL'],
    ['LLBRLLBB', 'LRBLLBLB', 'BLBLRLLB'],
  ][level - 1]
  const visits = [0, 0]
  return seed.map((_, i) => {
    const section = Math.floor(i / 8)
    const mirror = (section + lead) % 2
    const pattern = phrases[(seed[5 + section] + section) % phrases.length]
    const side = pattern[i % 8]
    const lanes: number[] = []
    for (const hand of [0, 1]) {
      if (side !== 'B' && (side === 'R' ? 1 : 0) !== (hand ^ mirror)) continue
      const count = hand ? right : left
      const j = visits[hand]++
      const direction = seed[8 + 2 * section + hand] ? 1 : -1
      const position = (count + direction * (j % count) + seed[2 + section] + section) % count
      lanes.push(hand ? left + position : left - 1 - position)
    }
    const hold = level >= 4 && lanes.length === 1 && i % 8 === (level === 5 ? 3 : 5) ? 540 : 0
    const swing = level >= 2 ? [0, 1, -1, 0, 0, -1, 1, 0][i % 8] * Math.min(128, level * 30) : 0
    return { lanes, hold, spacing: base + swing + hold }
  })
}
export function rhythmRound(
  level: number,
  index: number,
  hands: Hands,
  song: Beat[],
  pulse: ((i: number, kind: boolean | 'step') => void) | undefined,
  beep: (note: number) => void,
): Round {
  const keys = laneKeys(hands)
  const beat = song[index]
  const travel = 830 - 54 * level,
    late = 300 - 24 * level
  const at = index ? song[index - 1].spacing - late - song[index - 1].hold : 1480
  const end = at + beat.hold
  const down = new Set<number>()
  let first = -1,
    last = -1,
    perfect = true,
    signalled = false
  let verdict: ReturnType<NonNullable<Round['expire']>> | undefined
  const finish = (i: number, correct: boolean, label: string) => {
    if (verdict) return
    verdict = { points: correct ? (perfect ? 100 : 83) : 0, correct, label: t(label) }
    pulse?.(i, correct)
    return undefined
  }
  const win = (i: number) => finish(i, true, perfect ? '완벽해요!' : '좋아요!')
  const chord = beat.lanes.length === 2
  const complete = (time: number) => {
    if (!verdict && beat.hold && down.size && time >= end) win(beat.lanes[0])
  }
  return {
    duration: end + late,
    note: { lanes: beat.lanes, at, hold: beat.hold, late, travel },
    prompt: () =>
      verdict?.label ??
      t(
        beat.hold
          ? down.size
            ? '끝까지 유지!'
            : '꼬리가 있는 별은 길게'
          : chord
            ? '연결된 별은 양손으로!'
            : '별이 선에 닿을 때 눌러요',
      ),
    paint: (p, time) => {
      const count = keys.length,
        w = Math.min((p.w - 24) / count, count === 2 ? 174 : 121),
        h = p.room
      const line = p.y + h * 0.21,
        start = p.x - (count * w) / 2,
        top = p.y - h * 0.5
      const x = (lane: number) => start + (lane + 0.5) * w
      p.box(p.x, p.y, count * w + 4, h, '#253357')
      for (let i = 0; i < count; i++) {
        const cx = x(i),
          left = i < hands.left
        const active = down.has(i) && (!verdict || time - last < 230)
        const tone = left ? sky : pink
        p.fill(
          cx - w / 2 + 2,
          top + 4,
          w - 4,
          h * 0.73,
          active ? (left ? '#457ec4' : '#ae477c') : left ? '#324d7c' : '#5a3c68',
        )
        for (let j = 0; j < 4; j++) p.fill(cx - w / 2 + 4, top + h * (0.09 + 0.15 * j), w - 8, 1, '#ffffff28')
        p.fill(cx - w / 2 + 2, line - 4, w - 4, 8, active ? teal : gold)
        p.box(cx, p.y + h * 0.37, w - 7, h * 0.19, active ? (verdict?.correct === false ? pink : teal) : tone)
        p.text(keys[i], cx, p.y + h * 0.37, 22, ink, w - 10)
        p.zone(cx, p.y, w, h, i)
      }
      p.fill(start + hands.left * w - 2, top + 4, 4, h - 8, '#ffe5a5')
      let offset = at - time
      for (let j = index; j < Math.min(index + 4, song.length); j++) {
        const item = song[j],
          y = line - (h * 0.31 * offset) / travel
        offset += item.spacing
        if (y < top + 16 || (j === index && (verdict || (item.hold && !down.size && time > at + late))))
          continue
        if (item.lanes.length === 2) {
          const [a, b] = item.lanes
          p.fill(x(a), y - 4, x(b) - x(a), 8, '#ff934b')
          p.fill(x(a), y - 2, x(b) - x(a), 4, '#fff5a6')
        }
        for (const lane of item.lanes) {
          const cx = x(lane),
            held = j === index && down.has(lane)
          const cy = held && item.hold ? Math.min(line + (h * 0.31 * Math.max(0, first - at)) / travel, y) : y
          if (item.hold) {
            const tail = Math.max(top + 6, y - (h * 0.31 * item.hold) / travel)
            p.fill(cx - 8, tail, 16, Math.max(0, cy - tail), held ? '#6bffcd' : '#ff984c')
            p.fill(cx - 3, tail, 6, Math.max(0, cy - tail), '#fff7ad')
            p.fill(cx - 10, tail, 20, 4, '#fffad1')
          }
          if (!held || item.hold) p.icon('star', cx, cy, 41)
        }
      }
    },
    answer: (i, time) => {
      if (verdict || down.has(i) || time < at - travel * 0.62) return
      const diff = Math.abs(time - at)
      last = time
      if (!beat.lanes.includes(i)) return finish(i, false, '다른 줄이에요')
      if (diff > late) return finish(i, false, time < at ? '조금 빨라요' : '놓쳤어요')
      if (first < 0) first = time
      if (chord && time - first > 155) return finish(i, false, '두 별을 함께 눌러요')
      perfect = perfect && diff < late * 0.55
      down.add(i)
      if (down.size === beat.lanes.length && !beat.hold) win(i)
      else pulse?.(i, 'step')
    },
    release: (i, time) => {
      if (!down.has(i) || verdict) return
      if (beat.hold) {
        if (time >= end - 65) win(i)
        else finish(i, false, '조금 더 길게!')
      }
    },
    tick: (time) => {
      if (!signalled && time >= at) {
        signalled = true
        beep([0, 4, 7, 12, 7, 4, 9, 7][index % 8])
      }
      complete(time)
    },
    expire: () =>
      verdict ?? {
        correct: false,
        points: 0,
        label: t(chord && down.size ? '두 별을 함께 눌러요' : '놓쳤어요'),
      },
  }
}
