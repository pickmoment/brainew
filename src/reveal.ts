import { t } from './i18n'
import { art } from './ui'
import { RARITIES } from './progress/index'
import { Voice } from './sound'
import './reveal.css'

export type Prize = { icon: string; name: string; rarity: number; count?: number; fresh?: boolean }
export function podium(
  prizes: Prize[],
  source: 'egg' | 'chest' | 'hammer' | 'crystal' | 'gem' = 'chest',
  headline?: string,
) {
  const grade = Math.max(...prizes.map((p) => p.rarity))
  const cards = prizes
    .map(
      (p, i) => `
    <div class="loot-card r${p.rarity}" style="--order:${i}">
      ${p.fresh ? '<span class="discovery">NEW</span>' : ''}
      ${art(p.icon, 80)}
      <b>${p.name}${p.count && p.count > 1 ? ' × ' + p.count : ''}</b>
      <small>${RARITIES[p.rarity]}</small>
    </div>`,
    )
    .join('')
  return `<div class="podium tier${grade}" data-grade="${grade}">
    <div class="beams" aria-hidden="true"></div>
    <div class="opening-art" aria-hidden="true">${art(source, 108)}</div>
    <div class="drop-title">${headline ?? t('{tier} 획득!', { tier: RARITIES[grade] })}</div>
    <div class="star-line" aria-label="${RARITIES[grade]}">${art('star', 28).repeat(grade)}</div>
    <div class="loot-row">${cards}</div>
  </div>`
}

// Rewards are committed before rendering. This layer only reveals the saved result.
export function reveal(dialog: HTMLElement, muted: boolean, still: boolean, allowSkip = true) {
  const stage = dialog.querySelector<HTMLElement>('.podium')!
  const grade = Number(stage.dataset.grade)
  const fast = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const delay = fast ? 0 : 410 + grade * 95
  const voice = new Voice()
  if (!muted) {
    voice.unlock()
    voice.fanfare(grade, delay / 1000)
  }
  if (fast) return () => voice.stop()
  const score = dialog.querySelector<HTMLElement>('[data-score]')
  const target = Number(score?.dataset.score)
  const start = performance.now()
  let frame = 0
  const count = (t: number) => {
    const f = Math.max(0, Math.min(1, (t - start) / delay))
    if (score) score.textContent = String(Math.round(target * (1 - (1 - f) ** 3)))
    if (f < 1) frame = requestAnimationFrame(count)
  }
  if (score) count(start)
  const sparks = document.createElement('div')
  sparks.className = 'ribbons'
  sparks.setAttribute('aria-hidden', 'true')
  // Fixed angular sequence so that particles never consume gameplay randomness.
  for (let i = 0; i < 12 + grade * 7; i++) {
    const a = i * 2.39996
    const d = 50 + ((i * 23) % 105)
    const fleck = document.createElement('i')
    fleck.style.cssText = `--dx:${Math.round(Math.cos(a) * d * 1.95)}px;--dy:${Math.round(Math.sin(a) * d - 53)}px;--spin:${(i % 2 ? 1 : -1) * (180 + i * 7)}deg;--life:${660 + ((i * 37) % 580)}ms`
    sparks.append(fleck)
  }
  stage.append(sparks)
  stage.style.setProperty('--delay', delay + 'ms')
  stage.parentElement!.style.setProperty('--reveal-time', delay + 'ms')
  stage.classList.add('revealing')
  const skip = document.createElement('button')
  skip.className = 'skip-show'
  skip.textContent = t('바로 보기 ›')
  if (allowSkip) stage.append(skip)
  const finish = () => {
    skip.remove()
    cancelAnimationFrame(frame)
    if (score) score.textContent = String(target)
  }
  const timer = window.setTimeout(finish, delay + 50)
  const cleanup = () => {
    clearTimeout(timer)
    finish()
    stage.classList.remove('revealing')
    sparks.remove()
    voice.stop()
  }
  skip.onclick = cleanup
  return cleanup
}
