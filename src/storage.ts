import { loadState, type GameState } from './progress/index'

// Project sites under the same GitHub Pages account share an origin.
const prefix = location.hostname.endsWith('.github.io') ? new URL('./', location.href).pathname : ''
const key = 'brain-isles-v1'
export function read(k = key) {
  try {
    return localStorage.getItem(prefix + k)
  } catch {
    return null
  }
}
export function write(value: string, k = key) {
  try {
    localStorage.setItem(prefix + k, value)
    return true
  } catch {
    return false
  }
}
export function save(s: GameState) {
  return write(JSON.stringify(s))
}
export function exportSave(state: GameState) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = 'Brain-Isles-' + state.daily.date + '.json'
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
