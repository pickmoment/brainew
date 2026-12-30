import type { GameState, Layout, Part } from './progress/types'
import {
  available,
  ITEMS,
  copyLayout,
  emptyLayout,
  mapLimits,
  partIds,
  partNames,
  partRecipes,
  partLimits,
  playable,
  validLayout,
  usedParts,
} from './progress/index'
import { t } from './i18n'
import { art, btn, cash, card } from './ui'
import type { Panel } from './panels'
import './map-editor.css'

type Tile = Exclude<Part, 'pad'>
const tiles = partIds.filter((id): id is Tile => id !== 'pad')
export type Tool = Tile | 'erase' | null
type Parts = GameState['island']['parts']
const objects = { tree: 'trees', pond: 'ponds' } as const
function preset({ columns, rows }: Layout): Layout {
  const large = columns >= 13 && rows >= 8
  const pattern = large
    ? {
        width: 15,
        height: 10,
        path: [
          16, 17, 18, 19, 34, 49, 64, 79, 94, 109, 124, 125, 126, 127, 112, 97, 82, 67, 52, 37, 38, 39, 40, 55,
          70,
        ],
        home: 85,
        trees: [27, 91, 118, 117],
        ponds: [121, 122],
      }
    : {
        width: 6,
        height: 4,
        path: [0, 1, 7, 13, 14, 15, 9, 10],
        home: 11,
        trees: [4, 20],
        ponds: [18],
      }
  const move = (i: number) =>
    (Math.floor(i / pattern.width) + Math.floor((rows - pattern.height) / 2)) * columns +
    (i % pattern.width) +
    Math.floor((columns - pattern.width) / 2)
  return {
    columns,
    rows,
    path: pattern.path.map(move),
    home: move(pattern.home),
    trees: pattern.trees.map(move),
    ponds: pattern.ponds.map(move),
  }
}
function piece(l: Layout, cell: number): Tile | undefined {
  if (l.path[0] === cell) return 'gate'
  if (l.path.includes(cell)) return 'road'
  if (l.home === cell) return 'home'
  if (l.trees.includes(cell)) return 'tree'
  if (l.ponds.includes(cell)) return 'pond'
}
export function nextTool(l: Layout): Tool {
  return !l.path.length ? 'gate' : l.home !== null ? null : 'road'
}
export function editLayout(
  layout: Layout,
  parts: Parts,
  command: 'cell' | 'sampleMap' | 'clearMap',
  tool: Tool,
  cell: number,
): Layout | undefined {
  const { columns, rows } = layout
  if (command === 'clearMap') return emptyLayout(columns, rows)
  if (command === 'sampleMap') {
    const sample = preset(layout)
    return validLayout(sample, parts) ? sample : undefined
  }
  if (!tool) return
  const l = copyLayout(layout)
  const existing = piece(l, cell)
  if (tool === 'erase') {
    if (!existing) return
    if (existing === 'home') l.home = null
    else if (existing === 'gate' || existing === 'road') {
      // Removing a link also returns the disconnected tail to stock.
      l.path.splice(l.path.indexOf(cell))
      l.home = null
    } else {
      const group = l[objects[existing]]
      group.splice(group.indexOf(cell), 1)
    }
  } else if (existing) return
  else if (tool === 'gate') {
    if (l.path.length) return
    l.path.push(cell)
  } else if (tool === 'road') {
    const last = l.path.at(-1)
    if (
      last === undefined ||
      l.home !== null ||
      cell === last ||
      cell < 0 ||
      cell >= columns * rows ||
      !Number.isInteger(cell)
    )
      return
    const vertical = last % columns === cell % columns
    if (!vertical && Math.floor(last / columns) !== Math.floor(cell / columns)) return
    const stride = (vertical ? columns : 1) * Math.sign(cell - last)
    for (let i = last + stride; i !== cell; i += stride) l.path.push(i)
    l.path.push(cell)
  } else if (tool === 'home') {
    if (l.path.length < 2 || l.home !== null) return
    l.home = cell
  } else l[objects[tool]].push(cell)
  if (validLayout(l, parts)) return l
}

const icons: Record<Part, string> = {
  gate: 'flag',
  road: 'pin',
  home: 'cottage',
  pad: 'shield',
  tree: 'oak',
  pond: 'shell',
}
function tile(id: Tile) {
  if (id === 'pond' || id === 'gate' || id === 'road')
    return '<i class="map-' + id + '">' + (id === 'gate' ? '»' : '') + '</i>'
  return art(icons[id], 36)
}
function board(l: Layout, parts: Parts, tool: Tool) {
  const { columns, rows } = l
  const route = l.home === null ? l.path : [...l.path, l.home]
  const points = route
    .map((i) => (i % columns) * 100 + 50 + ',' + (Math.floor(i / columns) * 100 + 50))
    .join(' ')
  const line = points
    ? '<svg viewBox="0 0 ' +
      columns * 100 +
      ' ' +
      rows * 100 +
      '" aria-hidden="true">' +
      ['#659e3e', '#b07548', '#fff0aa', '#ffc968']
        .map(
          (c, i) =>
            '<polyline points="' +
            points +
            '" fill="none" stroke="' +
            c +
            '" stroke-width="' +
            (78 - 7 * i) +
            '" stroke-linecap="round" stroke-linejoin="round"/>',
        )
        .join('') +
      '</svg>'
    : ''
  return (
    '<div class="map-board" style="--cols:' +
    columns +
    ';--rows:' +
    rows +
    '">' +
    line +
    Array.from({ length: columns * rows }, (_, i) => {
      const id = piece(l, i)
      const allowed = !!editLayout(l, parts, 'cell', tool, i)
      const delta = (route[route.indexOf(i) + 1] ?? i) - i
      const angle = delta === columns ? 90 : delta === -columns ? -90 : delta === -1 ? 180 : 0
      const symbol =
        id === 'road' || id === 'gate'
          ? '<span style="rotate:' +
            angle +
            'deg">' +
            (id === 'gate' ? tile(id) : delta ? '›' : '•') +
            '</span>'
          : id
            ? tile(id)
            : ''
      return btn(
        'cell:' + i,
        symbol,
        'map-cell' + (allowed ? ' legal' : '') + (id ? ' occupied' : ''),
        false,
        String.fromCharCode(65 + (i % columns)) +
          (1 + Math.floor(i / columns)) +
          ' · ' +
          t(id ? partNames[id] : '빈칸'),
      )
    }).join('') +
    '</div>'
  )
}
export function mapPanel(s: GameState, tool: Tool, canUndo: boolean, zoom: boolean): Panel {
  const { layouts, current, parts } = s.island
  const l = layouts[current]
  const { columns, rows } = l
  const sample = preset(l)
  const dimension = (axis: 'columns' | 'rows', label: string, min: number, max: number) => {
    const count = l[axis]
    return (
      '<div><span>' +
      label +
      '</span>' +
      btn('size:' + axis + ':-1', '−', 'number', count === min, label + ' −') +
      '<b>' +
      count +
      '</b>' +
      btn('size:' + axis + ':1', '+', 'number', count === max, label + ' +') +
      '</div>'
    )
  }
  const tabs = layouts
    .map((map, i) =>
      btn(
        'slot:' + i,
        t('맵 {n}', { n: i + 1 }) + '<small>' + map.columns + '×' + map.rows + '</small>',
        'action' + (current === i ? ' selected' : ''),
      ),
    )
    .join('')
  const used = usedParts(l)
  const ready = playable(l, parts.pad)
  const empty = tiles.every((id) => !used[id])
  const needTraining = !parts.gate || !parts.home || !parts.road || !parts.pad
  const directions: Record<NonNullable<Tool>, string> = {
    gate: '입구를 놓고 적이 이동할 길을 이으세요.',
    road: '가로·세로로 길을 잇고 끝에 본부를 놓으세요.',
    home: '길 끝에 맞닿은 칸에 본부를 놓으세요.',
    tree: '빈칸에 나무를 심어 보세요.',
    pond: '빈칸에 연못을 놓아 보세요.',
    erase: '길을 지우면 그 뒤의 길과 본부도 회수돼요.',
  }
  function hint() {
    if (needTraining && empty) return t('첫 훈련으로 기본 부품 세트를 받거나 직접 제작하세요.')
    if (!tool) return t('꾸미려면 나무나 연못을 선택하세요.')
    if (tool === 'erase' || used[tool] < parts[tool]) return t(directions[tool])
    if (tool === 'road' && l.path.length >= 2 && l.home === null) return t(directions.home)
    return t('남은 부품이 없어요. 회수하거나 제작하세요.')
  }
  const picker = tiles
    .map((id) =>
      btn(
        'brush:' + id,
        tile(id) +
          '<span>' +
          t(partNames[id]) +
          '<b>' +
          (parts[id] - used[id]) +
          ' / ' +
          parts[id] +
          '</b></span>',
        'action map-tool' + (tool === id ? ' selected' : ''),
        false,
        t(partNames[id]) + ' ' + (parts[id] - used[id]) + '/' + parts[id],
      ),
    )
    .join('')
  return {
    title: t('나만의 맵'),
    icon: 'hammer',
    back: 'explore',
    wide: true,
    content:
      '<div class="map-slots">' +
      tabs +
      '</div><div class="map-work"><div class="map-left"><div class="map-size">' +
      dimension('columns', t('가로'), mapLimits.minColumns, mapLimits.maxColumns) +
      dimension('rows', t('세로'), mapLimits.minRows, mapLimits.maxRows) +
      btn('zoomMap', t(zoom ? '축소' : '확대'), 'action' + (zoom ? ' selected' : '')) +
      '</div><div class="map-scroll' +
      (zoom ? ' zoomed' : '') +
      '">' +
      board(l, parts, tool) +
      '</div>' +
      '<div class="map-controls">' +
      btn('undoMap', '↶ ' + t('되돌리기'), 'action', !canUndo) +
      (empty
        ? btn('sampleMap', t('예시 배치'), 'action', !validLayout(sample, parts))
        : btn('clearMap', t('전체 회수'), 'action')) +
      '</div></div><div class="map-tools">' +
      '<div class="map-caption"><b>' +
      t('남은 수 / 보유 수') +
      '</b><span>✓ ' +
      t('자동 저장') +
      '</span></div>' +
      '<div class="map-picker">' +
      picker +
      btn(
        'brush:erase',
        art('hammer', 30) + t('부품 회수'),
        'action map-tool' + (tool === 'erase' ? ' selected' : ''),
        empty,
      ) +
      '</div>' +
      '<p class="map-tip" role="status">' +
      hint() +
      '</p>' +
      '<div class="map-sources">' +
      btn('games', art('pad', 24) + t('두뇌 훈련'), 'action') +
      btn('parts', art('hammer', 24) + t('부품 제작'), 'action') +
      '</div>' +
      btn('defense:custom', art('shield', 28) + t('연습 전투'), 'action primary', !ready) +
      '<small>' +
      (ready
        ? t('전투 중 빈칸에 타워를 최대 {n}개까지 지을 수 있어요.', { n: parts.pad }) +
          '<br>' +
          t('연습 전투는 지역 기록과 보상에 영향을 주지 않아요.')
        : l.home === null
          ? t('입구 → 길 → 본부를 연결하세요.')
          : !parts.pad
            ? t('훈련이나 제작으로 타워 부품을 얻으세요.')
            : t('타워를 지을 빈칸을 하나 이상 남겨 두세요.')) +
      '</small></div></div>',
  }
}

export function partsPanel(s: GameState): Panel {
  return {
    title: t('부품 제작'),
    icon: 'hammer',
    back: 'map',
    content:
      '<div class="spread">' +
      btn('map', art('flag', 24) + t('나만의 맵'), 'action selected') +
      cash(s.coins) +
      '</div><p class="hint">' +
      t('첫 훈련은 기본 세트, 이후에는 무작위 부품 1개를 받아요.') +
      '</p>' +
      partIds
        .map((id) => {
          const recipe = partRecipes[id]
          const owned = s.island.parts[id]
          const full = owned + recipe.count > partLimits[id]
          const costs = Object.entries(recipe.cost)
          const ok = s.coins >= recipe.coins && costs.every(([k, n]) => available(s, k) >= n)
          const detail = costs
            .map(([k, n]) => ITEMS.find((x) => x.id === k)!.name + ' ' + available(s, k) + ' / ' + n)
            .join(' · ')
          return card(
            t(partNames[id]) + ' ×' + recipe.count,
            (id === 'pad' ? t('부품 1개당 타워 건설 한도가 1개 늘어요.') + '<br>' : '') +
              t('보유 {n}개', { n: owned }) +
              ' · ' +
              detail,
            icons[id],
            btn(
              'part:' + id,
              full ? t('보유 한도') : art('coin', 20) + recipe.coins + ' ' + t('제작'),
              'action',
              full || !ok,
            ),
          )
        })
        .join('') +
      '<div class="line">' +
      btn('games', art('pad', 26) + t('두뇌 훈련'), 'action primary') +
      '</div>',
  }
}
