import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
const b = await chromium.launch({ channel: 'chromium' })
try {
  const p = await b.newPage({ locale: 'ko-KR', viewport: { width: 980, height: 720 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    // Read the sequence and choices drawn for a level-one run. No internal game state is changed.
    const text = CanvasRenderingContext2D.prototype.fillText
    window.labels = []
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      if (label === '빈칸에 들어갈 수는?') window.labels = []
      if (window.labels.length < 20) window.labels.push(String(label))
      return text.call(this, label, ...args)
    }
    const tone = AudioContext.prototype.createOscillator
    window.tones = 0
    AudioContext.prototype.createOscillator = function () {
      window.tones++
      return tone.call(this)
    }
  })
  const click = (a) =>
    p
      .locator('[data-action="' + a + '"]')
      .last()
      .click()
  const shot = async (name) => {
    if (process.env.FX_SHOTS) await p.screenshot({ path: 'tests/' + name + '.png' })
  }
  const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('brain-isles-v1')))
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port)
  await click('games')
  await click('start:logic')
  await p.waitForFunction(() => document.querySelector('#stage [role=status]')?.textContent.includes('Enter'))
  await p.keyboard.press('Enter')
  for (let i = 1; i <= 6; i++) {
    await p.waitForFunction(
      (n) => document.querySelector('#stage [role=status]')?.textContent.startsWith(n + '번  빈칸'),
      i,
    )
    const answer = await p.evaluate(() => {
      const n = window.labels.map(Number)
      return [n[7], n[9], n[11]].indexOf(2 * n[5] - n[4]) + 1
    })
    assert.ok(answer > 0)
    await p.keyboard.press(String(answer))
    if (i === 3) {
      await p.waitForTimeout(110)
      await shot('combo')
    }
  }
  await p.locator('.score').waitFor()
  assert.equal((await save()).records.logic.best, 100)
  assert.match(await p.locator('#stage .mastery-earned').textContent(), /방어 특전 해금/)
  assert.equal(await p.locator('#stage button').count(), 1)
  assert.match(await p.locator('#stage button').innerText(), /다시 시작/)
  assert.equal(await p.locator('#popup.training #stage .score').count(), 1)
  await shot('box')
  await p.waitForTimeout(1070)
  await shot('win')
  assert.equal(await p.locator('.score b').textContent(), '100')
  assert.match(await p.locator('.score-board').textContent(), /최대 6 콤보/)
  const grade = Number(await p.locator('.podium').getAttribute('data-grade'))
  assert.ok(grade === 5 || grade === 6)
  assert.equal(await p.locator('.star-line img').count(), grade)
  assert.ok((await p.evaluate(() => window.tones)) > 20)
  await p.setViewportSize({ width: 360, height: 700 })
  await p.locator('.loot-card').evaluateAll((cards) =>
    Promise.all(
      cards.flatMap((c) =>
        c
          .getAnimations({ subtree: true })
          .filter((a) => a.effect.getTiming().iterations === 1)
          .map((a) => a.finished),
      ),
    ),
  )
  assert.ok(
    await p.locator('.loot-card').evaluateAll((cards) =>
      cards.every((c) => {
        const r = c.getBoundingClientRect(),
          frame = c.closest('.podium').getBoundingClientRect()
        return r.left >= frame.left && r.right <= frame.right
      }),
    ),
  )
  await shot('winSmall')
  for (const [width, height] of [
    [320, 510],
    [740, 360],
    [568, 300],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height })
    const retry = await p.locator('.training-restart').boundingBox()
    assert.ok(retry && retry.y + retry.height <= height && retry.x + retry.width <= width)
    assert.ok(await p.locator('.training-summary').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await shot('training-' + width)
  }
  await click('close')
  await click('close')
  await click('sound')
  const before = await p.evaluate(() => window.tones)
  await click('pets')
  await click('hatch')
  const afterHatch = await save()
  await p.locator('.skip-show').evaluate((b) => b.click())
  assert.equal(await p.locator('.revealing').count(), 0)
  assert.deepEqual(await save(), afterHatch)
  await click('close')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await click('bag')
  await click('item:leaf')
  await click('fuse:leaf')
  assert.equal(await p.locator('.loot-card').count(), 1)
  assert.equal(await p.locator('.revealing').count(), 0)
  assert.equal(before, await p.evaluate(() => window.tones))
  assert.deepEqual(errors, [])
  console.log('Streak, score, rarity, sound, skip, hatch, fusion and reduced motion passed.')
} finally {
  await b.close()
  await server.close()
}
