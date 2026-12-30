import { ground } from './ground.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { createState, dispatch } from '../src/progress/index.ts'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const browser = await chromium.launch({ channel: 'chromium' })
const p = await browser.newPage({ locale: 'ko', viewport: { width: 1280, height: 820 } })
p.setDefaultTimeout(5000)
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
const click = async (...keys) => {
  for (const key of keys)
    await p
      .locator('[data-action="' + key + '"]')
      .last()
      .click()
}
const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('brain-isles-v1')))
const shot = async (name) => {
  if (process.env.UI_SHOTS) await p.screenshot({ path: 'tests/artifacts/' + name + '.png' })
}
try {
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/')
  await click('explore', 'map')
  assert.equal(await p.locator('.map-cell').count(), 150)
  const checkTools = async () => {
    assert.deepEqual(
      await p.locator('.map-picker button').evaluateAll((buttons) => buttons.map((b) => b.dataset.action)),
      ['brush:gate', 'brush:road', 'brush:home', 'brush:tree', 'brush:pond', 'brush:erase'],
    )
    assert.equal(await p.locator('.map-pad,[data-action="brush:pad"]').count(), 0)
  }
  await checkTools()
  assert.ok(await p.locator('[data-action="defense:custom"]').isDisabled())
  assert.ok(await p.locator('[data-action="sampleMap"]').isDisabled())
  await click('parts', 'part:gate', 'part:road', 'part:home', 'part:pad', 'part:tree', 'part:pond', 'map')
  assert.equal((await save()).coins, 70)
  await click(
    'cell:0',
    'cell:4',
    'brush:home',
    'cell:19',
    'cell:3',
    'cell:18',
    'brush:tree',
    'cell:31',
    'brush:pond',
    'cell:29',
  )
  const draft = (await save()).island.layouts[0]
  assert.deepEqual(draft.path, [0, 1, 2, 3, 4])
  assert.ok(!('pads' in draft))
  assert.deepEqual(draft.trees, [31])
  assert.deepEqual(draft.ponds, [29])
  assert.ok(await p.locator('[data-action="defense:custom"]').isEnabled())
  assert.match(await p.locator('.map-tools small').innerText(), /최대 1개/)
  assert.equal(draft.home, 19)
  await click('size:columns:-1')
  assert.deepEqual((await save()).island.layouts[0], draft)
  await click('size:columns:1')
  assert.deepEqual((await save()).island.layouts[0].trees, [33])
  await click('undoMap', 'brush:erase', 'cell:2')
  assert.equal((await save()).island.layouts[0].home, null)
  await click('undoMap', 'slot:1', 'size:rows:1', 'cell:35', 'slot:2', 'size:columns:1', 'slot:0')
  const maps = (await save()).island
  assert.deepEqual(maps.layouts[0], draft)
  assert.equal(maps.layouts[1].rows, 11)
  assert.deepEqual(maps.layouts[1].path, [35])
  assert.equal(maps.layouts[2].columns, 16)
  // Read a pre-free-placement save, then reuse the formerly marked cell.
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('brain-isles-v1'))
    s.island.layouts[0].pads = [18]
    localStorage.setItem('brain-isles-v1', JSON.stringify(s))
  })
  await p.reload()
  await click('explore', 'map')
  await checkTools()
  assert.equal(await p.locator('[data-action="cell:18"]').innerText(), '')
  await click('brush:erase', 'cell:31', 'brush:tree', 'cell:18')
  assert.deepEqual((await save()).island.layouts[0].trees, [18])
  await click('undoMap', 'undoMap', 'clearMap', 'undoMap')
  assert.deepEqual((await save()).island, maps)
  const trained = dispatch(createState(), {
    type: 'play',
    game: 'memory',
    score: 70,
    accuracy: 0.9,
    difficulty: 1,
  }).state
  await p.evaluate((s) => localStorage.setItem('brain-isles-v1', JSON.stringify(s)), trained)
  await p.reload()
  await click('explore', 'map', 'sampleMap')
  await p.evaluate(() => document.fonts.ready)
  await shot('Map-Editor')
  const original = await save()
  await click('defense:custom')
  await p.locator('.td-field canvas').waitFor()
  assert.equal(await p.locator('.td-pad:visible').count(), 0)
  assert.match(await p.locator('.td-capacity').textContent(), /0\/5/)
  await ground(p, 188, 159, 432, 290)
  await p.locator('[data-td=pad0]').waitFor()
  assert.ok(await p.locator('[data-td=pad0] .td-durability').isVisible())
  await p.waitForTimeout(300)
  await shot('Map-Wave')
  await p.locator('[data-td=bolt]:enabled').waitFor()
  if (await p.locator('.expand').count()) {
    await click('fullscreen')
    await p.waitForFunction(() => !!document.fullscreenElement)
    await click('fullscreen')
    await p.waitForFunction(() => !document.fullscreenElement)
  }
  await click('close')
  assert.deepEqual(await save(), original)
  await click('slot:1')
  for (let i = 0; i < 3; i++) await click('size:columns:1')
  for (let i = 0; i < 2; i++) await click('size:rows:1')
  assert.equal(await p.locator('.map-cell').count(), 216)
  await click('sampleMap', 'slot:2')
  for (let i = 0; i < 9; i++) await click('size:columns:-1')
  for (let i = 0; i < 6; i++) await click('size:rows:-1')
  assert.equal(await p.locator('.map-cell').count(), 24)
  await click('sampleMap', 'slot:0')
  for (const [lang, width, height] of [
    ['en', 310, 600],
    ['ja', 360, 780],
    ['zh-CN', 412, 810],
    ['zh-TW', 720, 354],
    ['ko', 390, 800],
  ]) {
    await p.setViewportSize({ width, height })
    await click('close', 'settings', 'language:' + lang, 'close', 'explore', 'map')
    await p.evaluate(() => document.fonts.ready)
    await checkTools()
    await shot('Map-' + lang)
    const bad = await p.evaluate(() =>
      [...document.querySelectorAll('section,.map-size,.map-slots,.map-tool,.map-controls,.map-sources')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(bad, [], lang + JSON.stringify(bad))
    if (lang !== 'ko') assert.doesNotMatch(await p.locator('#popup').innerText(), /[가-힣]/)
    await click('zoomMap')
    assert.ok(await p.locator('.map-scroll').evaluate((e) => e.scrollWidth > e.clientWidth))
    await click('zoomMap', 'parts')
    if (lang !== 'ko') assert.doesNotMatch(await p.locator('#popup').innerText(), /[가-힣]/)
    await click('map', 'defense:custom')
    await p.locator('.td-field canvas').waitFor()
    assert.deepEqual(await p.locator('dialog').boundingBox(), { x: 0, y: 0, width, height })
    await shot('Map-Defense-' + lang)
    await p.locator('[data-td=zoom]').click()
    assert.ok(await p.locator('.td-viewport').evaluate((e) => e.scrollWidth > e.clientWidth))
    await ground(p, 188, 159, 432, 290)
    await p.locator('[data-td=pad0]').waitFor()
    await p.locator('[data-td=bolt]:enabled').waitFor()
    await p.locator('[data-td=zoom]').click()
    await click('close')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Maps passed: crafting, placement, cropping, undo, three sizes, reload, practice, fullscreen, zoom, five languages.',
  )
} finally {
  await browser.close()
  await server.close()
}
