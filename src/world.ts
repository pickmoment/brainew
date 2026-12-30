import { art, btn, meter, byId } from './ui'
import { t, fmt } from './i18n'
import { displayName, setCount, levelInfo, type GameState } from './progress/index'
const slots = [
  [100, 143],
  [129, 163],
  [218, 167],
  [242, 128],
  [316, 154],
]
const positions = [
  [183, 151],
  [129, 139],
  [290, 143],
]
const at = (x: number, y: number, width: number, html: string, cls = '') =>
  '<div class="object ' +
  cls +
  '" style="left:' +
  x / 4 +
  '%;top:' +
  y / 2.6 +
  '%;width:' +
  width / 4 +
  '%">' +
  html +
  '</div>'
const plant = (name: string, x: number, y: number, width: number) => at(x, y, width, art(name), 'shadow')
const side = (mill: boolean) =>
  '<div class="distant ' +
  (mill ? 'east' : 'west') +
  '">' +
  art('terrain', 400, 'land') +
  plant('pine', 90, 106, 63) +
  plant('pine', 130, 102, 81) +
  plant(mill ? 'windmill' : 'oak', 201, 129, 100) +
  plant('oak', 298, 114, 78) +
  '</div>'
export function initIsland() {
  const forest = [
    plant('pine', 77, 102, 41),
    plant('oak', 113, 91, 60),
    plant('pine', 148, 86, 46),
    plant('pine', 219, 88, 36),
    plant('oak', 260, 92, 61),
    plant('pine', 308, 86, 39),
    plant('pine', 335, 106, 34),
    plant('pinktree', 75, 122, 75),
    plant('oak', 346, 132, 52),
    plant('pine', 50, 140, 31),
  ]
  byId('world').innerHTML =
    side(false) +
    side(true) +
    '<div class="birds"><i></i><i></i><i></i></div><div id="island">' +
    art('terrain', 400, 'land') +
    forest.join('') +
    at(182, 121, 104, btn('craft', art('cottage'), 'plain', false, t('제작소')), 'shadow house') +
    at(101, 103, 32, btn('daily', art('chest'), 'plain', false, t('오늘의 도전')), 'shadow treasure') +
    '<div class="smoke"><i></i><i></i><i></i></div><div class="water">' +
    Array.from(
      { length: 9 },
      (_, i) => '<i style="left:' + i * 11 + '%;animation-delay:-' + i * 0.24 + 's"></i>',
    ).join('') +
    '</div>' +
    '<div id="inhabitants"></div>' +
    [
      [71, 55],
      [153, 31],
      [297, 111],
      [230, 158],
      [80, 163],
      [349, 69],
      [109, 126],
      [275, 117],
    ]
      .map(([x, y], i) => at(x, y, 4, '<i style="animation-delay:-' + i * 0.37 + 's"></i>', 'twinkle'))
      .join('') +
    '</div>'
}
export function renderWorld(s: GameState, edit: string | null, muted: boolean) {
  byId('island').classList.toggle('storm', setCount(s) === 5)
  const { level, current, needed } = levelInfo(s.xp)
  const { claimed, games } = s.daily
  document.querySelector('.treasure')?.classList.toggle('claimed', claimed)
  byId('inhabitants').innerHTML =
    slots
      .map(([x, y], i) => {
        const item = s.decor[i]
        return at(
          x,
          y,
          item === 'windmill' ? 41 : 28,
          (item ? art(item) : '') +
            (edit ? btn('put:' + i, String(i + 1), 'target', false, t('위치 {n}', { n: i + 1 })) : ''),
          item ? 'shadow' : '',
        )
      })
      .join('') +
    s.team
      .map((id, i) =>
        at(
          ...(positions[i] as [number, number]),
          32 + s.pets[id].stars * 2,
          btn('pet:' + id, art(id), 'plain critter', false, t('동료 정보')),
          'shadow animal a' + i,
        ),
      )
      .join('')
  byId('home').classList.toggle('editing', !!edit)
  const profile =
    '<span class="avatar">' +
    art('fox', 58) +
    '</span><span class="identity"><b><span>Lv.' +
    level +
    '</span> ' +
    displayName(s) +
    '</b>' +
    meter(current, needed) +
    '<small>' +
    current +
    ' / ' +
    needed +
    ' XP</small></span>'
  const cash = (icon: string, n: number, title: string) =>
    '<span class="counter" title="' + title + '">' + art(icon, 37, icon) + fmt(n) + '</span>'
  const nav = (key: string, icon: string, text: string, cls = '') =>
    btn(key, art(icon, 46) + text, 'tile ' + cls)
  byId('hud').innerHTML =
    '<header>' +
    btn('players', profile, 'profile', false, t('플레이어 전환') + ' · ' + displayName(s)) +
    '<div class="wallet">' +
    cash('coin', s.coins, t('코인')) +
    cash('gem', s.shards, t('진화 조각')) +
    btn(
      'sound',
      art(muted ? 'mute' : 'sound', 31),
      'square sound',
      false,
      muted ? t('소리 켜기') : t('소리 끄기'),
    ) +
    btn('settings', art('gear', 30), 'square', false, t('설정')) +
    '</div></header>' +
    '<aside>' +
    btn(
      'daily',
      art('scroll', 43) +
        '<span>' +
        t('오늘의 도전') +
        '</span><strong>' +
        (claimed ? t('완료') : Math.min(3, games.length) + ' / 3') +
        '</strong>',
      'quest' + (!claimed && games.length >= 3 ? ' ready' : ''),
    ) +
    btn('book', art('book', 39) + t('도감'), 'quick') +
    btn('stats', art('stats', 39) + t('기록'), 'quick') +
    '</aside>' +
    (edit
      ? '<div class="editbar">' +
        (edit === 'remove' ? t('보관할 위치 선택') : art(edit, 38) + t('배치할 위치 선택')) +
        btn('decor', t('돌아가기'), 'action') +
        '</div>'
      : '<nav aria-label="' +
        t('섬 메뉴') +
        '">' +
        nav('bag', 'bag', t('가방')) +
        nav('pets', 'paw', t('동료')) +
        nav('games', 'pad', t('두뇌 훈련'), 'main') +
        nav('decor', 'hammer', t('꾸미기')) +
        nav('explore', 'shield', t('디펜스')) +
        '</nav>')
}
