import type { Layout, Part } from './types.ts'

type Parts = Record<Part, number>
export const mapLimits = { minColumns: 6, maxColumns: 18, minRows: 4, maxRows: 12 } as const
const maxCells = mapLimits.maxColumns * mapLimits.maxRows

function validSize(columns: number, rows: number) {
  return (
    Number.isInteger(columns) &&
    columns >= mapLimits.minColumns &&
    columns <= mapLimits.maxColumns &&
    Number.isInteger(rows) &&
    rows >= mapLimits.minRows &&
    rows <= mapLimits.maxRows
  )
}

export function emptyLayout(columns = 15, rows = 10): Layout {
  return { columns, rows, path: [], home: null, trees: [], ponds: [] }
}

export const partNames: Record<Part, string> = {
  gate: '입구',
  road: '길',
  home: '본부',
  pad: '타워 부품',
  tree: '나무',
  pond: '연못',
}

export const partRecipes: Record<Part, { cost: Record<string, number>; coins: number; count: number }> = {
  gate: { cost: { leaf: 1 }, coins: 5, count: 1 },
  road: { cost: { leaf: 1 }, coins: 5, count: 6 },
  home: { cost: { mushroom: 1 }, coins: 5, count: 1 },
  pad: { cost: { mushroom: 1 }, coins: 5, count: 1 },
  tree: { cost: { leaf: 1 }, coins: 5, count: 1 },
  pond: { cost: { shell: 1 }, coins: 5, count: 1 },
}

export const partIds = Object.keys(partNames) as Part[]
export const partLimits: Parts = {
  gate: 1,
  road: maxCells - 1,
  home: 1,
  pad: 12,
  tree: maxCells,
  pond: maxCells,
}
export const starterParts: Parts = { gate: 1, road: 24, home: 1, pad: 5, tree: 4, pond: 2 }

export function usedParts(layout: Layout): Parts {
  return {
    gate: Number(layout.path.length > 0),
    road: Math.max(0, layout.path.length - 1),
    home: Number(layout.home !== null),
    // Tower parts set the battle limit and are never placed in a layout.
    pad: 0,
    tree: layout.trees.length,
    pond: layout.ponds.length,
  }
}

function adjacent(a: number, b: number, columns: number) {
  return (
    Math.abs((a % columns) - (b % columns)) + Math.abs(Math.floor(a / columns) - Math.floor(b / columns)) === 1
  )
}

// A saved draft may be empty, but each placed tile must already be legal.
export function validLayout(raw: unknown, parts: Parts): raw is Layout {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const layout = raw as Layout
  const { columns, rows, path, home, trees, ponds } = layout
  if (!validSize(columns, rows)) return false
  const cells = columns * rows
  const groups = [path, trees, ponds]
  if (groups.some((group) => !Array.isArray(group) || group.length > cells)) return false
  const occupied = new Set<number>()
  for (const group of groups) {
    for (const cell of group) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= cells || occupied.has(cell)) return false
      occupied.add(cell)
    }
  }
  for (let i = 1; i < path.length; i++) {
    if (!adjacent(path[i - 1], path[i], columns)) return false
  }
  if (
    home !== null &&
    (!Number.isInteger(home) ||
      home < 0 ||
      home >= cells ||
      occupied.has(home) ||
      !path.length ||
      !adjacent(path[path.length - 1], home, columns))
  )
    return false
  const used = usedParts(layout)
  return partIds.every(
    (id) => Number.isInteger(parts[id]) && used[id] <= parts[id] && used[id] <= partLimits[id],
  )
}

export function playable(layout: Layout, capacity = partLimits.pad) {
  return (
    validLayout(layout, partLimits) &&
    layout.path.length >= 2 &&
    layout.home !== null &&
    capacity > 0 &&
    layout.path.length + 1 + layout.trees.length + layout.ponds.length < layout.columns * layout.rows
  )
}

// Old saves may include pad coordinates. Drop only those markers on load,
// keeping the inventory (island.parts.pad) independent of the board.
export function copyLayout({ columns, rows, path, home, trees, ponds }: Layout): Layout {
  return { columns, rows, path: [...path], home, trees: [...trees], ponds: [...ponds] }
}

// Preserve each tile's position from the top left. Reject a shrink that would crop even one tile.
export function resizeLayout(layout: Layout, columns: number, rows: number): Layout | undefined {
  if (!validSize(columns, rows) || !validLayout(layout, partLimits)) return undefined
  const { path, home, trees, ponds } = layout
  const fits = (cell: number) => cell % layout.columns < columns && Math.floor(cell / layout.columns) < rows
  if ((home !== null && !fits(home)) || ![path, trees, ponds].every((group) => group.every(fits)))
    return undefined
  const move = (cell: number) => Math.floor(cell / layout.columns) * columns + (cell % layout.columns)
  return {
    columns,
    rows,
    path: path.map(move),
    home: home === null ? null : move(home),
    trees: trees.map(move),
    ponds: ponds.map(move),
  }
}
