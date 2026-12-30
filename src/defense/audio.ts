import type { Voice } from '../sound.ts'
import type { Effect } from './battle.ts'

// Seconds of real play time, independent of simulation speed.
const spacing = {
  leaf: 0.105,
  ice: 0.17,
  fire: 0.21,
  arc: 0.14,
  siege: 0.23,
  heal: 0.4,
  guard: 0.28,
  break: 0.25,
  dig: 0.32,
  shatter: 0.22,
  disable: 0.36,
  repair: 0.22,
  build: 0.11,
  leak: 0.26,
  reward: 0.095,
  boss: 0.4,
}

const gems = [523, 587, 659, 784, 880, 1047]

export function combatAudio(voice: Voice) {
  const last: Partial<Record<keyof typeof spacing, number>> = {}
  let budget = 5
  let updated = 0
  let attackAt = -Infinity
  let killAt = -Infinity
  let streak = 0
  let variation = 0

  return (fx: Effect, clock: number) => {
    const kind = fx.type
    if (kind === 'bolt') return
    const boss = kind === 'reward' && fx.big
    const key = boss ? 'boss' : kind
    const attack = kind === 'leaf' || kind === 'ice' || kind === 'fire' || kind === 'arc'
    if (kind === 'reward') {
      // Count even simultaneous kills, but play only one chime for a splash hit.
      streak = clock - killAt > 1.25 ? 1 : streak + 1
      killAt = clock
    }
    if (clock - (last[key] ?? -Infinity) < spacing[key]) return
    if (attack && clock - attackAt < 0.055) return

    // Up to five simultaneous cues, then sixteen per second. Leave room for
    // pickups and important feedback even when several towers fire together.
    budget = Math.min(5, budget + (clock - updated) * 16)
    updated = clock
    const priority = boss || kind === 'leak' || kind === 'build' || kind === 'repair'
    const reserve = priority ? 0 : kind === 'reward' ? 1 : 2
    if (budget < 1 + reserve) return
    budget--
    last[key] = clock

    // Alternate the attack transient slightly without touching the battle RNG.
    let pitch = 1
    if (attack) {
      attackAt = clock
      variation = (variation + 1) % 4
      pitch = 1 + (variation - 1.5) * 0.02 - ((fx.level ?? 1) - 1) * 0.045
    }
    switch (kind) {
      case 'leaf':
        voice.tone(670 * pitch, 0, 0.065, 0.024, 'triangle', 290)
        voice.tone(240, 0.023, 0.085, 0.032, 'sine', 105)
        break
      case 'ice':
        voice.tone(870 * pitch, 0, 0.13, 0.023, 'sine', 880)
        voice.tone(1319, 0.024, 0.16, 0.013, 'sine')
        voice.tone(320, 0.03, 0.072, 0.022, 'triangle', 145)
        break
      case 'fire':
        voice.tone(350 * pitch, 0, 0.1, 0.026, 'triangle', 92)
        voice.tone(168 * pitch, 0.012, 0.26, 0.062, 'sine', 46)
        voice.tone(125, 0.051, 0.14, 0.02, 'triangle', 69)
        break
      case 'arc':
        voice.tone(380 * pitch, 0, 0.047, 0.019, 'triangle', 990)
        voice.tone(790 * pitch, 0.022, 0.095, 0.023, 'triangle', 140)
        break
      case 'reward': {
        const note = boss ? 1047 : gems[(streak - 1) % gems.length]
        voice.tone(note / 2, 0, 0.085, 0.022, 'triangle', note)
        voice.tone(note, 0.024, 0.195, 0.033, 'sine')
        if (boss || streak % 3 === 0) voice.tone(note * 1.5, 0.069, 0.19, 0.016, 'sine')
        if (boss) voice.tone(392, 0, 0.35, 0.042, 'triangle')
        break
      }
      case 'build':
        voice.tone(175, 0, 0.13, 0.05, 'sine', 81)
        voice.tone(392, 0.018, 0.15, 0.034)
        voice.tone((fx.level ?? 1) > 1 ? 784 : 587, 0.07, 0.21, 0.032)
        break
      case 'leak':
        voice.tone(294, 0, 0.2, 0.048, 'triangle', 185)
        voice.tone(147, 0.093, 0.29, 0.052, 'sine', 73)
        break
      case 'siege':
        voice.tone(230, 0, 0.14, 0.035, 'triangle', 80)
        voice.tone(107, 0.027, 0.25, 0.05, 'sine', 55)
        break
      case 'heal':
        voice.tone(330, 0, 0.27, 0.026, 'sine', 392)
        voice.tone(494, 0.065, 0.25, 0.018, 'sine', 523)
        break
      case 'guard':
        voice.tone(196, 0, 0.14, 0.035, 'triangle', 174)
        voice.tone(523, 0.009, 0.17, 0.017, 'sine')
        break
      case 'break':
        voice.tone(312, 0, 0.095, 0.034, 'triangle', 102)
        voice.tone(208, 0.047, 0.16, 0.029, 'triangle', 61)
        voice.tone(98, 0.095, 0.22, 0.043, 'sine', 44)
        break
      case 'dig':
        voice.tone(110, 0, 0.13, 0.033, 'triangle', 75)
        voice.tone(125, 0.075, 0.17, 0.035, 'triangle', 62)
        break
      case 'shatter':
        voice.tone(987, 0, 0.105, 0.02, 'sine', 627)
        voice.tone(740, 0.033, 0.12, 0.017, 'triangle', 337)
        voice.tone(1175, 0.066, 0.16, 0.012, 'sine', 587)
        break
      case 'disable':
        voice.tone(440, 0, 0.1, 0.03, 'triangle', 294)
        voice.tone(220, 0.082, 0.24, 0.032, 'triangle', 98)
        break
      case 'repair':
        voice.tone(247, 0, 0.09, 0.032, 'triangle', 330)
        voice.tone(392, 0.052, 0.14, 0.032)
        voice.tone(659, 0.108, 0.2, 0.029, 'sine')
        break
    }
    if (attack && fx.big) voice.tone(392, 0.03, 0.13, 0.03, 'triangle', 147)
  }
}
