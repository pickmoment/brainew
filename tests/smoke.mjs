import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
let browser
try {
  browser = await chromium.launch({ channel: 'chromium' })
  const p = await browser.newPage({ locale: 'ko-KR', viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url())
  })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  const locate = (action) =>
    p
      .locator((action === 'close' || action === 'replace' ? '#popup ' : '') + '[data-action="' + action + '"]')
      .last()
  const click = async (...actions) => {
    for (const a of actions) await locate(a).click()
  }
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('brain-isles-v1')))
  const close = () => click('close')
  await p.goto(url)
  await locate('games').waitFor()
  assert.equal(
    await p.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('phaser-'))),
    false,
  )
  await click('bag', 'item:sword', 'equip:sword')
  assert.equal((await saved()).equipped.weapon, 'sword')
  await close()
  await click('craft', 'make:wand')
  assert.equal((await saved()).inventory.wand, 1)
  await close()
  await click('pets', 'hatch')
  assert.equal((await saved()).team.length, 2)
  await close()
  await click('pets', 'pet:fox', 'train:fox')
  assert.equal((await saved()).pets.fox.level, 2)
  await close()
  await click('decor', 'place:bench', 'put:0')
  assert.equal((await saved()).decor[0], 'bench')
  const checkStage = async () => {
    await p.locator('#stage canvas[aria-label]').waitFor()
    const { width, height } = p.viewportSize()
    assert.deepEqual(await p.locator('dialog').boundingBox(), { x: 0, y: 0, width, height })
    const r = await p.locator('#stage canvas').boundingBox()
    assert.equal(r.width, width)
    assert.equal(r.height + r.y, height)
    assert.ok(r.y <= 50)
  }
  await click('explore', 'bosses', 'boss:grove')
  await checkStage()
  await p.locator('canvas').waitFor()
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('canvas').count(), 0)
  await close()
  await click('explore', 'bosses', 'cancelboss')
  await close()
  await click('games', 'difficulty:2', 'start:logic')
  await checkStage()
  const levels = p.locator('.training-level')
  assert.equal(await levels.inputValue(), '2')
  const stage = await p.locator('#stage').elementHandle()
  await levels.selectOption('3')
  await checkStage()
  assert.equal(await levels.inputValue(), '3')
  if (await p.locator('.expand').count()) {
    await click('fullscreen')
    await p.waitForFunction(() => !!document.fullscreenElement)
    await checkStage()
    assert.ok(await p.locator('#stage canvas').evaluate((c) => c === document.activeElement))
  }
  await p.waitForTimeout(300)
  await p.keyboard.press('Enter')
  // Complete a run in real time through the same keyboard handler used by players.
  for (let i = 0; i < 60 && !(await p.locator('.score').count()); i++) {
    await p.waitForTimeout(220)
    if (await p.locator('canvas').count()) await p.keyboard.press('1')
  }
  await p.locator('.score').waitFor()
  const s = await saved()
  assert.equal(s.records.logic.difficulty, 3)
  assert.equal(s.records.logic.plays, 1)
  assert.ok(s.xp > 0)
  assert.equal(s.daily.games[0], 'logic')
  assert.ok(await stage.evaluate((el) => el === document.getElementById('stage')))
  assert.equal(await p.locator('#stage canvas').count(), 0)
  assert.equal(await p.locator('#stage button').count(), 1)
  const fullscreen = !!(await p.locator('.expand').count())
  if (fullscreen) assert.ok(await p.evaluate(() => !!document.fullscreenElement))
  await levels.selectOption('5')
  assert.equal(await p.locator('.score b').getAttribute('data-score'), String(s.records.logic.last))
  assert.deepEqual(await saved(), s)
  await p.locator('.training-restart').click()
  await checkStage()
  assert.ok(await stage.evaluate((el) => el === document.getElementById('stage')))
  assert.equal(await levels.inputValue(), '5')
  assert.equal(await p.locator('#stage .score').count(), 0)
  await p.waitForFunction(() => document.querySelector('#stage [role=status]')?.textContent.startsWith('1'))
  await p.keyboard.press('1')
  await levels.selectOption('1')
  await checkStage()
  assert.equal(await levels.inputValue(), '1')
  assert.equal(await p.locator('#stage canvas').count(), 1)
  assert.deepEqual(await saved(), s)
  if (fullscreen) {
    assert.ok(await p.evaluate(() => !!document.fullscreenElement))
    await click('fullscreen')
    await p.waitForFunction(() => !document.fullscreenElement)
    assert.ok(await p.locator('#stage canvas').evaluate((c) => c === document.activeElement))
  }
  await close()
  await close()
  await p.reload()
  assert.deepEqual(await saved(), s)
  await click('stats', 'report:logic')
  assert.equal(Number(await p.locator('.history b').textContent()), s.records.logic.last)
  await close()
  await click('settings')
  await p.fill('#nickname', '구름')
  await click('rename')
  const downloaded = p.waitForEvent('download')
  await click('export')
  const file = await readFile(await (await downloaded).path())
  assert.equal(JSON.parse(file.toString()).name, '구름')
  await p.fill('#nickname', '구름2')
  await click('rename')
  await p.setInputFiles('#upload', { name: 'save.json', mimeType: 'application/json', buffer: file })
  await click('replace')
  assert.equal((await saved()).name, '구름')
  const original = await saved()
  await click('settings', 'newPlayer')
  await p.fill('#newPlayer', '구름')
  await click('addPlayer')
  assert.equal(await p.locator('#newPlayer').count(), 1)
  await p.fill('#newPlayer', '달빛')
  await p.press('#newPlayer', 'Enter')
  await click('bag', 'item:sword', 'equip:sword')
  await p.reload()
  await p.locator('.profile').waitFor()
  assert.match(await p.locator('.profile').innerText(), /달빛/)
  const second = await p.evaluate(() =>
    JSON.parse(
      localStorage.getItem('brain-isles-v1-player-' + localStorage.getItem('brain-isles-active-player')),
    ),
  )
  assert.equal(second.equipped.weapon, 'sword')
  assert.deepEqual(second.records, {})
  assert.deepEqual(await saved(), original)
  await click('players', 'switchPlayer:0')
  assert.match(await p.locator('.profile').innerText(), /구름/)
  assert.deepEqual(await saved(), original)
  await p.setViewportSize({ width: 360, height: 740 })
  for (const a of [
    'bag',
    'pets',
    'explore',
    'book',
    'stats',
    'settings',
    'players',
    'daily',
    'decor',
    'games',
  ]) {
    await click(a)
    assert.ok(
      await p.evaluate(() => {
        const el = document.querySelector('section')
        return el.clientWidth >= el.scrollWidth - 1
      }),
      a + ' has no horizontal overflow',
    )
    await close()
  }
  await click('games', 'start:memory')
  await checkStage()
  await p.setViewportSize({ width: 740, height: 360 })
  await checkStage()
  await p.locator('canvas').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Player flow passed: lazy engine, equipment, craft, pet, decor, exploration, result, persistence, transfer and mobile layout.',
  )
} finally {
  await browser?.close()
  await server.close()
}
