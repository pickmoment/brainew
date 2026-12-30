import { t } from '../i18n.ts'
import { ITEMS, localizedList } from './catalog.ts'
import type { GameState, Gear, Item, Slot, Area } from './types.ts'

export const slots: Record<Slot, string> = {
  get weapon() {
    return t('무기')
  },
  get armor() {
    return t('방어구')
  },
  get charm() {
    return t('장신구')
  },
  get boots() {
    return t('장화')
  },
  get cape() {
    return t('망토')
  },
}
export const gearCatalog = ITEMS.filter((i) => i.slot)
const byId = Object.fromEntries(gearCatalog.map((i) => [i.id, i]))
export const labels = {
  get xp() {
    return t('훈련 경험치')
  },
  get coins() {
    return t('훈련 코인')
  },
  get luck() {
    return t('희귀 이상 확률')
  },
  get material() {
    return t('추가 재료 확률')
  },
  get boss() {
    return t('보스 경험치·코인')
  },
  get ally() {
    return t('동료 전투력')
  },
  get train() {
    return t('훈련비 절감')
  },
  get evolve() {
    return t('진화 비용 절감')
  },
  get hard() {
    return t('4~5단계 보상')
  },
  get shard() {
    return t('추가 진화 조각 확률')
  },
}
type Stat = keyof typeof labels
export const statKeys = Object.keys(labels) as Stat[]
const caps: Record<Stat, number> = {
  xp: 100,
  coins: 100,
  luck: 20,
  material: 60,
  boss: 100,
  ally: 80,
  train: 60,
  evolve: 60,
  hard: 100,
  shard: 100,
}
export function effectText(key: Stat, value: number) {
  return labels[key] + ' +' + value + (key === 'luck' || key === 'material' ? t('%p') : '%')
}
export const perks = {
  phoenix: localizedList(['불사조', '10콤보 이상이면 15% 확률로 추가 아이템 1개']),
  tide: localizedList(['밀물', '기억 타일·메아리 기억 완료 시 경험치 +20%']),
  nova: localizedList(['별의 축복', '90점 이상이면 진화 조각 +1']),
  hunt: localizedList(['보물 사냥', '보스 격파 시 추가 아이템 1개']),
  spark: localizedList(['번개 저금통', '5연속 정답마다 코인 +4']),
  dawn: localizedList(['새벽빛', '개인 최고 기록 경신 시 코인 +20']),
  bloom: localizedList(['새싹', '동료 훈련 비용 10% 절감']),
  wind: localizedList(['순풍', '4~5단계에서 코인과 경험치 +25%']),
  chance: localizedList(['행운의 별', '희귀 이상 확률 +4%p']),
  forge: localizedList(['연금술', '추가 재료 확률 +12%p']),
} as const
type Perk = keyof typeof perks
export const signature: Record<string, Perk> = {
  shellShield: 'tide',
  rubySword: 'phoenix',
  moonRing: 'chance',
  sunWand: 'wind',
  crown: 'nova',
  stormBlade: 'spark',
  stormShield: 'hunt',
  stormRing: 'dawn',
  phoenix: 'phoenix',
  aurora: 'tide',
  groveBoots: 'bloom',
}
export const setEffects = localizedList([
  '번개 반응의 훈련 경험치·코인 +15%',
  '5연속 정답마다 코인 +5',
  '100점 달성 시 추가 아이템 1개',
  '섬에 번개 오라 발동 · 뇌전여우 영구 해금',
])
export const decorEffects: Record<string, { key: Stat; value: number }> = {
  flower: { key: 'material', value: 5 },
  flag: { key: 'hard', value: 10 },
  bench: { key: 'coins', value: 6 },
  lantern: { key: 'shard', value: 8 },
  tree: { key: 'xp', value: 5 },
  campfire: { key: 'train', value: 10 },
  tent: { key: 'boss', value: 15 },
  fountain: { key: 'luck', value: 5 },
  statue: { key: 'ally', value: 12 },
}
export function decorText(id: string) {
  if (id === 'windmill') return t('10분마다 코인 +5 · 한 번에 최대 12시간')
  const d = decorEffects[id]
  return effectText(d.key, d.value)
}
// Seeds are stored instead of derived stats. The v2 roll sequence must stay stable.
export function rollGear(item: Item, gear: Gear) {
  let n = gear.seed
  const rand = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
  const pick = <T>(array: T[]) => array.splice(Math.floor(rand() * array.length), 1)[0]
  const quality = 1 + Math.floor(rand() * 100),
    rank = item.rarity
  const count = rank - 1 + Number(rand() >= 0.5)
  const keys = statKeys.slice()
  const stats: Partial<Record<Stat, number>> = {}
  for (let i = 0; i < count; i++) {
    const key = pick(keys)
    const scale = (0.35 + rand() * 0.65) * (0.8 + quality / 250)
    const value = Math.max(1, Math.round((rank * 2 + 4) * scale))
    stats[key] = key === 'luck' ? Math.ceil(value / 3) : value
  }
  const num =
    rank < 3 ? 0 : rank === 3 ? Number(rand() < 0.5) : rank === 4 ? 1 : rank - 4 + Number(rand() >= 0.5)
  const unique: Perk[] = num ? [signature[item.id]] : []
  const extras = (Object.keys(perks) as Perk[]).filter((k) => !unique.includes(k))
  while (unique.length < num) unique.push(pick(extras))
  const power = item.power! + Math.floor((gear.level - 1) / 3) + Math.floor((item.power! * quality) / 400)
  return { quality, stats, unique, power }
}
export function newRoll(level: number, random: number): Gear {
  return { seed: Math.floor(random * 4294967296) >>> 0, level: Math.min(99, level), locked: false }
}
export function isWorn(state: GameState, id: string, index: number) {
  return index === 0 && state.equipped[byId[id].slot!] === id
}
export function freeCopies(s: GameState, id: string) {
  return (s.gear[id] ?? []).filter((g, i) => !g.locked && !isWorn(s, id, i))
}
export function consumeGear(s: GameState, id: string, n: number) {
  const item = byId[id]
  const ranked = freeCopies(s, id).map((gear) => {
    const r = rollGear(item, gear)
    return { gear, value: r.power * 1000 + r.quality }
  })
  const remove = new Set(
    ranked
      .sort((a, b) => a.value - b.value)
      .slice(0, n)
      .map((x) => x.gear),
  )
  s.gear[id] = s.gear[id].filter((g) => !remove.has(g))
  if (!s.gear[id].length) delete s.gear[id]
}
export function wear(s: GameState, id: string, index: number) {
  const list = s.gear[id]
  // Keep the equipped copy first. Other copies keep their order across save/load.
  list.unshift(...list.splice(index, 1))
  s.equipped[byId[id].slot!] = id
}
export function setCount(s: GameState) {
  return Object.values(s.equipped).filter((id) => byId[id]?.storm).length
}
export function bonuses(s: GameState, area?: Area) {
  const stats = Object.fromEntries(statKeys.map((k) => [k, 0])) as Record<Stat, number>
  const unique = new Set<Perk>()
  let power = 0
  for (const id of Object.values(s.equipped)) {
    const item = byId[id],
      copy = s.gear[id]?.[0]
    if (!item || !copy) continue
    const roll = rollGear(item, copy)
    power += roll.power + (area?.element === item.element ? Math.ceil(roll.power * 0.25) : 0)
    for (const k of statKeys) stats[k] += roll.stats[k] ?? 0
    for (const k of roll.unique) unique.add(k)
  }
  for (const id of new Set(s.decor)) {
    const d = id && decorEffects[id]
    if (d) stats[d.key] += d.value
  }
  if (unique.has('chance')) stats.luck += 4
  if (unique.has('bloom')) stats.train += 10
  if (unique.has('wind')) stats.hard += 25
  if (unique.has('forge')) stats.material += 12
  for (const k of statKeys) stats[k] = Math.min(caps[k], stats[k])
  return { stats, unique, power, storm: setCount(s) }
}

export const styles = {
  luck: {
    get name() {
      return t('행운형')
    },
    keys: ['luck'],
    perks: ['chance', 'phoenix'],
  },
  growth: {
    get name() {
      return t('성장형')
    },
    keys: ['xp'],
    perks: ['tide'],
  },
  wealth: {
    get name() {
      return t('재화형')
    },
    keys: ['coins', 'material'],
    perks: ['forge', 'dawn', 'spark'],
  },
  adventure: {
    get name() {
      return t('탐험형')
    },
    keys: ['boss', 'ally'],
    perks: ['hunt'],
  },
  companions: {
    get name() {
      return t('육성형')
    },
    keys: ['train', 'shard', 'evolve'],
    perks: ['nova', 'bloom'],
  },
  challenge: {
    get name() {
      return t('도전형')
    },
    keys: ['hard'],
    perks: ['wind', 'phoenix'],
  },
} satisfies Record<string, { name: string; keys: Stat[]; perks: Perk[] }>
export type Build = keyof typeof styles
export function recommend(s: GameState, style: Build) {
  const profile: { keys: Stat[]; perks: Perk[] } = styles[style]
  const picks: Partial<Record<Slot, { id: string; index: number; value: number }>> = {}
  for (const item of gearCatalog) {
    const slot = item.slot!
    s.gear[item.id]?.forEach((gear, index) => {
      const r = rollGear(item, gear)
      const value =
        profile.keys.reduce((n, k) => n + (r.stats[k] ?? 0), 0) * 10 +
        r.unique.filter((k) => profile.perks.includes(k)).length * 100 +
        r.power * (style === 'adventure' ? 5 : 1)
      if (!picks[slot] || value > picks[slot]!.value) picks[slot] = { id: item.id, index, value }
    })
  }
  return Object.values(picks)
}
