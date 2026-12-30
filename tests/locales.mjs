import { chromium } from 'playwright'
import { preview } from 'vite'
import { ground } from './ground.mjs'
import assert from 'node:assert/strict'
import { codes, setLanguage, t } from '../src/i18n.ts'
import { games } from '../src/games/catalog.ts'
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const browser = await chromium.launch({ channel: 'chromium' })
const p = await browser.newPage({
  locale: 'zh-HK',
  viewport: { width: 360, height: 760 },
  reducedMotion: 'reduce',
})
const errors = []
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => {
  if (!r.ok() && r.status() !== 304) errors.push(r.url())
})
p.on('request', (r) => {
  if (r.url().startsWith('http') && !r.url().startsWith(url)) errors.push(r.url())
})
p.setDefaultTimeout(8000)
const click = async (...actions) => {
  for (const key of actions)
    await p
      .locator('[data-action="' + key + '"]')
      .last()
      .click()
}
const save = () => p.evaluate(() => localStorage.getItem('brain-isles-v1'))
const inspect = async (name, lang, shot = false) => {
  await p.evaluate(() => document.fonts.ready)
  const { strings, bad } = await p.evaluate(() => {
    const content = document.querySelector('dialog[open]') || document.querySelector('#home')
    const tree = content.cloneNode(true)
    tree.querySelectorAll('.languages').forEach((el) => el.remove())
    const strings =
      tree.textContent +
      ' ' +
      Array.from(
        tree.querySelectorAll('[aria-label],[title]'),
        (el) => el.getAttribute('aria-label') || el.title,
      ).join(' ')
    const bad = [
      ...content.querySelectorAll(
        'section,.action,.tile,.choice,.item,.row,.gear-slot,.parts,.td-main,.td-bar',
      ),
    ]
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth, e.clientWidth])
    return { strings, bad }
  })
  if (shot && process.env.UI_SHOTS)
    await p.screenshot({ path: 'tests/artifacts/' + lang + '-' + name + '.png' })
  if (lang !== 'ko' && /[가-힣]/.test(strings))
    errors.push([lang, name, strings.match(/.{0,16}[가-힣]+.{0,16}/g)])
  if (/\{\w+\}|undefined|NaN/.test(strings)) errors.push([lang, name, strings])
  if (bad.length) errors.push([lang, name, bad])
}
try {
  await p.goto(url)
  assert.equal(await p.locator('html').getAttribute('lang'), 'zh-TW')
  await click('bag', 'item:sword', 'equip:sword', 'close')
  const before = await save()
  for (const lang of codes) {
    setLanguage(lang)
    await click('settings', 'language:' + lang)
    assert.equal(await p.locator('#heading').textContent(), t('설정'))
    assert.equal(await p.locator('.languages button').count(), 5)
    await inspect('settings', lang, true)
    await click('close')
    await p.reload()
    assert.equal(await p.locator('html').getAttribute('lang'), lang)
    assert.equal(await save(), before)
    await inspect('home', lang, true)
    for (const path of [
      ['games'],
      ['games', 'info'],
      ['bag'],
      ['bag', 'item:sword'],
      ['bag', 'builds', 'builds:luck'],
      ['book'],
      ['craft'],
      ['daily'],
      ['stats'],
      ['players'],
      ['pets'],
      ['pets', 'pet:fox'],
      ['explore', 'bosses'],
      ['explore', 'mastery'],
      ['explore'],
      ['decor'],
    ]) {
      await click(...path)
      const name = path.at(-1).replaceAll(':', '-')
      await inspect(name, lang, lang === 'en' || lang === 'ko')
      await click('close')
    }
    await click('games', 'start:track')
    await p.locator('canvas[aria-label]').waitFor()
    await inspect('track', lang, true)
    await click('close', 'start:coord')
    await p.locator('canvas[aria-label]').waitFor()
    assert.ok((await p.locator('canvas').getAttribute('aria-label')).includes(games[2].name))
    await inspect('coord', lang, true)
    await click('close', 'close', 'explore', 'defense:grove')
    await p.locator('.td-field canvas').waitFor()
    await inspect('defense', lang, true)
    await p.locator('[data-td=help]').click()
    await inspect('bonuses', lang, true)
    await click('close', 'close')
    assert.equal(await save(), before)
  }
  await p.setViewportSize({ width: 1280, height: 820 })
  await click('settings', 'language:ko')
  await inspect('SettingsDesktop', 'ko', true)
  await click('close')
  await inspect('HomeDesktop', 'ko', true)
  await click('explore', 'defense:grove')
  await ground(p, 96, 90)
  await ground(p, 163, 79)
  assert.equal(await p.locator('[data-td=start]').count(), 0)
  await p.locator('[data-td=bolt]:enabled').waitFor()
  assert.deepEqual(await p.locator('#popup').boundingBox(), { x: 0, y: 0, width: 1280, height: 820 })
  await p.waitForTimeout(2300)
  await inspect('DefenseDesktop', 'ko', true)
  assert.deepEqual(errors, [])
  console.log(
    'Five languages, auto detection, persistence, localized panels, mobile layout and defense passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
