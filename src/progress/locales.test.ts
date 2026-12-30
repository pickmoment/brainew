import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codes, t, setLanguage, detectLanguage, dictionaries } from '../i18n.ts'
import { AREAS, ITEMS, RARITIES, createState, loadState, dispatch, displayName, SPECIES } from './index.ts'
import { games } from '../games/catalog.ts'

test('language detection, script variants and fallback', () => {
  assert.deepEqual(codes, ['ko', 'en', 'ja', 'zh-CN', 'zh-TW'])
  for (const tag of ['zh-Hant', 'zh-TW', 'zh_MO', 'zh-HK']) assert.equal(detectLanguage([tag]), 'zh-TW')
  for (const tag of ['zh-Hans', 'zh-CN', 'zh-SG']) assert.equal(detectLanguage([tag]), 'zh-CN')
  assert.equal(detectLanguage(['es-MX', 'ja-JP']), 'ja')
  assert.equal(detectLanguage(['de-DE']), 'en')
})
test('all translations preserve interpolation fields and match on shared keys', () => {
  const fields = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
  const seen = new Map<string, readonly string[]>()
  for (const dict of Object.values(dictionaries))
    for (const [key, row] of Object.entries(dict) as [string, readonly string[]][]) {
      if (seen.has(key)) assert.deepEqual(row, seen.get(key), key)
      seen.set(key, row)
      assert.equal(row.length, 4, key)
      for (const value of row) {
        assert.ok(value.trim().length > 0 && !/[가-힣]/.test(value), key)
        assert.deepEqual(fields(value), fields(key), key)
      }
    }
})
test('language changes update live catalogs without modifying player data', () => {
  const s = createState()
  const saved = JSON.stringify(s)
  const custom = loadState({ ...s, name: 'Player Ω' })
  try {
    for (const code of codes) {
      setLanguage(code)
      const copy = [
        ...ITEMS.flatMap((i) => [i.name, i.description]),
        ...AREAS.flatMap((a) => [a.name, a.boss, t(a.element)]),
        ...games.flatMap((g) => [g.name, g.area, g.description]),
        ...SPECIES.map((p) => p.name),
        ...RARITIES.slice(1),
        displayName(s),
      ]
      for (const text of copy) assert.equal(/[가-힣]/.test(text), code === 'ko', text)
      assert.equal(displayName(custom), 'Player Ω')
      assert.deepEqual(loadState(saved), s)
    }
  } finally {
    setLanguage('ko')
  }
})
test('defense tracks first wins and repeat loot separately from training and bosses', () => {
  const old = createState()
  const s = loadState({ ...old, defended: undefined, cleared: ['grove'], pendingBoss: 'grove' })
  assert.deepEqual(s.defended, [])
  assert.equal(dispatch(s, { type: 'defend', id: 'spire' }).ok, false)
  const win = dispatch(s, { type: 'defend', id: 'grove' })
  assert.ok(win.ok)
  assert.deepEqual([win.loot?.xp, win.loot?.coins, win.loot?.shards, win.loot?.items.egg], [80, 60, 2, 1])
  const retry = dispatch(loadState(win.state), { type: 'defend', id: 'grove' })
  assert.deepEqual([retry.loot?.xp, retry.loot?.coins], [40, 30])
  assert.deepEqual(retry.state.defended, ['grove'])
  for (const field of ['records', 'pendingBoss', 'history', 'cleared', 'pity', 'daily', 'gear'] as const)
    assert.deepEqual(retry.state[field], s[field])
})
