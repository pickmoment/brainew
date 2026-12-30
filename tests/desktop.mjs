import { ground } from './ground.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright'
import { games } from '../src/games/catalog.ts'

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)))
const packed = process.argv.includes('--packed')
const profile = await mkdtemp(path.join(os.tmpdir(), 'brain-isles-test-'))
let app
let page

try {
  app = await _electron.launch({
    executablePath: packed ? path.join(root, 'release/Brain Isles/Brain Isles.exe') : undefined,
    args: ['--user-data-dir=' + profile, ...(packed ? [] : [root])],
    cwd: root,
    env: { ...process.env, BRAIN_ISLES_HIDDEN: '1' },
    timeout: 20000,
  })
  page = await app.firstWindow({ timeout: 15000 })
  page.setDefaultTimeout(8000)
  await page.waitForLoadState('load')
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), packed)
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), profile)
  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), false)
  assert.equal(await page.evaluate(() => document.readyState), 'complete')
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  await page.locator('[data-action="settings"]').click()
  for (const code of ['en', 'zh-CN', 'zh-TW', 'ja', 'ko']) {
    await page.locator('[data-action="language:' + code + '"]').click()
    assert.equal(await page.locator('html').getAttribute('lang'), code)
    await page.evaluate(() => document.fonts.ready)
  }
  await page.locator('#popup .exit').click()
  await page.locator('[data-action="explore"]').last().click()
  await page.locator('[data-action="defense:grove"]').click()
  await page.locator('.td canvas').waitFor()
  await ground(page, 90, 89)
  await page.locator('[data-td="pad0"]').waitFor()
  await page.locator('#popup .exit').click()
  await page.locator('#popup .exit').click()
  await page.locator('[data-action="games"]').first().click()
  for (const game of games) {
    await page.getByText(game.name, { exact: true }).first().waitFor({ state: 'visible' })
  }
  await page.locator('[data-action="start:memory"]').click()
  await page.locator('#stage canvas[aria-label]').waitFor({ state: 'visible' })
  await page.locator('#popup .exit').click()
  assert.equal(await page.locator('canvas').count(), 0)

  // Exercise standard browser file APIs without writing to the player's downloads.
  const data = '{"sample":true}'
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.id = 'smoke-input'
    input.hidden = true
    document.body.append(input)
  })
  await page.locator('#smoke-input').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(data),
  })
  assert.equal(await page.evaluate(() => document.querySelector('#smoke-input').files[0].text()), data)

  const target = path.join(profile, 'test.json')
  await app.evaluate(({ session }, file) => {
    session.defaultSession.once('will-download', (_event, item) => item.setSavePath(file))
  }, target)
  await page.evaluate((text) => {
    const link = document.createElement('a')
    link.download = 'test.json'
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    link.click()
  }, data)
  const deadline = Date.now() + 5000
  while ((await readFile(target, 'utf8').catch(() => '')) !== data) {
    if (Date.now() > deadline) throw new Error('Blob download failed')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.deepEqual(
    (await page.pageErrors()).map((error) => error.message),
    [],
  )
  assert.deepEqual(
    (await page.consoleMessages()).filter((msg) => msg.type() === 'error').map((msg) => msg.text()),
    [],
  )
  console.log(
    'Electron ' +
      (packed ? 'packaged' : 'development') +
      ' passed, ' +
      games.length +
      ' games, file input and Blob download.',
  )
} catch (error) {
  if (page && !page.isClosed()) {
    for (const msg of await page.consoleMessages()) console.error(msg.type(), msg.text())
    for (const failure of await page.pageErrors()) console.error(failure)
  }
  throw error
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5 })
}
