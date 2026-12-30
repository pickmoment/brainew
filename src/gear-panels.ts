import { t } from './i18n.ts'
import {
  bonuses,
  decorText,
  effectText,
  gearCatalog,
  isWorn,
  perks,
  recommend,
  rollGear,
  setEffects,
  signature,
  slots,
  statKeys,
  styles,
  teamPower,
  wear,
  RARITIES,
  ITEMS,
  type Build,
  type Item,
  type GameState,
  type Slot,
} from './progress/index'
import { art, btn, tag, meter } from './ui'
import type { Panel } from './panels'
import './gear.css'

const items = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
const row = (content: string) => '<div class="line">' + content + '</div>'
const tip = (text: string) => '<p class="hint">' + text + '</p>'
function copyLink(id: string, picks: ReturnType<typeof recommend>) {
  const index = picks.find((p) => p.id === id)?.index
  return 'item:' + id + (index ? ':' + index : '')
}
function gearBar(s: GameState, picks: ReturnType<typeof recommend> = []) {
  return (
    '<div class="gearbar">' +
    Object.entries(slots)
      .map(([slot, label]) => {
        const id = s.equipped[slot as Slot]
        const item = items[id!]
        return item
          ? btn(
              copyLink(item.id, picks),
              art(item.icon, 33) + '<span>' + label + '<small>' + item.name + '</small></span>',
              'gear-slot r' + item.rarity,
            )
          : '<span class="gear-slot vacant">' + label + '<small>' + t('비어 있음') + '</small></span>'
      })
      .join('') +
    '</div>'
  )
}
export function loadout(s: GameState) {
  const b = bonuses(s)
  return (
    '<div class="outfit"><div class="spread"><b>' +
    t('전투력') +
    ' ' +
    teamPower(s) +
    '</b>' +
    btn('builds', art('bolt', 22) + t('장착 효과 · 추천'), 'action primary') +
    '</div>' +
    gearBar(s) +
    (b.storm
      ? '<small>' +
        t('폭풍의 지배자') +
        ' ' +
        b.storm +
        ' / 5' +
        (b.storm >= 2 ? ' · ' + t('번개 반응 보너스 활성') : '') +
        '</small>'
      : '') +
    '</div>'
  )
}
const affixes = (b: ReturnType<typeof bonuses>) =>
  statKeys
    .filter((k) => b.stats[k])
    .map((k) => tag(effectText(k, b.stats[k])))
    .join('')
const perksList = (keys: (keyof typeof perks)[]) =>
  keys
    .map(
      (k) =>
        '<div class="talent">' +
        art('star', 24) +
        '<span><b>' +
        perks[k][0] +
        '</b><small>' +
        perks[k][1] +
        '</small></span></div>',
    )
    .join('')
function storm(s: GameState, picks: ReturnType<typeof recommend> = []) {
  const amount = bonuses(s).storm
  return (
    '<div class="storm-set"><b>' +
    t('폭풍의 지배자') +
    ' · ' +
    amount +
    ' / 5</b><div class="parts">' +
    gearCatalog
      .filter((i) => i.storm)
      .map((i) => {
        const worn = s.equipped[i.slot!] === i.id
        return btn(
          s.inventory[i.id] ? copyLink(i.id, picks) : 'entry:' + i.id,
          art(i.icon, 37) + '<small>' + slots[i.slot!] + '</small>',
          worn ? 'lit' : '',
          false,
          i.name,
        )
      })
      .join('') +
    '</div>' +
    setEffects
      .map(
        (text, i) =>
          '<div class="threshold ' +
          (amount >= i + 2 ? 'lit' : '') +
          '"><b>' +
          t('{n}세트', { n: i + 2 }) +
          '</b><span>' +
          text +
          '</span></div>',
      )
      .join('') +
    '</div>'
  )
}
export function buildPanel(s: GameState, id: string): Panel {
  const active = Object.hasOwn(styles, id) ? (id as Build) : undefined
  const picks = active ? recommend(s, active) : []
  const preview = { ...s, equipped: { ...s.equipped }, gear: { ...s.gear } }
  for (const p of picks) {
    preview.gear[p.id] = s.gear[p.id].slice()
    wear(preview, p.id, p.index)
  }
  const b = bonuses(preview)
  const menu = Object.entries(styles)
    .map(([key, v]) => btn('builds:' + key, v.name, 'action ' + (key === active ? 'selected' : '')))
    .join('')
  const placed = [...new Set(s.decor)].filter((x): x is string => !!x)
  return {
    title: t('장착 효과 · 추천'),
    icon: 'bolt',
    wide: true,
    back: 'bag',
    content:
      row(btn('builds', t('현재'), 'action ' + (!active ? 'selected' : '')) + menu) +
      '<div class="outfit">' +
      '<div class="spread"><b>' +
      (active ? t('{name} 미리보기', { name: styles[active].name }) : t('현재 조합')) +
      ' · ' +
      t('전투력') +
      ' ' +
      teamPower(preview) +
      '</b>' +
      (active ? btn('build:' + active, t('이 조합 장착'), 'action primary', !picks.length) : '') +
      '</div>' +
      gearBar(preview, picks) +
      '</div>' +
      '<div class="build-grid"><div><h2>' +
      t('적용 효과') +
      '</h2><div class="stacked">' +
      (affixes(b) || tip(t('장비를 착용하거나 소품을 배치해 보세요.'))) +
      '</div>' +
      perksList([...b.unique]) +
      (placed.length
        ? '<h2>' +
          t('섬 소품') +
          '</h2>' +
          placed
            .map(
              (k) =>
                '<div class="talent">' +
                art(items[k].icon, 28) +
                '<small>' +
                items[k].name +
                ' · ' +
                decorText(k) +
                '</small></div>',
            )
            .join('')
        : '') +
      '</div><div>' +
      storm(preview, picks) +
      tip(t('추천은 보유 장비를 부위별로 비교해요. 세트 효과는 미리보기에서 확인하세요.')) +
      btn('craft', t('제작소 열기'), 'action') +
      '</div></div>' +
      tip(
        t(
          '같은 고유 효과와 같은 소품은 한 번만 적용돼요. 위 수치에는 소품과 상시 고유 효과가 포함됩니다. 장비와 탐험 지역의 유리한 속성이 같으면 그 장비의 전투력이 25% 올라요.',
        ),
      ),
  }
}
export function equipment(s: GameState, item: Item, idx: number) {
  const copies = s.gear[item.id],
    copy = copies[idx],
    info = rollGear(item, copy),
    on = isWorn(s, item.id, idx)
  const equipped = s.equipped[item.slot!]
  const other = equipped ? rollGear(items[equipped], s.gear[equipped][0]) : null
  const delta = info.power - (other?.power ?? 0)
  const actionId = item.id + (idx ? ':' + idx : '')
  const page = idx > 0 ? 'item:' + item.id + ':' + (idx - 1) : ''
  const next = idx + 1 < copies.length ? 'item:' + item.id + ':' + (idx + 1) : ''
  const pages =
    copies.length > 1
      ? row(
          btn(page, t('‹ 이전'), 'action', !page) +
            tag(idx + 1 + ' / ' + copies.length) +
            btn(next, t('다음 ›'), 'action', !next),
        )
      : ''
  return (
    pages +
    '<div class="equipment r' +
    item.rarity +
    '"><div class="gear-icon">' +
    art(item.icon, 82) +
    '</div><div><b>' +
    RARITIES[item.rarity] +
    ' · ' +
    t(item.element!) +
    ' · ' +
    slots[item.slot!] +
    '</b>' +
    '<h2>' +
    t('전투력') +
    ' +' +
    info.power +
    ' <small>' +
    (on ? t('장착 중') : (other ? t('교체 시') + ' ' : t('장착 시') + ' ') + (delta >= 0 ? '+' : '') + delta) +
    '</small></h2>' +
    '<small>Lv.' +
    copy.level +
    ' · ' +
    t('품질') +
    ' ' +
    info.quality +
    ' / 100</small>' +
    meter(info.quality, 100) +
    '</div></div>' +
    row(
      btn('equip:' + actionId, on ? t('장착 해제') : equipped ? t('교체') : t('장착'), 'action primary') +
        btn(
          'lock:' + actionId,
          copy.locked ? t('보호 해제') : t('잠금 보호'),
          'action ' + (copy.locked ? 'selected' : ''),
        ) +
        btn('builds', t('효과 보기'), 'action'),
    ) +
    '<div class="traits"><b>' +
    t('랜덤 옵션') +
    '</b><div class="stacked">' +
    (statKeys
      .filter((k) => info.stats[k])
      .map((k) => tag(effectText(k, info.stats[k]!)))
      .join('') || '<small>' + t('추가 옵션 없음') + '</small>') +
    '</div>' +
    perksList(info.unique) +
    '</div>' +
    (other && !on
      ? tip(
          t('현재') +
            ' ' +
            items[equipped!].name +
            ' · ' +
            t('전투력') +
            ' ' +
            other.power +
            ' ' +
            statKeys
              .filter((k) => other.stats[k])
              .map((k) => effectText(k, other.stats[k]!))
              .concat(other.unique.map((k) => perks[k][0]))
              .join(' / '),
        )
      : '') +
    (item.storm ? storm(s) : '') +
    tip(t('장착·보호 중인 장비는 소모되지 않아요. 나머지는 전투력과 품질이 낮은 순서로 사용해요.'))
  )
}
export function summary(item: Item) {
  if (item.kind === 'decor') return decorText(item.id)
  if (!item.slot) return ''
  const intrinsic = signature[item.id]
  return (
    RARITIES[item.rarity] +
    ' · ' +
    t(item.element!) +
    ' · ' +
    slots[item.slot] +
    ' · ' +
    t('옵션 {min}~{max}개', { min: item.rarity - 1, max: item.rarity }) +
    (intrinsic ? ' · ' + perks[intrinsic][0] + (item.rarity === 3 ? ' (50%)' : '') : '') +
    (item.storm ? ' · ' + t('폭풍의 지배자') : '')
  )
}
export function newGearLinks(s: GameState, keys: string[]) {
  return keys
    .filter((k) => items[k].slot)
    .map((k) => {
      const i = s.gear[k].length - 1
      return btn(
        'item:' + k + ':' + i,
        art(items[k].icon, 26) + t('{name} 옵션 ›', { name: items[k].name }),
        'action',
      )
    })
    .join('')
}
