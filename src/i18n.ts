import ui from './locales/ui.ts'
import progress from './locales/progress.ts'
import coreTraining from './locales/training.ts'
import rhythm from './locales/rhythm.ts'
const training = { ...coreTraining, ...rhythm }
import defense from './locales/defense.ts'

export const languages = {
  ko: '한국어',
  en: 'English',
  ja: '日本語',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
} as const
export type Language = keyof typeof languages
export const codes = Object.keys(languages) as Language[]
export const dictionaries = { ui, progress, training, defense }
const catalog: Record<string, readonly string[]> = { ...progress, ...training, ...defense, ...ui }
export function detectLanguage(preferences: readonly string[]): Language {
  for (const code of preferences) {
    const tag = code.toLowerCase().replaceAll('_', '-')
    const base = tag.split('-')[0]
    if (base === 'zh') return /-(hant|tw|mo|hk)\b/.test(tag) ? 'zh-TW' : 'zh-CN'
    if (base === 'ko' || base === 'ja' || base === 'en') return base
  }
  return 'en'
}
let language: Language = 'ko',
  column = -1
let numbers = new Intl.NumberFormat(language)
export const locale = () => language
export const fmt = (n: number) => numbers.format(n)
export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.hasOwn(languages, value)
export function t(ko: string, vars?: Record<string, string | number>): string {
  const row = catalog[ko]
  const text = column < 0 ? ko : row?.[column] || row?.[0] || ko
  return vars ? text.replace(/\{(\w+)\}/g, (raw, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : raw)) : text
}
const families = {
  ko: 'Pretendard Variable',
  en: 'Inter',
  ja: 'Noto Sans JP Variable',
  'zh-CN': 'Noto Sans SC Variable',
  'zh-TW': 'Noto Sans TC Variable',
}
const stacks = new Map<Language, string>()
export function fontFamily(code: Language = language) {
  const cached = stacks.get(code)
  if (cached) return cached
  const stack =
    [
      'Inter',
      families[code],
      'Pretendard Variable',
      'Noto Sans JP Variable',
      'Noto Sans SC Variable',
      'Noto Sans TC Variable',
    ]
      .filter((v, i, a) => a.indexOf(v) === i)
      .map((f) => '"' + f + '"')
      .join(', ') + ', sans-serif'
  stacks.set(code, stack)
  return stack
}
export function setLanguage(code: Language) {
  language = code
  column = codes.indexOf(code) - 1
  numbers = new Intl.NumberFormat(code)
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code
    document.documentElement.style.setProperty('--ui-font', fontFamily())
    document.title = t('Brain Isles · 구름섬 모험단')
  }
}
// Canvas text cannot wait for unicode-range font segments by itself.
export async function readyForCanvas(mode: 'training' | 'defense') {
  const sample =
    '0123456789 ' +
    Object.keys(dictionaries[mode])
      .map((k) => t(k))
      .join('')
  const chars = [...new Set(sample)].join('')
  await Promise.allSettled(
    [400, 700].map((weight) => document.fonts.load(weight + ' 16px "' + families[language] + '"', chars)),
  )
  await document.fonts.ready
}
