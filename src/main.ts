import './style.css'
import { initPwa, renderPwa } from './pwa'
import { t, detectLanguage, setLanguage, isLanguage, readyForCanvas } from './i18n'
import './panels.css'
import { initIsland, renderWorld } from './world'
import {
  displayName,
  createState,
  teamPower,
  loadState,
  dispatch,
  AREAS,
  ITEMS,
  SPECIES,
  levelInfo,
  suggestedLevel,
  type Action,
  type Difficulty,
  type GameState,
} from './progress/index'
import { cleanName, today } from './progress/state'
import { playable, resizeLayout } from './progress/island'
import { mapPanel, nextTool, editLayout, type Tool } from './map-editor'
import type { Layout, Part } from './progress/types'
import { art, btn, byId, cash, tag } from './ui'
import type { TrainingResult } from './games/index'
import type { Hands } from './games/rhythm'
import type { Tracking } from './games/tracking'
import { game, playerPanel, screen, rewards, type Panel } from './panels'
import { Voice } from './sound'
import { podium, reveal } from './reveal'
import {
  read,
  write,
  save,
  exportSave,
  importSave,
  currentPlayer,
  loadPlayer,
  players,
  choosePlayer,
  addPlayer,
} from './storage'

const dialog = byId('popup') as HTMLDialogElement
const uploader = byId('upload') as HTMLInputElement
const toast = byId('toast')
const preferred = read('brain-isles-language')
setLanguage(
  isLanguage(preferred)
    ? preferred
    : detectLanguage(navigator.languages.length ? navigator.languages : [navigator.language]),
)
let player = currentPlayer()
let state = loadPlayer(player) ?? createState()
let unsaved = false
let muted = read('muted') === '1'
let still = read('still') === '1'
let difficulty: Difficulty | 0 = 0
let edit: string | null = null,
  route = ''
let dispose: (() => void) | undefined
let pending: GameState | undefined
const currentMap = () => state.island.layouts[state.island.current]
let brush: Tool = nextTool(currentMap())
let undoStacks: Layout[][] = state.island.layouts.map(() => [])
let zoomMap = false
let defendingCustom = false
let enteredFullscreen = false
let clock: number,
  session = 0
const uiVoice = new Voice()
function chime(notes = [640]) {
  if (muted) return
  uiVoice.unlock()
  notes.forEach((hz, i) => uiVoice.tone(hz, i * 0.09, 0.2, 0.075))
}
function notify(message: string) {
  clearTimeout(clock)
  ;(dialog.open ? dialog : document.body).append(toast)
  toast.textContent = message
  toast.classList.add('visible')
  clock = window.setTimeout(() => toast.classList.remove('visible'), 2700)
}
function refresh() {
  document.body.classList.toggle('still', still)
  renderWorld(state, edit, muted)
}
function persist() {
  refresh()
  unsaved = !save(state, player)
  if (unsaved) notify(t('자동 저장을 할 수 없어요. 설정에서 파일로 내보내 주세요.'))
}
function act(action: Action) {
  const result = dispatch(state, action)
  state = result.state
  if (result.ok) persist()
  else notify(result.message)
  return result
}
function stop() {
  if (enteredFullscreen) {
    enteredFullscreen = false
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }
  session++
  dispose?.()
  dispose = undefined
}
function home() {
  stop()
  edit = null
  route = ''
  dialog.close()
  dialog.replaceChildren()
  refresh()
}
function show(panel: Panel, mode = '') {
  stop()
  const { title, icon, back, content, wide } = panel
  const head =
    (back ? btn(back, '‹', 'close', false, t('뒤로')) : '') +
    art(icon, 37) +
    '<h1 id="heading" tabindex="-1">' +
    title +
    '</h1>' +
    (mode.startsWith('training') && document.fullscreenEnabled
      ? btn('fullscreen', '⛶', 'close expand', false, t('전체 화면 전환'))
      : '') +
    btn(
      'close',
      '×',
      'close exit',
      false,
      route === 'defending' ? t('방어전 나가기') : mode === 'training' ? t('훈련 나가기') : t('닫기'),
    )
  dialog.className = (wide ? 'wide ' : '') + mode
  dialog.innerHTML = '<div class="panelHead">' + head + '</div><section>' + content + '</section>'
  if (!dialog.open) dialog.showModal()
  byId('heading').focus({ preventScroll: true })
}
function celebrate(panel: Panel) {
  show(panel, 'celebrate')
  dispose = reveal(dialog, muted, still)
}
function open(page: string, preserve = false) {
  const y = preserve ? dialog.querySelector('section')?.scrollTop : 0
  if (edit) {
    edit = null
    refresh()
  }
  route = page
  if (page === 'players') show(playerPanel(player, players(player, state)))
  else if (page === 'map') {
    const old = preserve && dialog.querySelector('.map-scroll')
    const left = old ? old.scrollLeft : 0
    const top = old ? old.scrollTop : 0
    if (!preserve) {
      zoomMap = false
      brush = nextTool(currentMap())
    }
    show(mapPanel(state, brush, !!undoStacks[state.island.current].length, zoomMap), 'map-editor')
    if (zoomMap) dialog.querySelector('.map-scroll')?.scrollTo(left, top)
  } else show(screen(state, page, muted, still, difficulty))
  if (page === 'settings') renderPwa()
  if (y) dialog.querySelector('section')!.scrollTop = y
}
function exit() {
  if (route === 'defending') open(defendingCustom ? 'map' : 'explore')
  else if (route === 'play') open('games')
  else home()
}
async function play(id: string) {
  route = 'play'
  const name = game(id).name
  show(
    {
      title: name,
      icon: 'pad',
      content: '<div id="stage">' + t('훈련 준비 중…') + '</div>',
      wide: true,
    },
    'training',
  )
  const token = session
  try {
    const [{ mountGame }] = await Promise.all([import('./games/index'), readyForCanvas('training')])
    if (token !== session) return
    const host = byId('stage')
    const heading = byId('heading')
    const selector = document.createElement('select')
    selector.className = 'training-level'
    let phase: 'intro' | 'running' | 'finished' = 'intro'
    let level: Difficulty
    let hands: Hands | undefined
    const tracking: Partial<Tracking> = {}
    let cleanup: (() => void) | undefined
    dispose = () => cleanup?.()

    function syncLevels() {
      const auto = suggestedLevel(state, id)
      const label = t(phase === 'finished' ? '다음 난이도' : '난이도')
      selector.setAttribute('aria-label', label)
      selector.title = phase === 'running' ? t('단계를 바꾸면 처음부터 다시 시작해요.') : label
      selector.replaceChildren(
        ...[0, 1, 2, 3, 4, 5].map((value) => {
          const label = value ? t('{n}단계', { n: value }) : t('맞춤 {n}단계', { n: auto })
          const reset = phase === 'running' && (value || auto) !== level
          return new Option(
            reset ? label + ' · ' + t('다시 시작') : label,
            String(value),
            false,
            value === difficulty,
          )
        }),
      )
    }
    function start(autoStart: boolean) {
      if (token !== session) return
      cleanup?.()
      level = difficulty || suggestedLevel(state, id)
      const boss = AREAS.find((a) => a.id === state.pendingBoss && a.game === id)
      heading.textContent = name + (boss ? ' · ' + t('목표 {n}점', { n: boss.score }) : '')
      phase = 'intro'
      heading.after(selector)
      syncLevels()
      host.replaceChildren()
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      cleanup = mountGame(host, id, level, seed, finish, muted, still, {
        autoStart,
        tracking,
        onTrackingChange: (change) => Object.assign(tracking, change),
        hands,
        onHandsChange: (custom) => {
          hands = custom
        },
        onStart: () => {
          phase = 'running'
          syncLevels()
        },
      })
    }
    function finish(answer: TrainingResult) {
      if (token !== session || phase === 'finished') return
      phase = 'finished'
      cleanup?.()
      cleanup = undefined
      let content: string
      if (answer.active) {
        const before = state
        const result = act({
          type: 'play',
          game: id,
          difficulty: level,
          score: answer.score,
          accuracy: answer.accuracy,
          bestCombo: answer.bestCombo,
          chains: answer.chains,
        })
        if (!result.ok) {
          open('games')
          notify(result.message)
          return
        }
        content = rewards(result, before, id, answer.score, answer.detail, answer.bestCombo).content
      } else {
        content =
          '<div class="training-idle">' +
          art('pad', 66) +
          '<h2>' +
          t('입력 대기 시간 종료') +
          '</h2><p>' +
          t('훈련 중 입력이 없어 기록과 보상이 남지 않았어요.') +
          '</p></div>'
      }
      // Only replace the playfield. The dialog and its fullscreen session stay mounted.
      heading.textContent = t('{game} 결과', { game: name }) + ' · ' + t('{n}단계', { n: level })
      host.innerHTML =
        '<div class="training-results"><div class="training-summary">' +
        content +
        '</div><div class="training-retry"><label>' +
        t('다음 난이도') +
        '</label><button type="button" class="training-restart">' +
        t('다시 시작') +
        ' <span aria-hidden="true">▶</span></button></div></div>'
      syncLevels()
      host.querySelector('.training-retry label')!.append(selector)
      const restart = host.querySelector<HTMLButtonElement>('.training-restart')!
      restart.onclick = () => {
        if (phase === 'finished') start(true)
      }
      if (answer.active) cleanup = reveal(host, muted, still, false)
      restart.focus({ preventScroll: true })
    }
    selector.onchange = () => {
      if (token !== session) return
      difficulty = Number(selector.value) as Difficulty | 0
      if (phase === 'finished') return
      if ((difficulty || suggestedLevel(state, id)) !== level) start(phase === 'running')
      else host.querySelector('canvas')?.focus({ preventScroll: true })
    }
    start(false)
  } catch (err) {
    console.error(err)
    if (token === session) {
      open('games')
      notify(t('훈련 화면을 불러오지 못했어요. 다시 열어 주세요.'))
    }
  }
}
async function defend(id: string) {
  const custom = id === 'custom'
  const area = custom ? AREAS[0] : AREAS.find((a) => a.id === id)
  if (!area || (custom ? !playable(currentMap(), state.island.parts.pad) : teamPower(state, area) < area.power))
    return
  defendingCustom = custom
  route = 'defending'
  show(
    {
      title: custom ? t('나만의 맵') : area.name + ' · ' + t('섬 방어전'),
      icon: 'shield',
      content: '<div id="stage">' + t('전투 준비 중…') + '</div>',
      wide: true,
    },
    'training battlefield',
  )
  const token = session
  try {
    const [{ mountDefense }] = await Promise.all([import('./defense/index'), readyForCanvas('defense')])
    if (token !== session) return
    const host = byId('stage')
    host.replaceChildren()
    dispose = mountDefense(
      host,
      state,
      area,
      ({ won, wave, kills }) => {
        if (token !== session) return
        route = 'results'
        const info = '<p class="hint">' + t('{wave}번째 공격 · 적 {kills}마리 처치', { wave, kills }) + '</p>'
        const actions =
          '<div class="line">' +
          (custom ? btn('map', t('맵 편집'), 'action') : btn('explore', t('탐험 지도'), 'action')) +
          btn('defense:' + id, t('재도전'), 'action primary') +
          '</div>'
        if (custom) {
          show({
            title: t('나만의 맵'),
            icon: 'hammer',
            back: 'map',
            content:
              '<div class="center">' +
              art(won ? 'crown' : 'shield', 84) +
              '<h2>' +
              t(won ? '방어 성공!' : '방어 실패') +
              '</h2>' +
              info +
              '<p class="hint">' +
              t('연습 전투는 지역 기록과 보상에 영향을 주지 않아요.') +
              '</p>' +
              actions +
              '</div>',
          })
          return
        }
        if (!won) {
          show({
            title: t('방어 실패'),
            icon: area.icon,
            back: 'explore',
            content:
              '<div class="center">' +
              art('shield', 80) +
              '<h2>' +
              area.name +
              '</h2>' +
              info +
              '<p class="hint">' +
              t('장비와 동료는 그대로예요. 배치를 바꿔 다시 도전해 보세요.') +
              '</p>' +
              actions +
              '</div>',
          })
          return
        }
        const before = state
        const r = act({ type: 'defend', id })
        if (!r.ok || !r.loot) {
          open('explore')
          notify(r.message)
          return
        }
        const loot = r.loot
        const prizes = Object.entries(loot.items).map(([k, count]) => ({
          ...ITEMS.find((i) => i.id === k)!,
          count,
          fresh: !before.codex.includes(k),
        }))
        celebrate({
          title: r.message,
          icon: area.icon,
          back: 'explore',
          content:
            podium(prizes, 'chest', t('방어 성공!')) +
            info +
            '<div class="line">' +
            tag('+' + loot.xp + ' XP') +
            cash(loot.coins, loot.shards) +
            '</div>' +
            (loot.bonuses?.length ? '<p class="hint">' + loot.bonuses.join(' · ') + '</p>' : '') +
            actions,
        })
      },
      muted,
      still || matchMedia('(prefers-reduced-motion: reduce)').matches,
      custom ? currentMap() : undefined,
    )
  } catch (err) {
    console.error(err)
    if (token === session) {
      open('explore')
      notify(t('전투를 열 수 없어요. 다시 시도해 주세요.'))
    }
  }
}
function nameTaken(name: string, includeCurrent = false) {
  return players(player, state).some(
    ({ id, state: other }) =>
      (includeCurrent || id !== player) && displayName(other).toLowerCase() === name.toLowerCase(),
  )
}
function switchPlayer(id?: string) {
  const error = t('플레이어를 전환하지 못했어요. 저장 공간을 확인해 주세요.')
  let next: GameState | undefined
  if (!id) {
    const name = cleanName((byId('newPlayer') as HTMLInputElement).value)
    if (!name) return notify(t('이름을 입력해 주세요.'))
    if (nameTaken(name, true)) return notify(t('이미 사용 중인 이름이에요.'))
    next = { ...createState(), name, customName: true }
  } else next = loadPlayer(id)
  if (!next) return notify(error)
  if ((unsaved || !loadPlayer(player)) && !save(state, player)) return notify(error)
  id ??= addPlayer(next)
  if (!id || !choosePlayer(id)) return notify(error)
  player = id
  state = next
  unsaved = false
  pending = undefined
  difficulty = 0
  undoStacks = state.island.layouts.map(() => [])
  brush = nextTool(currentMap())
  home()
  resetDaily()
}
function run(command: string) {
  const [type, id, index] = command.split(':')
  if (type !== 'sound' && type !== 'toggle') chime()
  switch (type) {
    case 'newPlayer':
      open('players')
      byId('newPlayer').focus()
      break
    case 'addPlayer':
      switchPlayer()
      break
    case 'switchPlayer':
      switchPlayer(id)
      break
    case 'close':
      exit()
      break
    case 'language': {
      if (!isLanguage(id)) break
      const input = byId('nickname') as HTMLInputElement
      const draft = input.value !== displayName(state) ? input.value : null
      setLanguage(id)
      write(id, 'brain-isles-language')
      initIsland()
      refresh()
      open('settings', true)
      if (draft !== null) (byId('nickname') as HTMLInputElement).value = draft
      dialog
        .querySelector<HTMLButtonElement>('[data-action="language:' + id + '"]')
        ?.focus({ preventScroll: true })
      break
    }
    case 'fullscreen':
      // Return keyboard input to the game after using the toolbar.
      if (route === 'play') dialog.querySelector('canvas')?.focus({ preventScroll: true })
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      else {
        const token = session
        void document.documentElement
          .requestFullscreen()
          .then(() => {
            if (session === token) enteredFullscreen = true
            else if (document.fullscreenElement) void document.exitFullscreen()
          })
          .catch(() => notify(t('전체 화면을 사용할 수 없어요.')))
      }
      break
    case 'slot':
      if (act({ type: 'selectMap', index: Number(id) }).ok) open('map')
      break
    case 'zoomMap':
      zoomMap = !zoomMap
      open('map', true)
      break
    case 'brush':
      brush = id as Tool
      open('map', true)
      break
    case 'size':
    case 'cell':
    case 'undoMap':
    case 'clearMap':
    case 'sampleMap': {
      if (type === 'cell' && !brush) break
      const layout = currentMap()
      const { parts, current } = state.island
      const history = undoStacks[current]
      const draft =
        type === 'undoMap'
          ? history.at(-1)
          : type === 'size'
            ? resizeLayout(
                layout,
                layout.columns + (id === 'columns' ? Number(index) : 0),
                layout.rows + (id === 'rows' ? Number(index) : 0),
              )
            : editLayout(layout, parts, type, brush, Number(id))
      if (!draft) {
        notify(
          t(
            type === 'size'
              ? '줄어드는 영역의 부품을 먼저 회수하세요.'
              : '배치할 수 있는 칸과 남은 부품을 확인하세요.',
          ),
        )
        break
      }
      if (!act({ type: 'layout', layout: draft }).ok) break
      if (type === 'undoMap') history.pop()
      else {
        history.push(layout)
        if (history.length > 60) history.shift()
      }
      if (type === 'cell' && brush === 'road' && draft.path.length > parts.road) brush = 'home'
      else if (type !== 'size' && (type !== 'cell' || brush === 'gate' || brush === 'home'))
        brush = nextTool(draft)
      open('map', true)
      if (type === 'cell')
        dialog
          .querySelector<HTMLButtonElement>('[data-action="cell:' + id + '"]')
          ?.focus({ preventScroll: true })
      break
    }
    case 'part': {
      const r = act({ type: 'makePart', id: id as Part })
      if (r.ok) {
        open('parts', true)
        notify(r.message)
        chime([784, 1047, 1319])
      }
      break
    }
    case 'defense':
      void defend(id)
      break
    case 'start':
      void play(id)
      break
    case 'difficulty':
      difficulty = Number(id) as Difficulty
      open('games', true)
      break
    case 'sound':
    case 'toggle':
      muted = !muted
      if (muted) uiVoice.stop()
      write(muted ? '1' : '0', 'muted')
      refresh()
      chime([540, 810])
      if (type === 'toggle') open('settings')
      break
    case 'motion':
      still = !still
      write(still ? '1' : '0', 'still')
      refresh()
      open('settings')
      break
    case 'place':
      home()
      edit = id
      refresh()
      break
    case 'put': {
      if (!edit) break
      const slot = Number(id)
      if (edit === 'remove' && !state.decor[slot]) {
        notify(t('이곳은 비어 있어요.'))
        break
      }
      const result = act({ type: 'place', id: edit === 'remove' ? null : edit, slot })
      if (result.ok) {
        home()
        notify(result.message)
      }
      break
    }
    case 'claim': {
      const before = state
      const result = act({ type: 'daily' })
      if (result.ok) {
        celebrate(rewards(result, before))
      }
      break
    }
    case 'boss':
      if (act({ type: 'explore', id }).ok) void play(AREAS.find((a) => a.id === id)!.game)
      break
    case 'cancelboss':
      act({ type: 'cancelBoss' })
      open('bosses')
      break
    case 'hatch': {
      const before = state.pets
      const r = act({ type: 'hatch' })
      if (!r.ok) break
      const pet = SPECIES.find(
        (p) => state.pets[p.id] && (!before[p.id] || state.pets[p.id].copies > before[p.id].copies),
      )!
      celebrate({
        title: t('신비한 알'),
        icon: 'egg',
        back: 'pets',
        content:
          podium(
            [{ ...pet, fresh: !before[pet.id] }],
            'egg',
            before[pet.id] ? t('다시 만난 동료!') : t('새로운 동료!'),
          ) +
          '<div class="center">' +
          '<h2>' +
          r.message +
          '</h2><p class="hint">' +
          t('{element} 속성', { element: t(pet.element) }) +
          ' · ' +
          (state.team.includes(pet.id) ? t('탐험대 소속') : t('섬에서 휴식 중')) +
          '</p>' +
          btn('pet:' + pet.id, t('동료 보기'), 'action primary') +
          '</div>',
      })
      break
    }
    case 'equip':
    case 'lock':
    case 'build': {
      const hadFox = !!state.pets.sparkfox
      const r = act(type === 'build' ? { type, id } : { type, id, index: Number(index ?? 0) })
      if (!r.ok) break
      if (!hadFox && state.pets.sparkfox) {
        const fox = SPECIES.find((p) => p.id === 'sparkfox')!
        celebrate({
          title: t('폭풍의 지배자'),
          icon: 'bolt',
          back: 'builds',
          content:
            podium([{ ...fox, fresh: true }], 'crystal', t('뇌전여우 합류!')) +
            '<h2>' +
            t('폭풍 5세트 완성!') +
            '</h2><p class="hint">' +
            t('섬에 번개 오라가 생겼어요. 장비를 바꿔도 뇌전여우는 영원히 함께해요.') +
            '</p>' +
            btn('pet:sparkfox', t('동료 보기'), 'action primary'),
        })
        break
      }
      open(type === 'build' ? 'builds' : type === 'lock' ? route : 'item:' + id, type === 'lock')
      notify(r.message)
      chime([740, 988, 1318])
      break
    }
    case 'make':
    case 'team':
    case 'train':
    case 'evolve':
    case 'fuse': {
      const before = state
      const r = act({ type: type === 'make' ? 'craft' : type, id })
      if (r.ok) {
        if (type === 'fuse' || type === 'evolve' || type === 'make') {
          const unit =
            type === 'evolve'
              ? SPECIES.find((p) => p.id === id)!
              : ITEMS.find((i) => (state.inventory[i.id] ?? 0) > (before.inventory[i.id] ?? 0))!
          const made = type === 'make'
          const page = type === 'evolve' ? 'pet:' + id : made ? 'craft' : 'bag'
          const gear = state.gear[unit.id]
          celebrate({
            title: type === 'evolve' ? t('동료 진화') : made ? t('제작소') : t('랜덤 합성'),
            icon: unit.icon,
            back: page,
            content:
              podium(
                [{ ...unit, fresh: type !== 'evolve' && !before.codex.includes(unit.id) }],
                type === 'evolve' ? 'gem' : made ? 'hammer' : 'crystal',
                type === 'evolve' ? t('진화 성공!') : made ? t('제작 성공!') : t('합성 성공!'),
              ) +
              '<h2>' +
              r.message +
              '</h2>' +
              '<div class="line">' +
              (gear
                ? btn('item:' + unit.id + ':' + (gear.length - 1), t('장비 옵션 보기'), 'action primary')
                : '') +
              btn(
                page,
                type === 'evolve' ? t('동료 보기') : made ? t('제작소로') : t('가방 보기'),
                gear ? 'action' : 'action primary',
              ) +
              '</div>',
          })
          break
        }
        open(route, true)
        notify(r.message)
        chime([700, 940])
      }
      break
    }
    case 'rename': {
      const name = cleanName((byId('nickname') as HTMLInputElement).value)
      if (nameTaken(name)) return notify(t('이미 사용 중인 이름이에요.'))
      const result = act({ type: 'name', name })
      if (result.ok) {
        open('settings')
        notify(result.message)
      }
      break
    }
    case 'export':
      exportSave(state)
      break
    case 'import':
      uploader.value = ''
      uploader.click()
      break
    case 'replace':
      if (pending) {
        state = pending
        undoStacks = state.island.layouts.map(() => [])
        pending = undefined
        resetDaily()
        home()
        persist()
        notify(t('진행 상황을 가져왔어요.'))
      }
      break
    default:
      open(command)
  }
}
function resetDaily() {
  if (state.millSince !== null && state.decor.includes('windmill') && Date.now() - state.millSince >= 600000) {
    const r = act({ type: 'mill' })
    if (r.ok && !dialog.open) notify(r.message)
  }
  if (state.daily.date !== today({})) {
    state = loadState(state)
    persist()
    if (dialog.open && ['daily', 'games'].includes(route)) open(route)
  }
}
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-action]')
  if (b && !b.disabled) {
    resetDaily()
    run(b.dataset.action!)
  }
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  exit()
})
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog || route === 'play' || route === 'defending') return
  const r = dialog.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) home()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && edit) open('decor')
  if (e.key === 'Enter' && !e.isComposing && (e.target as HTMLElement)?.id === 'nickname') run('rename')
  if (e.key === 'Enter' && !e.isComposing && (e.target as HTMLElement)?.id === 'newPlayer') run('addPlayer')
})
uploader.addEventListener('change', async () => {
  const file = uploader.files?.[0]
  if (!file) return
  const token = session
  try {
    const imported = await importSave(file)
    if (route !== 'settings' || token !== session) return
    pending = imported
    show({
      title: t('저장 파일 확인'),
      icon: 'book',
      back: 'settings',
      content:
        '<h2>' +
        displayName(pending) +
        ' · Lv.' +
        levelInfo(pending.xp).level +
        '</h2><p class="hint">' +
        t('{name} 플레이어의 진행 상황만 바뀌어요.', { name: displayName(state) }) +
        '</p><div class="line">' +
        btn('settings', t('취소'), 'action') +
        btn('replace', t('가져오기'), 'action primary') +
        '</div>',
    })
  } catch {
    notify(t('올바른 구름섬 저장 파일을 선택해 주세요.'))
  }
})
initPwa()
initIsland()
refresh()
resetDaily()
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resetDaily()
})
window.setInterval(resetDaily, 30000)
