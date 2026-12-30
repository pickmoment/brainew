import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { ground } from './ground.mjs'

const server = process.env.PWA_URL
  ? null
  : await preview({ base: '/brainew/', preview: { host: '127.0.0.1', port: 0, open: false } })
const url = process.env.PWA_URL ?? 'http://127.0.0.1:' + server.httpServer.address().port + '/brainew/'
// Use a disposable regular profile. Incognito mode disables app installation.
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  locale: 'ko-KR',
  viewport: { width: 390, height: 810 },
})
try {
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text())
  })
  const click = async (...keys) => {
    for (const key of keys)
      await p
        .locator('[data-action="' + key + '"]')
        .last()
        .click()
  }
  const settings = p.locator('#app-install')
  await p.goto(url)
  await click('settings')
  await p.waitForFunction(
    () => ['ready', 'failed'].includes(document.querySelector('#app-install')?.dataset.state),
    null,
    { timeout: 90000 },
  )
  assert.equal(await settings.getAttribute('data-state'), 'ready')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const client = await context.newCDPSession(p)
  const { installabilityErrors } = await client.send('Page.getInstallabilityErrors')
  assert.deepEqual(installabilityErrors, [])
  const app = await p.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]').href
    const manifest = await (await fetch(href)).json()
    const icons = await Promise.all(
      manifest.icons.map(async (icon) => {
        const img = new Image()
        img.src = new URL(icon.src, href)
        await img.decode()
        return img.width + 'x' + img.height
      }),
    )
    const registration = await navigator.serviceWorker.ready
    const cacheName = (await caches.keys()).find((k) => k.startsWith('brain-isles:' + registration.scope + '#'))
    const files = await (await caches.open(cacheName)).keys()
    return {
      icons,
      display: manifest.display,
      scope: registration.scope,
      start: new URL(manifest.start_url, href).href,
      paths: files.map((r) => r.url),
      installButton: !!document.querySelector('#app-install button'),
    }
  })
  assert.equal(app.scope, url)
  assert.equal(app.start, url)
  assert.equal(app.display, 'standalone')
  assert.deepEqual(app.icons, ['192x192', '512x512', '512x512'])
  assert.ok(app.paths.every((path) => path.startsWith(url)))
  for (const asset of [
    'index.html',
    'manifest.webmanifest',
    'assets/phaser-',
    'assets/defense-',
    'assets/games-',
    'art/fox.png',
  ]) {
    assert.ok(
      app.paths.some((path) => path.startsWith(url + asset)),
      asset,
    )
  }
  console.log('Ready', url, app.paths.length, 'cached files, install button', app.installButton)
  if (process.env.UI_SHOTS) await p.screenshot({ path: 'tests/artifacts/Install.png' })
  await p.fill('#nickname', '별구름')
  await click('rename')
  await context.setOffline(true)
  const response = await p.reload()
  assert.ok(response.fromServiceWorker())
  await click('settings')
  assert.equal(await p.locator('#nickname').inputValue(), '별구름')
  for (const language of ['ja', 'zh-CN', 'zh-TW', 'en', 'ko']) {
    await click('language:' + language)
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await p.locator('html').getAttribute('lang'), language)
  }
  await click('close', 'games', 'start:memory')
  await p.locator('#stage canvas[aria-label]').waitFor()
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => document.querySelector('#stage [role=status]')?.textContent.startsWith('1번'))
  await click('close', 'close', 'explore', 'defense:grove')
  await ground(p, 90, 89)
  await p.locator('[data-td=pad0]').waitFor()
  assert.deepEqual(errors, [])
  console.log('Offline reload, saved name, languages, training and defense passed.')
} finally {
  await context.close()
  await server?.close()
}
