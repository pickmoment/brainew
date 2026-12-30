import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// Run a standalone Phaser instance, without booting the RPG or touching a player's save.
const fixture = `<!doctype html><meta charset=utf-8><style>body{margin:0}</style>
<div id="root"></div><script type="module">
import Phaser from 'phaser'
import '/src/fonts.css'
import { mountGame, games } from '/src/games/index.ts'
import { Challenges, counts } from '/src/games/challenges.ts'
import { Paint } from '/src/games/paint.ts'
import {laneKeys,defaultHands} from '/src/games/rhythm.ts'
const start = Phaser.Game.prototype.start
Phaser.Game.prototype.start = function () {
  window.engine = this
  return start.call(this)
}
Object.assign(window,{mountGame,games,Challenges,counts,Paint,laneKeys,defaultHands})
</script>`

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-games',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  optimizeDeps: { include: ['phaser'] },
  plugins: [
    {
      name: 'game-fixture',
      configureServer(s) {
        s.middlewares.use('/play.html', async (_req, res) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(await s.transformIndexHtml('/play.html', fixture))
        })
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ headless: true, channel: 'chromium' })
  const page = await browser.newPage({ viewport: { width: 900, height: 710 } })
  const errors = []
  await page.addInitScript(() => {
    window.pitches = []
    const set = AudioParam.prototype.setValueAtTime
    AudioParam.prototype.setValueAtTime = function (value, time) {
      if (value > 1) pitches.push(value)
      return set.call(this, value, time)
    }
  })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(String(e))
  })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/play.html')
  await page.waitForFunction(() => !!window.games)
  const list = await page.evaluate(() => games.map((g) => g.id))
  assert.equal(list.length, 10)
  for (const level of [1, 2, 3, 4, 5, 'idle'])
    for (const [ix, id] of list.entries()) {
      const mobile = (ix + (level === 'idle' ? 1 : level)) % 2 === 1
      const rect = { width: mobile ? 310 : 820, height: mobile ? 420 : 590 }
      await page.evaluate(
        ({ id, rect, level }) => {
          root.style.cssText = 'width:' + rect.width + 'px;height:' + rect.height + 'px'
          window.results = []
          pitches.length = 0
          window.dispose = mountGame(
            root,
            id,
            level === 'idle' ? 3 : level,
            81 + (Number(level) || 0),
            (result) => results.push(result),
            id !== 'coord' || level === 'idle',
          )
        },
        { id, rect, level },
      )
      await page.waitForFunction(() => document.querySelector('[role=status]')?.textContent.includes('Enter'))
      await page.evaluate(async () => {
        await document.fonts.ready
        engine.loop.sleep()
      })
      if (process.env.GAME_SHOTS === '1' && level === 5 && (ix < 2 || id === 'track'))
        await page.locator('canvas').screenshot({ path: join(tmpdir(), id + '-intro.png') })
      if (id === 'track' && level === 1) {
        const canvas = page.locator('canvas')
        const original = await canvas.getAttribute('aria-label')
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('ArrowRight')
        assert.match(await canvas.getAttribute('aria-label'), /자유 이동.*전체 별  9/)
        await page.keyboard.press('ArrowLeft')
        await page.mouse.click(rect.width / 2 - 100, rect.height * 0.254)
        assert.equal(await canvas.getAttribute('aria-label'), original)
      }
      if (mobile) await page.mouse.click(rect.width * 0.5, rect.height * 0.804)
      else await page.keyboard.press('Enter')
      // Step the normal Phaser render loop in 50 ms increments. The reference
      // challenge generates ideal player inputs from the same seeded puzzles.
      const response = await page.evaluate(
        ({ id, rect, level }) => {
          const canvas = root.querySelector('canvas'),
            status = root.querySelector('[role=status]')
          let time = performance.now()
          const step = (dt) => engine.step((time += dt), dt)
          const advance = (ms) => {
            while (ms > 0) {
              step(Math.min(50, ms))
              ms -= 50
            }
          }
          const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }))
          const tap = (x, y) =>
            canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: x, clientY: y }))
          const p = new Paint(document.createElement('canvas').getContext('2d'))
          const ratio = Math.min(rect.width / 348, rect.height / 464, 1)
          const bank = new Challenges(81 + level, () => {})
          const colors = [],
            icons = []
          const box = p.box.bind(p),
            icon = p.icon.bind(p)
          p.box = (x, y, w, h, c, ...args) => {
            colors.push({ x, y, c })
            box(x, y, w, h, c, ...args)
          }
          p.icon = (n, x, y, s, c, ...args) => {
            icons.push({ x, y, c, name: n })
            icon(n, x, y, s, c, ...args)
          }
          const draw = (round, t, finished = false) => {
            p.base(Math.round(rect.width / ratio), Math.round(rect.height / ratio))
            colors.length = icons.length = 0
            round.paint(p, t, finished)
            for (const z of p.zones) {
              if (z.x < 0 || z.x > p.w || z.y < 0 || z.y > p.h) throw new Error('off-screen input')
            }
          }
          const press = (point) => tap((point.x * rect.width) / p.w, (point.y * rect.height) / p.h)
          // Observe actual notes in the Phaser render path, excluding UI sparkles
          // and the independent reference chart drawn by the test.
          const drawIcon = Paint.prototype.icon
          let noteY,
            carry = 0
          if (id === 'coord' && level !== 'idle') {
            Paint.prototype.icon = function (name, x, y, size, ...args) {
              if (this !== p && name === 'star' && size === 41 && noteY === undefined) noteY = y
              return drawIcon.call(this, name, x, y, size, ...args)
            }
          }
          if (id === 'coord') {
            carry = 50
            advance(carry)
            if (!status.textContent.includes('준비하세요  1')) throw new Error('Missing count-in')
          } else advance(1650)
          const snapshot = canvas.toDataURL()
          if (level === 'idle') {
            for (let n = 0; n < 600 && !results.length; n++) step(100)
            if (pitches.length) throw new Error('Muted game played sound')
            dispose()
            step(16)
            return { results, snapshot }
          }
          for (let i = 0; i < counts[id]; i++) {
            const r = bank.make(id, level, i)
            if (!status.textContent.startsWith(i + 1 + '번'))
              throw new Error(id + ' ' + i + ' ' + status.textContent)
            const waitFor = (str) => {
              let n = 0
              while (!r.prompt(n).includes(str) && n < r.duration) n += 50
              advance(n)
              return n
            }
            draw(r, 0)
            if (id === 'memory') {
              const preview = r.prompt(0)
              const stars = icons.filter((a) => a.name === 'star')
              const n = r.grid
              const positions = stars.map(({ x, y }) => {
                const z = p.zones.find((v) => v.x === x && v.y === y)
                let row = Math.floor(z.value / n),
                  col = z.value % n
                if (preview.includes('좌우') || preview.includes('180°')) col = n - 1 - col
                if (preview.includes('상하') || preview.includes('180°')) row = n - 1 - row
                return p.zones.find((a) => a.value === row * n + col)
              })
              waitFor('골라요')
              positions.forEach(press)
            } else if (id === 'echo') {
              const seq = []
              for (let t = 0; t < r.duration; t += 20) {
                if (!r.prompt(t).includes('기억')) break
                draw(r, t)
                const lit = colors.findIndex((a) => a.c === '#ffd164')
                if (lit >= 0 && seq.at(-1) !== lit) seq.push(lit)
                if (lit < 0 && seq.at(-1) !== -1) seq.push(-1)
              }
              const instruction = r.prompt(waitFor('눌러요'))
              if (instruction.includes('역순')) seq.reverse()
              seq
                .filter((v) => v >= 0)
                .forEach((j) => key('Digit' + ((instruction.includes('좌우') ? j ^ 1 : j) + 1)))
            } else if (id === 'coord') {
              const { lanes, at, hold, late: windowMs } = r.note
              const keys = laneKeys(defaultHands(level, !!bank.rhythm[1]))
              const input = (lane, down) => {
                if (rect.width < 400) {
                  const zone = p.zones.find((z) => z.value === lane)
                  canvas.dispatchEvent(
                    new PointerEvent(down ? 'pointerdown' : 'pointerup', {
                      button: 0,
                      clientX: (zone.x * rect.width) / p.w,
                      clientY: (zone.y * rect.height) / p.h,
                      pointerType: 'touch',
                      pointerId: lane + 1,
                      bubbles: true,
                    }),
                  )
                } else
                  window.dispatchEvent(
                    new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Key' + keys[lane] }),
                  )
              }
              advance(at - carry)
              if (i === 0 && pitches.filter((hz) => hz === 1300 || hz === 920).length !== 5)
                throw new Error('Expected four count-in beats and the first downbeat')
              const start = pitches.length
              lanes.forEach((lane) => input(lane, true))
              const hits = pitches.slice(start)
              const drums = { S: 130, D: 174, F: 233, J: 245, K: 330, L: 440 }
              if (!lanes.every((lane) => hits.includes(drums[keys[lane]])))
                throw new Error('Missing lane drum sound at note ' + i)
              advance(hold)
              lanes.forEach((lane) => input(lane, false))
              if (hold && pitches.slice(start).filter((hz) => hz === drums[keys[lanes[0]]]).length !== 1)
                throw new Error('Hold played more than once')
              if (i === counts.coord - 1) advance(windowMs)
              else {
                advance(windowMs - 24)
                noteY = undefined
                step(16)
                const before = noteY
                noteY = undefined
                step(16)
                carry = 8
                const expected = (p.room * 0.31 * 16) / (830 - level * 54)
                if (!(Math.abs(noteY - before - expected) < 0.01))
                  throw new Error(
                    'Rhythm beat ' +
                      i +
                      ' moved from ' +
                      before +
                      ' to ' +
                      noteY +
                      ' (expected +' +
                      expected +
                      ')',
                  )
              }
            } else if (id === 'track') {
              const t = waitFor('어디')
              draw(r, t, true)
              icons.filter((a) => !a.c || !a.c.y).forEach(press)
            } else if (id === 'focus') {
              draw(r, 0, true)
              press(colors.find((a) => a.c === '#45d6b2'))
            } else if (id === 'reaction') {
              waitFor('지금')
              advance(150)
              key('Space')
            } else if (id === 'stop') {
              if (bank.stopTargets.includes(i)) key('Space')
              else advance(r.duration)
            } else {
              draw(r, 0, true)
              press(colors.find((a) => a.c === '#45d6b2'))
            }
            if (id !== 'coord' || i === counts[id] - 1) {
              advance({ stop: 390, space: 1100, logic: 1100, coord: 650 }[id] ?? 790)
            }
          }
          Paint.prototype.icon = drawIcon
          dispose()
          step(16)
          return { results, snapshot }
        },
        { id, rect, level },
      )
      if (process.env.GAME_SHOTS === '1' && level === 5) {
        const { writeFile } = await import('node:fs/promises')
        await writeFile(
          join(tmpdir(), id + '-play.png'),
          Buffer.from(response.snapshot.split(',')[1], 'base64'),
        )
      }
      assert.equal(response.results.length, 1, id)
      const result = response.results[0]
      console.log(id, level, result)
      const accuracy = level === 'idle' ? (id === 'stop' ? 6 / 16 : 0) : 1
      assert.equal(result.score, Math.round(accuracy * 100), id)
      assert.equal(result.accuracy, accuracy, id)
      assert.equal(result.active, level !== 'idle', id)
      if (level !== 'idle') {
        assert.equal(result.bestCombo, await page.evaluate((id) => counts[id], id), id + ' combo')
        assert.equal(result.chains, Math.floor(result.bestCombo / 5), id + ' chains')
      }
      assert.equal(await page.locator('canvas').count(), 0)
    }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
