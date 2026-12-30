import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
const browser = await chromium.launch({ channel: 'chromium' })
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(4500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url())
  })
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('brain-isles-v1')))
  const click = async (...actions) => {
    for (const a of actions)
      await p
        .locator('[data-action="' + a + '"]')
        .last()
        .click()
  }
  const check = async (name) => {
    await p.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, (i) => i.decode()))
    })
    if (process.env.GEAR_SHOTS) await p.screenshot({ path: 'tests/' + name + '.png' })
    assert.ok(
      await p.locator('section').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      name + ' overflow',
    )
  }
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port)
  await click('bag', 'craft', 'make:stormBoots', 'item:stormBoots:0', 'equip:stormBoots', 'close')
  await click('craft', 'make:stormCape', 'item:stormCape:0', 'lock:stormCape', 'equip:stormCape', 'close')
  const initial = await saved()
  assert.equal(initial.coins, 60)
  assert.equal(initial.gear.stormCape[0].locked, true)
  await click('bag', 'builds', 'builds:growth')
  assert.deepEqual(await saved(), initial)
  await click('build:growth')
  assert.equal((await saved()).equipped.boots, 'stormBoots')
  await click('close')
  const old = {
    ...initial,
    version: 1,
    gear: undefined,
    inventory: { ...initial.inventory, stormBlade: 1, stormShield: 1, stormRing: 2, phoenix: 1, windmill: 1 },
    decor: ['windmill'],
    millSince: Date.now() - 1210000,
  }
  await p.evaluate((s) => localStorage.setItem('brain-isles-v1', JSON.stringify(s)), old)
  await p.reload()
  await p.locator('nav').waitFor()
  assert.equal((await saved()).coins, 70)
  assert.equal((await saved()).version, 2)
  await click(
    'bag',
    'item:stormBlade',
    'equip:stormBlade',
    'close',
    'bag',
    'item:stormShield',
    'equip:stormShield',
    'close',
  )
  await click('bag', 'item:stormRing', 'item:stormRing:1', 'lock:stormRing:1')
  const selected = (await saved()).gear.stormRing[1]
  await click('equip:stormRing:1')
  assert.deepEqual((await saved()).gear.stormRing[0], selected)
  assert.ok((await saved()).pets.sparkfox)
  await check('Gear-Unlock')
  await click('pet:sparkfox', 'team:sparkfox', 'close')
  await p.reload()
  await p.locator('#island.storm').waitFor()
  await click('bag', 'builds')
  await check('Gear-Set')
  await click('bag', 'item:phoenix')
  await check('Gear-Mythic')
  await p.setViewportSize({ width: 360, height: 760 })
  await check('Gear-Phone')
  await click('bag')
  await check('Gear-Bag')
  await click('builds')
  await check('Gear-MobileSet')
  await click('builds:luck')
  await check('Gear-Luck')
  await click('bag', 'item:stormRing')
  await check('Gear-Ring')
  await click('equip:stormRing', 'close')
  assert.equal(await p.locator('#island.storm').count(), 0)
  assert.ok((await saved()).pets.sparkfox)
  await click('book')
  await check('Gear-Codex')
  await click('craft')
  await check('Gear-Craft')
  assert.deepEqual(errors, [])
  console.log(
    'Starter craft, preview, migration, mill, variant locking, full storm set, companion and mobile passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
