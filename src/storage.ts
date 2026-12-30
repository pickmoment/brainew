import { loadState, type GameState } from './progress/index'

// Project sites under the same GitHub Pages account share an origin.
const prefix = location.hostname.endsWith('.github.io') ? new URL('./', location.href).pathname : ''
const key = 'brain-isles-v1'
const activeKey = 'brain-isles-active-player'
const playerKey = (id: string) => (id === '0' ? key : key + '-player-' + id)
export function read(k: string) {
  try {
    return localStorage.getItem(prefix + k)
  } catch {
    return null
  }
}
export function write(value: string, k: string) {
  try {
    localStorage.setItem(prefix + k, value)
    return true
  } catch {
    return false
  }
}
// The original save remains player 0. Each open tab writes only to the player it loaded.
export function currentPlayer() {
  const id = read(activeKey)
  return id && /^[a-f0-9]{32}$/.test(id) && read(playerKey(id)) ? id : '0'
}
export function loadPlayer(id: string) {
  const raw = read(playerKey(id))
  return raw ? loadState(raw) : undefined
}
export function save(s: GameState, id: string) {
  return write(JSON.stringify(s), playerKey(id))
}
export function players(active: string, state: GameState) {
  const ids = ['0']
  const start = prefix + key + '-player-'
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(start) && /^[a-f0-9]{32}$/.test(k.slice(start.length))) ids.push(k.slice(start.length))
    }
  } catch {
    return [{ id: active, state }]
  }
  return ids.flatMap((id) => {
    const data = id === active ? state : loadPlayer(id)
    return data ? [{ id, state: data }] : []
  })
}
export function choosePlayer(id: string) {
  return write(id, activeKey)
}
export function addPlayer(state: GameState) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  return save(state, id) ? id : undefined
}
export function exportSave(state: GameState) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = 'Brain-Isles-' + state.name.replace(/[\\/:*?|]/g, '-') + '-' + state.daily.date + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export async function importSave(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error('size')
  const data = JSON.parse(await file.text())
  if (
    ![1, 2].includes(data?.version) ||
    typeof data.name !== 'string' ||
    !Number.isSafeInteger(data.xp) ||
    !Number.isSafeInteger(data.coins) ||
    !Array.isArray(data.team) ||
    !Array.isArray(data.decor) ||
    !data.inventory ||
    !data.pets ||
    !data.records
  )
    throw Error('format')
  return loadState(data)
}
