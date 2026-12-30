import { ground } from './ground.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'vite'
import { chromium } from 'playwright'

// The fixture controls frame times and never mounts the main app or accesses player storage.
const fixture = `<!doctype html><meta charset="utf-8">
<div id="stage"></div>
<script type="module">
import '/src/style.css'
import '/src/panels.css'
import {mountDefense} from '/src/defense/index.ts'
import {Battle} from '/src/defense/battle.ts'
import {AREAS, createState} from '/src/progress/index.ts'
import {setLanguage} from '/src/i18n.ts'
let time=0,frame=0,callbacks=new Map()
window.requestAnimationFrame=fn=>{ callbacks.set(++frame,fn); return frame }
window.cancelAnimationFrame=id=>callbacks.delete(id)
const step=(count=1)=>{
  while(count-->0) {
    time+=100
    const tasks=[...callbacks.values()]
    callbacks.clear()
    for(const fn of tasks) fn(time)
  }
}
const btn=name=>stage.querySelector('[data-td="'+name+'"]')
const click=name=>btn(name).click()
function mount({width,height,language,index,wave=1}){
  setLanguage(language)
  stage.style.cssText='width:'+width+'px;height:'+height+'px'
  const state=createState()
  window.results=[]
  // Start a test battle directly at a siege wave without changing the production UI.
  const setMode=Battle.prototype.setMode
  Battle.prototype.setMode=function(mode){
    setMode.call(this,mode)
    this.wave=wave
  }
  try {
    window.dispose=mountDefense(stage,state,AREAS[index],r=>results.push(r),true,index===4)
  } finally {
    Battle.prototype.setMode=setMode
  }
}
Object.assign(window,{Battle,AREAS,createState,step,btn,click,mount})
</script>`
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-defense',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  plugins: [
    {
      name: 'defense-fixture',
      configureServer(s) {
        s.middlewares.use('/defense.html', async (_req, res) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(await s.transformIndexHtml('/defense.html', fixture))
        })
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ headless: true, channel: 'chromium' })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('response', (r) => {
    if (!r.ok()) errors.push(r.status() + ' ' + r.url())
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/defense.html')
  await page.waitForFunction(() => !!window.mount, null, { polling: 50 })
  const check = await page.evaluate(() => {
    const s = createState()
    const base = new Battle(s, AREAS[0])
    s.equipped.weapon = 'stormBlade'
    s.gear.stormBlade = [{ level: 1, locked: false, seed: 9 }]
    s.decor = ['flower', 'bench', 'flower', null, null]
    s.codex.push('ruby')
    s.pets.fox.level = 5
    const snapshot = JSON.stringify(s)
    const b = new Battle(s, AREAS[0])
    const stats = [b.funds, b.lives, b.bonus > base.bonus, b.lightning > base.lightning]
    b.build({ x: 28, y: 86 }, 'leaf')
    b.upgrade(0)
    b.sell(0)
    stats.push(b.funds, JSON.stringify(s) === snapshot)
    for (let i = 0; i < 12; i++) {
      b.build({ x: 28, y: 86 }, 'leaf')
      b.sell(0)
    }
    stats.push(b.phase)
    return stats
  })
  assert.deepEqual(check, [145, 8, true, true, 122, true, 'fight'])
  for (const [index, [width, height, language]] of [
    [838, 590, 'ko'],
    [310, 420, 'en'],
    [355, 590, 'ja'],
    [715, 292, 'zh-CN'],
    [282, 490, 'zh-TW'],
  ].entries()) {
    await page.evaluate((config) => mount(config), { width, height, language, index })
    await page.waitForFunction(() => !!document.querySelector('canvas[data-ready]'), null, { polling: 20 })
    await page.evaluate(async () => {
      await document.fonts.ready
      step(2)
    })
    const shot = async (label) => {
      if (process.env.DEFENSE_SHOTS !== '1') return
      await page.screenshot({
        clip: { x: 0, y: 0, width, height },
        path: join(tmpdir(), 'td-' + language + '-' + label + '.png'),
      })
    }
    await shot('prep')
    const verify = async () => {
      const problems = await page.evaluate(() => {
        const issues = []
        const box = stage.getBoundingClientRect()
        for (const b of stage.querySelectorAll('button')) {
          const r = b.getBoundingClientRect()
          if (!r.width) continue
          if (
            r.bottom > box.bottom + 1 ||
            r.right > box.right + 1 ||
            r.left < box.left - 1 ||
            r.top < box.top - 1 ||
            b.scrollWidth > b.clientWidth + 1
          )
            issues.push(b.outerHTML)
        }
        if (document.documentElement.lang !== 'ko' && /[가-힣]/.test(stage.innerText))
          issues.push(stage.innerText)
        return issues
      })
      assert.deepEqual(problems, [], language + ' ' + problems.join(' '))
    }
    await verify()
    const tap = async (name) => {
      const rect = await page.locator('[data-td="' + name + '"]').boundingBox()
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
    }
    await tap('easy')
    assert.equal(await page.locator('.td-funds').textContent(), '195')
    await tap('hard')
    assert.equal(await page.locator('[data-td=hard]').getAttribute('aria-pressed'), 'true')
    await tap('normal')
    await tap('arc')
    await tap('leaf')
    assert.equal(await page.locator('.td-pad:visible').count(), 0)
    const xy = (x, y) => [index === 2 || index === 4 ? 264 - x : x, index % 2 ? 178 - y : y]
    await ground(page, ...xy(62, 84))
    assert.equal(await page.locator('.td-pad:visible').count(), 0)
    assert.equal(await page.locator('.td-funds').textContent(), '140')
    await ground(page, ...xy(93, 61))
    await page.locator('[data-td=pad0]').waitFor()
    assert.equal(await page.locator('.td-funds').textContent(), '85')
    await tap('pad0')
    await page.evaluate(() => step())
    const priority = await page.locator('[data-td=priority]').textContent()
    await tap('priority')
    assert.notEqual(await page.locator('[data-td=priority]').textContent(), priority)
    await shot('detail')
    await verify()
    await tap('upgrade')
    assert.equal(await page.locator('.td-funds').textContent(), '25')
    await tap('sell')
    await tap('ice')
    await ground(page, ...xy(168, 118))
    for (const speed of [2, 3, 1, 2]) {
      await tap('speed')
      assert.equal(await page.locator('[data-td=speed]').textContent(), speed + '×')
    }
    assert.equal(await page.locator('[data-td=start]').count(), 0)
    assert.ok(await page.locator('.td-alert').isVisible())
    assert.equal(await page.locator('.td-quiet').count(), Number(index === 4))
    await page.evaluate(() => step(21))
    assert.equal(await page.locator('.td-alert').isVisible(), false)
    await shot('fight')
    await tap('pause')
    await shot('pause')
    await page.locator('.td-guide summary').click()
    assert.equal(await page.locator('.td-guide img').count(), 8)
    if (language !== 'ko') assert.doesNotMatch(await page.locator('.td-guide').innerText(), /[가-힣]/)
    await page.locator('.td-guide summary').click()
    await page.locator('[data-td=resume]').scrollIntoViewIfNeeded()
    const paused = await page.evaluate(() => {
      const before = stage.innerText
      step(150)
      return stage.innerText === before && !results.length && !!btn('resume')
    })
    assert.ok(paused)
    await tap('resume')
    await tap('ward')
    assert.equal(await page.evaluate(() => btn('ward').disabled), true)
    await tap('bolt')
    assert.equal(await page.evaluate(() => btn('bolt').disabled), true)
    const outcome = await page.evaluate(() => {
      click('pad0')
      click('sell')
      step(250)
      step(250)
      dispose()
      step(50)
      return [results.length, results[0]?.won, stage.childElementCount]
    })
    assert.deepEqual(outcome, [1, false, 0])
    await page.evaluate((config) => mount(config), { width, height, language, index, wave: 6 })
    await page.waitForFunction(() => !!document.querySelector('canvas[data-ready]'), null, { polling: 20 })
    await page.evaluate(() => step(2))
    await ground(page, ...xy(28, 86))
    await tap('pad0')
    const repair = page.locator('[data-td=repair]')
    const pad = page.locator('[data-td=pad0]')
    assert.equal(await pad.getAttribute('data-armor'), '2')
    assert.ok(await repair.isDisabled())
    await page.evaluate(() => step(17))
    assert.equal(await pad.getAttribute('data-armor'), '1')
    const gauge = await pad.locator('.td-durability').boundingBox()
    assert.ok(gauge && gauge.width >= 12 && gauge.height >= 5 && gauge.y >= 0)
    assert.match(await pad.getAttribute('aria-label'), /1\/2/)
    assert.ok(await repair.isEnabled())
    assert.equal(await repair.locator('.td-cost').textContent(), '4')
    await verify()
    await shot('damaged')
    const funds = Number(await page.locator('.td-funds').textContent())
    const mechanic = page.locator('[data-td=mechanic]')
    await tap('cancel')
    await tap('mechanic')
    await tap('repair')
    assert.equal(await pad.getAttribute('data-armor'), '1')
    assert.equal(Number(await page.locator('.td-funds').textContent()), funds - 4)
    assert.ok(await repair.isDisabled())
    assert.equal(await mechanic.getAttribute('data-phase'), 'travel')
    assert.equal(await mechanic.getAttribute('data-energy'), '2')
    await page.evaluate(() => step(7))
    await shot('travel')
    await tap('pause')
    await page.evaluate(() => step(80))
    assert.equal(await mechanic.getAttribute('data-phase'), 'travel')
    await tap('resume')
    await page.evaluate(() => step(11))
    assert.equal(await mechanic.getAttribute('data-phase'), 'work')
    await verify()
    await shot('work')
    await page.evaluate(() => step(7))
    assert.equal(await pad.getAttribute('data-armor'), '2')
    assert.equal(await mechanic.getAttribute('data-phase'), 'return')
    await shot('repaired')
    await page.evaluate(() => step(15))
    assert.equal(await mechanic.getAttribute('data-phase'), 'rest')
    await verify()
    await shot('rest')
    await page.evaluate(() => dispose())
    await page.evaluate((config) => mount(config), { width, height, language, index, wave: 4 })
    await page.waitForFunction(() => !!document.querySelector('canvas[data-ready]'), null, { polling: 20 })
    await page.evaluate(() => step(2))
    await ground(page, ...xy(235, 86))
    const ranger = page.locator('[data-td=ranger]')
    await page.evaluate(() => step(18))
    assert.ok(await ranger.isEnabled())
    await verify()
    await shot('shortcut')
    await tap('ranger')
    assert.equal(await page.locator('.td-funds').textContent(), '77')
    assert.equal(await ranger.getAttribute('data-phase'), 'travel')
    assert.ok(await ranger.isDisabled())
    await page.evaluate(() => step(16))
    assert.equal(await ranger.getAttribute('data-phase'), 'work')
    await shot('clearing')
    await page.evaluate(() => step(10))
    assert.equal(await ranger.getAttribute('data-phase'), 'return')
    await page.evaluate(() => step(16))
    assert.equal(await ranger.getAttribute('data-phase'), 'rest')
    await verify()
    await page.evaluate(() => dispose())
  }
  // Play a real siege and a tunnel on the same wave. Both crews can work at once.
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(() => mount({ width: 1280, height: 800, language: 'ko', index: 0, wave: 7 }))
  await page.waitForFunction(() => !!document.querySelector('canvas[data-ready]'), null, { polling: 20 })
  await page.evaluate(() => step(2))
  await ground(page, 28, 86)
  await page.evaluate(() => click('ice'))
  await ground(page, 166, 80)
  await page.evaluate(() => {
    step(55)
    click('pad0')
    click('repair')
    click('ranger')
    step(17)
  })
  assert.equal(await page.locator('.td-worker[data-phase=work]').count(), 2)
  if (process.env.DEFENSE_SHOTS === '1') await page.screenshot({ path: join(tmpdir(), 'td-ko-crew.png') })
  await page.evaluate(() => step(9))
  assert.equal(await page.locator('.td-worker[data-phase=return]').count(), 2)
  assert.equal(await page.locator('[data-td=pad0]').getAttribute('data-armor'), '2')
  await page.evaluate(() => dispose())
  await page.evaluate(() => mount({ width: 838, height: 590, language: 'ko', index: 0 }))
  await page.waitForFunction(() => !!document.querySelector('canvas[data-ready]'), null, { polling: 20 })
  const end = await page.evaluate(() => {
    const order = [1, 2, 4, 5, 0, 7, 6, 3]
    const types = ['leaf', 'fire', 'ice', 'leaf', 'fire', 'leaf', 'ice', 'leaf']
    click('speed')
    let n = 0
    for (let wave = 1; wave <= 10; wave++) {
      while (n < 24) {
        const i = n % 8
        const cost = n >= 16 ? 95 : n >= 8 ? 60 : { leaf: 55, fire: 80, ice: 65 }[types[i]]
        if (Number(document.querySelector('.td-funds').textContent) < cost) break
        if (n < 8) click(types[i])
        const coords = [
          [28, 86],
          [97, 51],
          [97, 95],
          [62, 157],
          [167, 77],
          [167, 121],
          [202, 18],
          [236, 86],
        ]
        if (n < 8) {
          const [x, y] = coords[order[i]]
          const canvas = document.querySelector('.td-field canvas')
          const rect = canvas.getBoundingClientRect()
          canvas.dispatchEvent(
            new MouseEvent('click', {
              bubbles: true,
              clientX: rect.left + ((x + Math.floor((canvas.width - 264) / 2)) * rect.width) / canvas.width,
              clientY: rect.top + ((y + Math.floor((canvas.height - 178) / 2)) * rect.height) / canvas.height,
            }),
          )
        } else click('pad' + i)
        if (n >= 8) {
          click('upgrade')
          click('cancel')
        }
        n++
      }
      const waveText = () => stage.querySelector('.td-wave span').textContent
      if (waveText() !== wave + '/10' || btn('resume') || stage.querySelector('.td-alert').hidden)
        throw Error('Missed wave ' + wave)
      if (Boolean(stage.querySelector('.td-boss')) !== (wave % 5 === 0)) throw Error('Wrong boss alert')
      if (wave === 4) {
        click('pause')
        const text = btn('power').innerText
        step(100)
        if (btn('power').innerText !== text) throw Error('Paused boon expired')
        click('resume')
        click('power')
        if (!stage.querySelector('.td-boons').hidden) throw Error('Boon still pending')
      }
      if (wave === 7 && stage.querySelector('.td-boons').hidden) throw Error('Missing boon')
      for (let i = 0; i < 250 && !results.length && waveText() === wave + '/10'; i++) {
        if (!btn('ranger').disabled) click('ranger')
        if (!btn('mechanic').disabled) {
          click('mechanic')
          if (!btn('repair').disabled) click('repair')
          click('cancel')
        }
        step()
      }
      if (wave === 9 && !stage.querySelector('.td-boons').hidden) throw Error('No automatic boon')
    }
    step(100)
    dispose()
    return results
  })
  assert.deepEqual(end, [{ won: true, wave: 10, kills: 109 }])
  assert.deepEqual(errors, [])
  console.log(
    'Defense passed: 5 languages, mobile and desktop, bonuses, durability, crew dispatch, rest, shortcut removal, pause, lightning, defeat, victory, cleanup.',
  )
} finally {
  await browser?.close()
  await server.close()
}
