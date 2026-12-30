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
export const rhythmBpm = (level: number) => 60 + 15 * (level - 1)
// Round absolute positions only, so fractional beat lengths never accumulate drift.
export const beatTime = (level: number, beat: number) => Math.round((60000 * beat) / rhythmBpm(level))
export const beatAt = (level: number, ms: number) =>
  Math.floor(((Math.floor(ms) + 0.5) * rhythmBpm(level)) / 60000)
export const countIn = 4

type Beat = { lanes: number[]; hold: number; spacing: number }
// Two hands trade the lead every eight notes. Advanced phrases leave room for
// a full-beat hold and put selected notes halfway between drum beats.
export function chart(level: number, seed: number[], hands: Hands): Beat[] {
  const { left, right } = hands
  const starts =
    level === 5
      ? [0, 1, 2, 3, 5, 6.5, 7.5, 9, 10]
      : level === 4
        ? [0, 1, 2.5, 4, 5, 6, 8, 9, 10]
        : [0, 1, 2, 3, 4, 5, 6, 7, 8]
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
    const j = i % 8
    const origin = countIn + section * starts[8]
    const start = beatTime(level, origin + starts[j])
    const spacing = beatTime(level, origin + starts[j + 1]) - start
    const hold = starts[j + 1] - starts[j] === 2 ? beatTime(level, origin + starts[j] + 1) - start : 0
    return { lanes, hold, spacing }
  })
}
export function rhythmRound(
  level: number,
  index: number,
  hands: Hands,
  song: Beat[],
  pulse: ((i: number, kind: boolean | 'step') => void) | undefined,
): Round {
  const keys = laneKeys(hands)
  const beat = song[index]
  const travel = 830 - 54 * level,
    late = 300 - 24 * level
  const at = index ? song[index - 1].spacing - late - song[index - 1].hold : beatTime(level, countIn)
  const end = at + beat.hold
  const down = new Set<number>()
  let first = -1,
    last = -1,
    perfect = true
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
    paint: (p, time, _over, flash = 0) => {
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
        if (flash > 0) {
          const alpha = Math.round(220 * flash)
            .toString(16)
            .padStart(2, '0')
          p.fill(cx - w / 2 + 2, line - 8, w - 4, 16, '#fff29b' + alpha)
          p.fill(cx - w / 2 + 2, line - 3, w - 4, 6, '#ffffff' + alpha)
        }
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
    tick: complete,
    expire: () =>
      verdict ?? {
        correct: false,
        points: 0,
        label: t(chord && down.size ? '두 별을 함께 눌러요' : '놓쳤어요'),
      },
  }
}
