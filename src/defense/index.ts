import { combatAudio } from './audio.ts'
import { guide } from './guide.ts'
import { guardView } from './guard-view.ts'
import type { Mode, Priority, Point, Placement } from './battle.ts'
import type { Area, GameState, Layout } from '../progress/types.ts'
import { masteryIds, masteryText } from '../progress/mastery.ts'
import { t } from '../i18n.ts'
import { art } from '../ui.ts'
import { Voice } from '../sound.ts'
import {
  Battle,
  cellSize,
  waveCount,
  upgradeCost,
  maxArmor,
  repairCost,
  removalCost,
  weapons,
  type Kind,
  type Tower,
} from './battle.ts'
import { maxEnergy, restSeconds } from './crew.ts'
import { scene, icon, workerIcon } from './paint.ts'
import './style.css'

let lastMode: Mode = 'normal'
export function mountDefense(
  host: HTMLElement,
  state: GameState,
  area: Area,
  onDone: (result: { won: boolean; wave: number; kills: number }) => void,
  muted = false,
  still = false,
  layout?: Layout,
): () => void {
  const game = new Battle(state, area, layout)
  game.setMode(lastMode)
  const voice = new Voice()
  const sounds = combatAudio(voice)
  const modes: Record<Mode, string> = { easy: t('입문'), normal: t('표준'), hard: t('도전 난이도') }
  const priorities: Record<Priority, string> = { first: t('선두'), special: t('특수'), strong: t('강적') }
  const listeners = new AbortController()
  const { signal } = listeners
  const kinds = Object.keys(weapons) as Kind[]
  const names = { leaf: t('속사탑'), ice: t('서리탑'), fire: t('화염탑'), arc: t('전격탑') }
  const placementErrors: Record<NonNullable<Placement['error']>, string> = {
    edge: t('맵 안쪽으로 옮겨요.'),
    road: t('길과 샛길은 비워 두세요.'),
    tower: t('다른 탑과 너무 가까워요.'),
    scenery: t('나무와 연못을 피하세요.'),
    home: t('집과 너무 가까워요.'),
    limit: t('탑 개수 한도에 도달했어요.'),
  }
  const tips = {
    leaf: t('4번째 화살은 피해 +75%'),
    ice: t('둔화 · 치유 차단'),
    fire: t('보호막 파괴 · 서리 폭발'),
    arc: t('연쇄 감전 · 포격 취소'),
  }
  const icons = Object.fromEntries(kinds.map((k) => [k, '<img class="sprite" src="' + icon(k) + '" alt="">']))
  const ruby = art('ruby', 18)
  const price = (n: number) => '<span class="td-cost">' + ruby + n + '</span>'
  const durability = (tower: Tower) => t('내구도 {n}', { n: tower.armor + '/' + maxArmor })
  const gauge = '<span class="td-durability" aria-hidden="true"></span>'
  const button = (action: string, text: string, cls = '', label = '') =>
    '<button type="button" class="' +
    cls +
    '" data-td="' +
    action +
    '"' +
    (label ? ' title="' + label + '" aria-label="' + label + '"' : '') +
    '>' +
    text +
    '</button>'
  const crewNames = { mechanic: t('정비사'), ranger: t('개척대원') }
  const phases = {
    ready: t('대기'),
    travel: t('이동 중'),
    work: t('작업 중'),
    return: t('복귀 중'),
    rest: t('휴식 중'),
  }
  const crewCard = (role: keyof typeof crewNames) =>
    button(
      role,
      '<img class="sprite" alt="" src="' +
        workerIcon(role) +
        '"><span>' +
        crewNames[role] +
        '<i class="td-energy"></i></span><strong></strong>',
      'td-worker',
    )
  const reduced = still || matchMedia('(prefers-reduced-motion: reduce)').matches
  const root = document.createElement('div')
  root.className = 'td'
  root.innerHTML = `
    <div class="td-main">
      <div class="td-hud">
        <b class="td-wave">${art('flag', 26)}<span></span></b>
        <b title="${t('집의 내구도')}">${art('cottage', 26)}<span class="td-lives"></span></b>
        <b title="${t('전투 루비')}">${art('ruby', 24)}<span class="td-funds"></span></b>
        <div class="td-steps" aria-hidden="true">${Array.from({ length: waveCount }, (_, i) => '<i>' + ((i + 1) % 5 === 0 ? art('crown', 18) : '') + '</i>').join('')}</div>
        <div class="td-crew">${crewCard('mechanic')}${crewCard('ranger')}</div>
        ${button('help', art('paw', 20) + '<span>' + state.team.length + '</span>', 'td-bonus', t('훈련 효과와 조작법'))}
        ${button('speed', '1×', '', t('전투 속도'))}
        ${button('pause', 'Ⅱ', '', t('일시 정지'))}
      </div>
      <div class="td-field">
        <div class="td-viewport"><div class="td-world">
          <canvas tabindex="0" aria-label="${t('빈 땅에 탑 건설 · 방향키와 Enter')}"></canvas>
          ${game.towers.map((_, i) => button('pad' + i, gauge, 'td-pad')).join('')}
        </div></div>
        <div class="td-threat" role="status" hidden></div>
        <div class="td-alert" role="status" hidden></div>
      </div>
      <div class="td-strip">
        <div class="td-modes" role="group" aria-label="${t('전투 난이도')}"><b>${t('난이도')}</b>${Object.entries(
          modes,
        )
          .map(([key, label]) => button(key, label))
          .join('')}</div>
        <div class="td-tip" role="status"></div>
        <div class="td-placement" hidden>
          ${button('cancelSite', t('취소'))}
          <b role="status"></b>
          ${button('build', t('설치') + price(0), 'td-launch')}
        </div>
        <div class="td-boons" role="group" aria-label="${t('수호의 축복')}" hidden>
          ${button('lives', art('cottage', 22) + '+2 <small></small>', '', t('집 내구도 +2'))}
          ${button('range', art('compass', 22) + t('사거리 {n}', { n: '+12' }), '', t('모든 탑 사거리 +12'))}
          ${button('funds', art('ruby', 22) + '+125', '', t('전투 루비 +125'))}
        </div>
      </div>
      <div class="td-bar">
        <div class="td-deck"></div>
        ${button('bolt', art('bolt', 29) + '<span></span>', 'td-bolt', t('전체 번개 피해와 1초 기절'))}
        ${button('ward', art('shield', 27) + '<span></span>', 'td-ward', t('5초 동안 모든 탑을 포격에서 보호해요.'))}
        <div class="td-remaining"><b></b><span class="td-capacity"></span>${layout ? button('zoom', t('확대')) : ''}</div>
      </div>
      <div class="td-encounter" hidden></div>
    </div>
    <div class="td-shade" hidden></div>`
  host.replaceChildren(root)
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const control = (name: string) => root.querySelector<HTMLButtonElement>('[data-td="' + name + '"]')!
  const main = el('.td-main'),
    screen = el('.td-shade'),
    deck = el('.td-deck')
  const canvas = root.querySelector('canvas')!
  let cursor: Point | undefined
  // A picked site stays put when the finger lifts or the pointer moves to Build.
  let site: Point | undefined
  const sceneView = scene(canvas, game, state.team, reduced)
  const renderGuard = guardView(el('.td-encounter'), game, state.team, voice, reduced)
  const alert = el('.td-alert')
  let announcedWave = 0,
    hideAlertAt = 0
  let clock = 0,
    last = 0,
    frame = 0,
    carry = 0,
    speed = 1
  let picked: Kind = 'leaf',
    selected = -1,
    hover = -1,
    finished = false,
    paused = false
  let notice = '',
    until = 0
  let oldDeck = '',
    oldHud = ''

  function damagedIndex() {
    const stopped = game.towers.findIndex((tower) => tower?.armor === 0)
    return stopped >= 0 ? stopped : game.towers.findIndex((tower) => tower && tower.armor < maxArmor)
  }
  function renderWorker(role: keyof typeof crewNames) {
    const worker = game[role]
    const card = control(role)
    const mechanic = role === 'mechanic'
    const ready = !game.clash && (mechanic ? damagedIndex() >= 0 && worker.available : game.canRemove)
    const status = phases[worker.phase]
    const wait =
      worker.phase === 'rest' ? ' ' + t('{n}초', { n: Math.ceil((1 - worker.progress) * restSeconds) }) : ''
    const prompt = mechanic ? t('탑 선택') : t('철거')
    const label = card.querySelector('strong')!
    const action = ready || (!mechanic && game.tunnel?.open && !game.sealed && worker.available)
    card.disabled = !ready
    card.dataset.phase = worker.phase
    card.dataset.energy = String(worker.energy)
    const meter = card.querySelector<HTMLElement>('.td-energy')!
    meter.style.setProperty('--charge', (worker.energy / maxEnergy) * 100 + '%')
    if (action) {
      label.innerHTML =
        '<span>' +
        prompt +
        (mechanic ? '' : price(removalCost)) +
        '</span>' +
        (worker.phase === 'ready' ? '' : '<small>' + status + wait + '</small>')
    } else label.textContent = status + wait
    const info = [crewNames[role], status + wait, t('에너지 {n}', { n: worker.energy + '/' + maxEnergy })]
    if (action)
      info.push(
        mechanic ? t('손상된 탑을 선택하세요.') : t('샛길 철거') + ' · ' + t('전투 루비') + ' ' + removalCost,
      )
    card.title = info.join(' · ')
    card.setAttribute('aria-label', card.title)
  }
  function renderDeck() {
    const tower = game.towers[selected]
    const key = [selected, tower?.level, tower?.priority, picked].join()
    if (oldDeck !== key) {
      oldDeck = key
      deck.classList.toggle('td-detail', !!tower)
      if (tower) {
        const { kind, level } = tower
        deck.innerHTML = `
          ${button('priority', icons[kind] + '<span>' + names[kind] + ' · ' + level + '<small>◎ ' + priorities[tower.priority] + ' ↻</small></span>', 'td-current', t('표적 변경') + ' · ' + priorities[tower.priority])}
          ${button('upgrade', level === 3 ? t('최고 단계') : t('강화') + price(upgradeCost(tower)), 'td-up')}
          ${button('repair', t('파견') + '<span class="td-cost"></span>', 'td-repair')}
          ${button('sell', t('회수') + price(game.saleProceeds(tower)))}
          ${button('cancel', '×', '', t('탑 선택 해제'))}`
      } else {
        deck.innerHTML = kinds
          .map((k) =>
            button(
              k,
              icons[k] + '<span>' + names[k] + price(weapons[k].cost) + '</span>',
              k === picked ? 'td-picked' : '',
            ),
          )
          .join('')
        for (const kind of kinds) control(kind).setAttribute('aria-pressed', String(kind === picked))
      }
    }
    if (tower) {
      control('upgrade').disabled = tower.level === 3 || game.funds < upgradeCost(tower)
      const repair = control('repair')
      const cost = game.mechanic.job?.target === tower ? game.mechanic.job.fee : repairCost(tower)
      repair.disabled = !game.canRepair(selected)
      if (repair.dataset.cost !== String(cost) || repair.dataset.armor !== String(tower.armor)) {
        repair.dataset.armor = String(tower.armor)
        repair.dataset.cost = String(cost)
        el('.td-repair .td-cost').innerHTML = cost ? ruby + cost : tower.armor + '/' + maxArmor
        const label = [t('정비사 파견'), durability(tower)]
        if (cost) label.push(t('전투 루비') + ' ' + cost)
        repair.setAttribute('aria-label', label.join(' · '))
        repair.title = label.join(' · ')
      }
      const sale = el('[data-td=sell] .td-cost')
      const proceeds = String(game.saleProceeds(tower))
      if (sale.textContent !== proceeds) sale.innerHTML = ruby + proceeds
      control('sell').disabled = !game.canSell(selected)
    } else for (const k of kinds) control(k).classList.toggle('td-short', game.funds < weapons[k].cost)
    game.towers.forEach((tw, i) => {
      const pad = control('pad' + i)
      pad.hidden = !tw
      if (tw) {
        pad.style.cssText = sceneView.position(tw)
        pad.dataset.armor = String(tw.armor)
        pad.setAttribute(
          'aria-label',
          t('{n}번 {tower} {level}단계', { n: i + 1, tower: names[tw.kind], level: tw.level }) +
            ' · ' +
            durability(tw),
        )
      }
    })
    el('.td-capacity').textContent = t('탑 {n}', {
      n: game.towers.filter(Boolean).length + '/' + game.towers.length,
    })
  }
  function hint() {
    const tower = game.towers[selected]
    if (tower && tower.armor < maxArmor) {
      const worker = game.mechanic
      const missing = repairCost(tower) - game.funds
      const status = tower.disabled
        ? t('정지 · {n}초 후 비상 가동', { n: Math.ceil(tower.disabled) })
        : tower.armor === 0
          ? t('비상 가동 · 공격 속도 50%')
          : t('공격 간격 +35%')
      const detail =
        worker.job?.target === tower
          ? t('정비사') + ' ' + phases[worker.phase]
          : worker.job
            ? t('다른 탑 정비 중')
            : !worker.energy
              ? t('에너지 부족')
              : missing > 0
                ? t('루비가 {n}개 더 필요해요.', { n: missing })
                : t('정비사 파견')
      return [durability(tower), status, detail].join(' · ')
    }
    if (notice) return tower ? durability(tower) + ' · ' + notice : notice
    if (tower)
      return (
        durability(tower) +
        ' · ' +
        t('공격 {n}', { n: game.attack(tower.kind, tower.level) }) +
        (tower.level < 3 ? ' → ' + game.attack(tower.kind, tower.level + 1) : '') +
        ' · ' +
        t('사거리 {n}', { n: game.range(tower.kind, tower.level) }) +
        ' · ' +
        tips[tower.kind]
      )
    if (game.phase === 'prep' || !game.towers.some(Boolean)) return t('자리를 고른 뒤 설치를 눌러요.')
    if (game.preview.includes('boss')) return t('{boss} 등장! 동료까지 뚫리면 패배해요.', { boss: area.boss })
    if (game.wave === 1) return t('지은 탑을 누르면 강화할 수 있어요.')
    if (game.preview.includes('healer')) return t('치유사는 서리로 치유를 막아요.')
    if (game.preview.includes('shell')) return t('방패병은 화염탑에 약해요.')
    if (game.wave === 2) return t('적이 모이면 번개를 눌러 모두 기절시키세요.')
    if (game.preview.includes('wing')) return t('빠른 적은 서리탑으로 늦춰요.')
    if (game.preview.includes('rock')) return t('단단한 적에게는 강화한 속사탑이 좋아요.')
    return t('적을 처치하면 전투 루비를 얻어요.')
  }
  function announceWave() {
    announcedWave = game.wave
    const boss = game.preview.includes('boss')
    const title = t(boss ? '보스 웨이브 {n}' : '웨이브 {n}', { n: game.wave })
    const reward = game.wave > 1 ? '<span>' + ruby + '+' + game.waveReward + '</span>' : ''
    alert.className = 'td-alert' + (boss ? ' td-boss' : '') + (reduced ? ' td-quiet' : '')
    const stars = reduced
      ? ''
      : Array.from({ length: boss ? 16 : 10 }, (_, i) => {
          const x = (i % 2 ? 1 : -1) * (3.8 + (i % 5) * 0.75)
          return (
            '<i style="--x:' + x + 'em;--y:' + (((i * 3) % 7) - 2) + 'em;--delay:' + (i % 4) * 0.04 + 's"></i>'
          )
        }).join('')
    alert.innerHTML = `<div class="td-flare">${stars}
      <div class="td-ribbon">${art(boss ? 'crown' : 'flag', 38)}${title}</div>
      <div class="td-prize">${boss ? area.boss : ''}${reward}</div>
    </div>`
    alert.hidden = false
    hideAlertAt = clock + (boss ? 1.65 : 1.25)
    if (boss) {
      voice.tone(150, 0, 0.58, 0.17, 'sine', 36)
      voice.tone(196, 0, 0.32, 0.055, 'sawtooth', 98)
      voice.tone(147, 0.18, 0.56, 0.09, 'triangle', 73)
      voice.tone(294, 0.18, 0.58, 0.06, 'triangle', 147)
    } else voice.fanfare(2, 0)
  }
  function update() {
    if (game.phase === 'won' || game.phase === 'lost') {
      finished = true
      onDone({ won: game.phase === 'won', wave: game.wave, kills: game.kills })
      return
    }
    if (notice && clock > until) notice = ''
    const fight = game.phase === 'fight'
    renderGuard()
    if (fight && announcedWave !== game.wave) announceWave()
    if (!alert.hidden && clock >= hideAlertAt) {
      alert.hidden = true
      alert.replaceChildren()
    }
    const seconds = Math.ceil(game.boonSeconds)
    const ward = Math.ceil(game.ward),
      cooldown = Math.ceil(game.wardCooldown)
    const targeted = game.enemies.some((e) => e.aim) && !ward
    const danger = targeted
      ? '포격 조준! 번개나 방벽으로 막으세요.'
      : game.tunnel && !game.sealed && !game.ranger.job
        ? game.tunnel.open
          ? game.funds < removalCost
            ? '샛길 개통! 루비가 부족해요.'
            : !game.ranger.energy
              ? '에너지 부족'
              : '샛길 개통! 개척대원을 파견하세요.'
          : '굴착 중! 굴착꾼을 처치하세요.'
        : selected < 0 && damagedIndex() >= 0 && game.mechanic.available
          ? '손상된 탑을 선택하세요.'
          : ''
    const placement = site && game.placement(site)
    const key = [
      !!site,
      placement?.error,
      ...[game.mechanic, game.ranger].map((worker) => [
        worker.phase,
        worker.energy,
        worker.phase === 'rest' ? Math.ceil((1 - worker.progress) * restSeconds) : 0,
      ]),
      game.tunnel?.open,
      game.wave,
      game.mode,
      ward,
      cooldown,
      danger,
      game.sealed,
      game.towers[selected]?.priority,
      game.towers.map((tw) => tw?.armor).join(','),
      Math.ceil(game.towers[selected]?.disabled ?? 0),
      game.phase,
      game.lives,
      !!game.clash,
      game.reach,
      seconds,
      game.funds,
      game.remaining,
      Math.ceil(game.cooldown),
      !!game.enemies.length,
      picked,
      selected,
      game.towers[selected]?.level,
      notice,
    ].join()
    if (key === oldHud) return
    oldHud = key
    for (const section of ['.td-field', '.td-strip', '.td-bar']) el(section).inert = !!game.clash
    control('speed').disabled = !!game.clash
    renderWorker('mechanic')
    renderWorker('ranger')
    el('.td-wave span').textContent = game.wave + '/' + waveCount
    el('.td-steps')
      .querySelectorAll('i')
      .forEach((step, i) => {
        step.className = i + 1 === game.wave ? 'td-now' : i + 1 < game.wave ? 'td-done' : ''
      })
    el('.td-lives').textContent = String(game.lives)
    el('.td-funds').textContent = String(game.funds)
    el('.td-modes').hidden = fight
    if (!fight)
      for (const key of Object.keys(modes)) control(key).setAttribute('aria-pressed', String(key === game.mode))
    const threat = el('.td-threat')
    const alertInStrip = fight && !seconds && selected < 0 && !notice && !site
    threat.hidden = !targeted || alertInStrip
    threat.textContent = targeted ? t(danger) : ''
    el('.td-ward span').textContent = cooldown ? t('{n}초', { n: cooldown }) : t('방벽')
    control('ward').disabled = !fight || !!cooldown
    control('ward').classList.toggle('urgent', targeted && !cooldown)
    el('.td-boons').hidden = !seconds
    const tip = el('.td-tip')
    tip.hidden = !!seconds || !!site
    el('.td-placement').hidden = !placement
    if (placement) {
      const cost = weapons[picked].cost
      const missing = cost - game.funds
      const label = el('.td-placement b')
      label.textContent = placement.error
        ? placementErrors[placement.error]
        : missing > 0
          ? t('루비가 {n}개 더 필요해요.', { n: missing })
          : names[picked] + ' · ' + t('사거리 {n}', { n: game.range(picked) })
      label.classList.toggle('td-blocked', !!placement.error || missing > 0)
      control('build').disabled = !game.canBuild || !!placement.error || missing > 0
      el('.td-placement .td-cost').innerHTML = ruby + cost
    }
    tip.classList.toggle('td-danger', alertInStrip && !!danger)
    if (seconds) el('.td-boons small').textContent = t('자동 {n}초', { n: seconds })
    else if (alertInStrip && danger) tip.textContent = t(danger)
    else if (alertInStrip && ward) tip.textContent = t('방벽 {n}초', { n: ward })
    else tip.textContent = hint()
    el('.td-bolt span').textContent =
      game.cooldown > 0 ? t('{n}초', { n: Math.ceil(game.cooldown) }) : t('번개')
    control('bolt').disabled = !fight || !!game.cooldown || !game.enemies.length
    el('.td-remaining b').textContent = t('남은 적 {n}', { n: game.remaining })
    renderDeck()
  }
  function modal(body: string) {
    main.inert = true
    screen.hidden = false
    screen.innerHTML = '<div class="td-sheet">' + body + '</div>'
    screen.querySelector('button')?.focus({ preventScroll: true })
  }
  function close() {
    main.inert = false
    screen.hidden = true
    screen.replaceChildren()
    paused = false
  }
  function pause(help = false) {
    paused = true
    voice.stop()
    const line = (id: string, text: string) => '<p>' + art(id, 26) + text + '</p>'
    modal(
      '<h2>' +
        t(help ? '훈련 효과와 조작법' : '일시 정지') +
        '</h2>' +
        '<strong>' +
        t('전투 난이도') +
        ' · ' +
        modes[game.mode] +
        '</strong>' +
        guide(game.region, area.boss) +
        line('hammer', t('자리를 고른 뒤 설치를 눌러요.')) +
        line(
          'paw',
          t('본부 방어전') +
            ' · ' +
            t('공격 {n}', { n: game.guard.attack }) +
            ' · ' +
            t('방어 {n}', { n: game.guard.defense }),
        ) +
        '<small>' +
        t('탑 공격력은 강화로만 올라요. 본부에 도착한 적은 동료가 막아요.') +
        '</small>' +
        '<small>' +
        t('검은 공격, 방패는 방어, 번개는 둘 다, 별은 공격 2배예요. 같은 그림 2개는 1.5배, 3개는 3배예요.') +
        '</small>' +
        '<small>' +
        t('처치하면 더블은 전투 루비 3개, 트리플은 12개를 더 받아요.') +
        '</small>' +
        '<small>' +
        t('적이 살아남으면 남은 체력의 절반으로 반격해요. 방어가 충분하면 피해 없이 막아요.') +
        '</small>' +
        line('ruby', t('발견한 재료 한 종류당 시작 루비 +5 (현재 +{n})', { n: game.supplies })) +
        line('flower', t('배치한 장식 한 종류당 집 내구도 +1 (현재 +{n})', { n: game.garden })) +
        line(
          'stormBlade',
          t('폭풍 장비 {n}개 · 번개 피해 {hit}, 재사용 {sec}초', {
            n: game.storm,
            hit: game.lightning,
            sec: game.recharge,
          }),
        ) +
        (masteryIds.some((id) => game.perks[id])
          ? line(
              'pad',
              t('훈련 특전') +
                ' · ' +
                masteryIds
                  .filter((id) => game.perks[id])
                  .map(masteryText)
                  .join(' / '),
            )
          : '') +
        '<small>' +
        t('전투 루비는 이번 전투에서만 써요. 가방의 재료는 줄지 않아요.') +
        '</small>' +
        '<small>' +
        t('탑을 눌러 강화하거나 비용의 80%를 돌려받으세요. 5·10차 보스는 반드시 막아야 해요.') +
        '</small>' +
        '<small>' +
        t('3·6차 후 6초 안에 축복을 고르세요. 시간이 지나면 집 내구도 +2를 받아요.') +
        '</small>' +
        button('resume', t('계속하기'), 'td-launch'),
    )
  }
  function flash(text: string) {
    notice = text
    until = clock + 2.4
  }
  function act(action: string, position?: Point) {
    if (finished || signal.aborted) return
    if (!muted) voice.unlock()
    notice = ''
    cursor = undefined
    hover = -1
    if (action === 'resume') close()
    else if (paused) return
    else if (action === 'pause' || action === 'help') pause(action === 'help')
    else if (game.clash) return
    else if (action === 'lives' || action === 'range' || action === 'funds') {
      game.choose(action)
      voice.hit(4)
    } else if (!game.canBuild) return
    else if (action === 'easy' || action === 'normal' || action === 'hard') {
      if (game.phase === 'prep') {
        lastMode = action
        game.setMode(action)
      }
    } else if (action === 'priority') {
      const tower = game.towers[selected]
      if (tower) {
        tower.priority =
          tower.priority === 'first' ? 'special' : tower.priority === 'special' ? 'strong' : 'first'
        flash(t('표적 변경') + ' · ' + priorities[tower.priority])
      }
    } else if (action === 'ward') {
      game.defend()
    } else if (action === 'speed') {
      speed = (speed % 3) + 1
      control('speed').textContent = speed + '×'
    } else if (action === 'zoom' && layout) {
      const viewport = el('.td-viewport')
      const world = el('.td-world')
      const zoomed = viewport.classList.toggle('td-zoomed')
      world.style.minWidth = zoomed ? layout.columns * 42 + 'px' : ''
      world.style.minHeight = zoomed ? layout.rows * 42 + 'px' : ''
      const x = (world.clientWidth - viewport.clientWidth) / 2
      const y = (world.clientHeight - viewport.clientHeight) / 2
      viewport.scrollTo(x, y)
      control('zoom').textContent = t(zoomed ? '축소' : '확대')
    } else if (action === 'bolt') {
      game.cast()
      voice.tone(165, 0, 0.32, 0.11, 'triangle', 48)
    } else if (action === 'leaf' || action === 'ice' || action === 'fire' || action === 'arc') {
      picked = action
      selected = -1
      flash(
        tips[picked] +
          ' · ' +
          t('공격 {n}', { n: game.attack(picked) }) +
          ' · ' +
          t('사거리 {n}', { n: game.range(picked) }),
      )
    } else if (action === 'place' && position) {
      selected = -1
      site = game.placement(position).point
    } else if (action === 'build' || action === 'cancelSite') {
      // Recheck the site and funds in Battle.build: a tunnel may have opened since the tap.
      if (action === 'cancelSite' || (site && game.build(site, picked))) {
        site = undefined
        canvas.focus({ preventScroll: true })
      }
    } else if (action.startsWith('pad')) {
      site = undefined
      const i = Number(action.slice(3))
      if (game.towers[i]) selected = selected === i ? -1 : i
    } else if (action === 'mechanic') {
      site = undefined
      selected = damagedIndex()
      if (layout && selected >= 0 && el('.td-viewport').classList.contains('td-zoomed'))
        control('pad' + selected).scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else if (action === 'ranger') {
      if (game.dispatchRemoval()) voice.hit(2)
    } else if (action === 'repair') {
      if (game.dispatchRepair(selected)) voice.hit(2)
    } else if (action === 'upgrade') game.upgrade(selected)
    else {
      if (action === 'sell') game.sell(selected)
      selected = -1
    }
    update()
  }
  root.addEventListener(
    'click',
    (e) => {
      const action = (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.td
      if (action) act(action)
      else if (e.target === canvas) act('place', sceneView.pointer(e))
    },
    { signal },
  )
  const preview = (e: PointerEvent) => {
    if (!paused && selected < 0 && !site) cursor = sceneView.pointer(e)
  }
  canvas.addEventListener('pointermove', preview, { signal })
  canvas.addEventListener('pointerdown', preview, { signal })
  for (const event of ['pointercancel', 'pointerleave', 'blur'])
    canvas.addEventListener(
      event,
      () => {
        cursor = undefined
      },
      { signal },
    )
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && site && !paused) {
        e.preventDefault()
        act('cancelSite')
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      const direction = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.code)
      if (direction >= 0) {
        e.preventDefault()
        const step = layout ? cellSize : e.shiftKey ? 1 : 5
        const p = site ?? cursor ?? game.placement({ x: game.width / 2, y: game.height / 2 }).point
        const x = Math.max(14, Math.min(game.width - 14, p.x + [-step, step, 0, 0][direction]))
        const y = Math.max(14, Math.min(game.height - 14, p.y + [0, 0, -step, step][direction]))
        act('place', { x, y })
      } else if ((site || cursor) && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault()
        if (!e.repeat) act(site ? 'build' : 'place', cursor)
      }
    },
    { signal },
  )
  game.towers.forEach((_, i) => {
    const pad = control('pad' + i)
    pad.addEventListener(
      'pointerenter',
      (e) => {
        if (e.pointerType === 'mouse') {
          hover = i
          cursor = undefined
        }
      },
      { signal },
    )
    pad.addEventListener(
      'pointerleave',
      () => {
        hover = -1
      },
      { signal },
    )
  })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && !paused && game.phase === 'fight') pause()
      last = 0
    },
    { signal },
  )
  game.effect = (fx) => {
    sceneView.emit(fx, clock)
    sounds(fx, clock)
  }
  function draw() {
    const tower = selected >= 0 ? selected : site ? -1 : hover
    const point = site ?? cursor
    sceneView.draw(clock, tower, picked, point && tower < 0 ? game.placement(point) : undefined)
  }
  const observer = new ResizeObserver(() => {
    sceneView.resize()
    game.towers.forEach((tw, i) => {
      if (tw) control('pad' + i).style.cssText = sceneView.position(tw)
    })
    draw()
  })
  observer.observe(el('.td-world'))
  function animate(now: number) {
    if (finished || signal.aborted) return
    const dt = last ? Math.max(0, Math.min(0.1, (now - last) / 1000)) : 0
    last = now
    if (!paused && !document.hidden) {
      clock += dt
      if (game.phase === 'fight') {
        carry += dt * speed
        while (carry >= 1 / 60 && game.phase === 'fight') {
          game.tick(1 / 60, speed)
          carry -= 1 / 60
        }
      }
      update()
      if (finished) return
    }
    draw()
    frame = requestAnimationFrame(animate)
  }
  update()
  frame = requestAnimationFrame(animate)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    listeners.abort()
    voice.stop()
    root.remove()
  }
}
