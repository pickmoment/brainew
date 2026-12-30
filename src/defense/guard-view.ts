import { t } from '../i18n.ts'
import { art } from '../ui.ts'
import type { Voice } from '../sound.ts'
import type { Battle } from './battle.ts'
import { enemyIcon } from './enemies.ts'
import { symbols, type Clash } from './guard.ts'
import './guard.css'

export function guardView(host: HTMLElement, game: Battle, team: string[], voice: Voice, reduced: boolean) {
  const portraits = team.map((id) => art(id, 38)).join('')
  const icons = [...symbols, symbols[0]].map((id) => art(id, 44)).join('')
  host.innerHTML = `<div class="guard-card">
    <strong class="guard-title"></strong>
    <div class="guard-vs">
      <div><div class="guard-party">${portraits}</div>
      <b>${art('sword', 20)}${game.guard.attack} ${art('shield', 20)}${game.guard.defense}</b></div>
      <em>VS</em>
      <div><img class="guard-foe sprite" alt=""><b class="guard-hp"></b></div>
    </div>
    <div class="guard-machine">${Array.from({ length: 3 }, () => '<div class="guard-window"><div>' + icons + '</div></div>').join('')}</div>
    <div class="guard-result" role="status"></div>
    <div class="guard-sparks"></div>
  </div>`
  const title = host.querySelector<HTMLElement>('.guard-title')!
  const foe = host.querySelector<HTMLImageElement>('.guard-foe')!
  const hp = host.querySelector<HTMLElement>('.guard-hp')!
  const result = host.querySelector<HTMLElement>('.guard-result')!
  const reels = Array.from(host.querySelectorAll<HTMLElement>('.guard-window'))
  const sparks = host.querySelector<HTMLElement>('.guard-sparks')!
  let previous: Clash | undefined,
    landed = -1
  return () => {
    const clash = game.clash
    if (previous !== clash) {
      previous = clash
      host.hidden = !clash
      landed = -1
      if (!clash) return
      host.className = 'td-encounter'
      foe.src = enemyIcon(clash.foe, game.region)
      hp.textContent = 'HP ' + clash.hp
      title.textContent = t('본부 방어전')
      result.textContent = t('동료 출격!')
      sparks.replaceChildren()
      voice.tone(320, 0, 0.19, 0.07, 'triangle', 670)
    }
    if (!clash) return
    const { time, stops, damage, block, counter, multiplier } = clash
    reels.forEach((reel, i) => {
      const locked = time >= stops[i]
      const target = symbols.indexOf(clash.reels[i])
      const progress = Math.min(1, time / stops[i])
      // Scroll only the fractional cycle; the extra symbol hides the loop seam.
      const travel = (2 + i + target / symbols.length) * (1 - (1 - progress) ** 2)
      const offset = locked ? target : reduced ? 0 : (travel % 1) * symbols.length
      const strip = reel.firstElementChild as HTMLElement
      strip.style.transform = 'translateY(' + -100 * offset + '%)'
      strip.style.visibility = reduced && !locked ? 'hidden' : 'visible'
      reel.classList.toggle('landed', locked)
      if (!reduced && locked && time - stops[i] < 0.12) {
        reel.style.transform = 'translateY(' + Math.max(0, 4 - (time - stops[i]) * 35) + 'px)'
      } else reel.style.transform = ''
    })
    if (landed !== clash.landed) {
      landed = clash.landed
      const shown = clash.reels.slice(0, landed)
      reels.forEach((reel, i) =>
        reel.classList.toggle('matched', i < landed && shown.indexOf(shown[i]) !== shown.lastIndexOf(shown[i])),
      )
      if (landed) voice.tone([0, 587, 740, 988][landed], 0, 0.14, 0.065)
      if (landed === 2 && clash.reels[0] === clash.reels[1]) {
        result.textContent = t('더블') + '  ×1.5  …'
        voice.tone(380, 0, 0.52, 0.045, 'triangle', 1046)
      }
      if (landed === 3) {
        const triple = multiplier === 3
        host.classList.toggle('guard-triple', triple)
        title.textContent = triple
          ? t('트리플') + '  ×3'
          : multiplier > 1
            ? t('더블') + '  ×1.5'
            : t('본부 방어전')
        hp.textContent = 'HP ' + Math.max(0, clash.hp - damage)
        const won = clash.result === 'kill'
        const held = clash.result === 'repel'
        const label = won
          ? t('처치!')
          : held
            ? t('막아냈어요!')
            : clash.foe === 'boss'
              ? t('보스 돌파')
              : t('집 내구도 −1')
        result.innerHTML =
          '<span>' +
          art('sword', 18) +
          damage +
          (won ? '' : ' ' + art('shield', 18) + block + ' / ' + counter) +
          '</span><b>' +
          label +
          '</b>' +
          (won ? '<span>' + art('ruby', 18) + '+' + clash.reward + '</span>' : '')
        host.classList.toggle('guard-miss', !won && !held)
        if (multiplier > 1 && (won || held)) {
          const melody = triple ? [523, 659, 784, 1047, 1319, 1568, 2093] : [523, 784, 1047]
          if (triple) for (const hz of [262, 330, 392]) voice.tone(hz, 0, 0.55, 0.044, 'sine')
          melody.forEach((hz, i) => voice.tone(hz, i * 0.055, 0.26, 0.049))
          if (!reduced)
            sparks.innerHTML = Array.from(
              { length: triple ? 24 : 10 },
              (_, i) => '<i style="--a:' + i * 137 + 'deg;--r:' + (65 + ((i * 37) % 96)) + 'px"></i>',
            ).join('')
        }
      }
    }
    if (!reduced && landed === 3) {
      const age = time - stops[2]
      const phase = Math.min(1, age / 0.38)
      const strike = Math.sin(phase * Math.PI)
      host.style.setProperty('--strike', String(strike))
      sparks.style.opacity = String(Math.max(0, 1 - age / 0.86))
      sparks.style.transform = 'scale(' + (0.45 + Math.min(1, age * 2.5)) + ')'
    } else host.style.setProperty('--strike', '0')
  }
}
