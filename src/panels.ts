import { partsPanel } from './map-editor'
import { guardStats } from './defense/guard.ts'
import { masteryCount, masteryText, mastered } from './progress/mastery'
import { buildPanel, equipment, loadout, summary, newGearLinks } from './gear-panels'
import { t, codes, languages, locale, fontFamily, fmt } from './i18n'
import { bonuses, decorText, displayName } from './progress/index'
import { games } from './games/catalog'
import { podium } from './reveal'
import {
  AREAS,
  ITEMS,
  SPECIES,
  RECIPES,
  RARITIES,
  available,
  canFuse,
  trainCost,
  evolveCost,
  teamPower,
  petPower,
  levelInfo,
  MAX_LEVEL,
  MAX_STARS,
  type GameState,
  type Result,
} from './progress/index'
import { art, btn, card, cash, tag, meter } from './ui'
import { suggestedLevel } from './progress/index'
const items = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
const species = Object.fromEntries(SPECIES.map((i) => [i.id, i]))
const icons = ['star', 'bolt', 'paw', 'compass', 'crystal', 'book', 'gem', 'shell', 'flower', 'mushroom']
const categories = { gear: '장비', egg: '알', material: '재료', decor: '소품', food: '먹이' }
export const game = (id: string) => games.find((g) => g.id === id)!
const hint = (text: string) => '<p class="hint">' + text + '</p>'
const action = (id: string, label: string, disabled = false, cls = '') =>
  btn(id, label, 'action ' + cls, disabled)
const main = (id: string, label: string, disabled = false) => action(id, label, disabled, 'primary')
const line = (...contents: string[]) => '<div class="line">' + contents.join('') + '</div>'
const shelf = (content: string) => '<div class="shelf">' + content + '</div>'
const title = (text: string) => '<h2>' + text + '</h2>'
const rarity = (r: number) => '<span class="rarity r' + r + '">' + RARITIES[r] + '</span>'
export type Panel = { title: string; icon: string; content: string; wide?: boolean; back?: string }
export function playerPanel(active: string, list: { id: string; state: GameState }[]): Panel {
  return {
    title: t('플레이어 전환'),
    icon: 'fox',
    content:
      hint(t('플레이어마다 기록과 보상, 섬을 따로 저장해요.')) +
      list
        .map(({ id, state }) =>
          card(
            displayName(state),
            'Lv.' +
              levelInfo(state.xp).level +
              ' · ' +
              t('훈련 {n}회', { n: fmt(Object.values(state.records).reduce((n, r) => n + r.plays, 0)) }),
            'fox',
            id === active ? tag(t('플레이 중')) : action('switchPlayer:' + id, t('전환')),
          ),
        )
        .join('') +
      title(t('플레이어 추가')) +
      line(
        '<input id="newPlayer" maxlength="16" aria-label="' +
          t('모험가 이름') +
          '" placeholder="' +
          t('모험가 이름') +
          '">',
        main('addPlayer', t('추가하고 시작')),
      ) +
      line(action('stats', t('모험 기록')), action('settings', t('이름 변경'))),
  }
}
export function screen(s: GameState, route: string, muted: boolean, still: boolean, difficulty: number): Panel {
  const [page, id, index] = route.split(':')
  const funds = cash(s.coins, s.shards)
  const power = tag(t('전투력') + ' ' + fmt(teamPower(s)))
  const list = (pairs: string[][]) =>
    line(...pairs.map(([key, label]) => action(key, label, false, key === page ? 'selected' : '')))
  const bagTabs = list([
    ['bag', t('가방')],
    ['craft', t('제작소')],
    ['book', t('도감')],
  ])
  const team = s.team.map((id) => art(id, 38)).join('')
  const challenge = AREAS.find((a) => a.id === s.pendingBoss)
  const entry = (g: (typeof games)[number], i: number) => {
    const r = s.records[g.id]
    const detail =
      t('{n}단계', { n: difficulty || suggestedLevel(s, g.id) }) +
      ' · ' +
      (r ? t('최고 {n}점', { n: r.best }) : t('첫 도전'))
    return btn(
      'start:' + g.id,
      art(icons[i], 49) +
        '<span><small>' +
        g.area +
        ' · ' +
        detail +
        '</small><b>' +
        g.name +
        (s.daily.games.includes(g.id) ? ' <em>✓</em>' : '') +
        '</b><small>' +
        g.description +
        '</small></span>',
      'choice',
    )
  }
  switch (page) {
    case 'games':
      return {
        title: t('두뇌 훈련'),
        icon: 'pad',
        wide: true,
        content:
          '<div class="spread">' +
          line(
            '<b class="difficulty-label">' + t('난이도') + '</b>',
            ...[0, 1, 2, 3, 4, 5].map((n) =>
              btn(
                'difficulty:' + n,
                n ? String(n) : t('맞춤'),
                'number ' + (difficulty === n ? 'selected' : ''),
              ),
            ),
          ) +
          btn('info', art('chest', 28) + t('보상 안내'), 'link') +
          '</div>' +
          (challenge
            ? hint(
                t('{boss} 도전 중 · {game} {n}점 이상', {
                  boss: challenge.boss,
                  game: game(challenge.game).name,
                  n: challenge.score,
                }),
              )
            : '') +
          '<div class="choices">' +
          games.map(entry).join('') +
          '</div>',
      }
    case 'info':
      return {
        title: t('훈련 보상'),
        back: 'games',
        icon: 'chest',
        content:
          card(
            t('맞춤 난이도'),
            t(
              '같은 훈련의 같은 단계에서 연속 두 번 85점 이상이면 한 단계 올라가고, 45점 미만이면 한 단계 내려가요.',
            ),
            'stats',
          ) +
          card(
            t('랜덤 아이템'),
            t(
              '훈련을 마치면 아이템을 하나 뽑아요. 점수와 정확도, 난이도가 높을수록, 개인 최고 기록을 경신할수록 높은 등급이 더 잘 나와요.',
            ),
            'chest',
          ) +
          card(
            t('영웅 이상까지 최대 {n}회', { n: 10 - s.pity }),
            t('기본 보상에서 영웅 이상이 나오면 횟수가 초기화돼요. 최고 등급은 신화예요.'),
            'crown',
          ) +
          card(
            t('60점 이상'),
            t(
              '{chance}% 확률로 훈련별 추가 재료를 얻어요. 기억·관찰은 노래조개, 반응·추적·리듬은 바람깃, 규칙·추리·회전은 푸른 원석이에요.',
              { chance: 40 + bonuses(s).stats.material },
            ),
            'leaf',
          ) +
          card(t('70점 이상 · 진화 조각'), t('동료를 진화시켜 탐험 전투력을 높여요.'), 'gem') +
          card(t('100점 · 소원별'), t('만점이면 전설 재료를 추가로 받아요.'), 'star'),
      }
    case 'daily': {
      const done = s.daily.games,
        enough = done.length >= 3
      return {
        title: t('오늘의 도전'),
        icon: 'scroll',
        content:
          '<div class="center">' +
          art(s.daily.claimed ? 'star' : 'chest', 88) +
          title(t('서로 다른 훈련 3종 완료')) +
          hint(t('매일 자정에 새로운 도전이 시작돼요.')) +
          '</div>' +
          line(
            ...Array.from(
              { length: 3 },
              (_, i) =>
                '<div class="stamp">' +
                art(done[i] ? 'star' : 'pad', 38) +
                (done[i] ? game(done[i]).name : t('미완료')) +
                '</div>',
            ),
          ) +
          card(t('신비한 알 1개'), t('경험치 50 · 코인 50 · 진화 조각 3개'), 'egg') +
          line(
            enough
              ? main('claim', s.daily.claimed ? t('보상 받기 완료') : t('보상 받기'), s.daily.claimed)
              : main('games', t('훈련하러 가기')),
          ),
      }
    }
    case 'stats': {
      const lv = levelInfo(s.xp)
      const total = Object.values(s.records).reduce((n, r) => n + r.plays, 0)
      return {
        title: t('모험 기록'),
        icon: 'stats',
        content:
          card(
            displayName(s),
            'Lv.' + lv.level + ' · ' + lv.current + ' / ' + lv.needed + ' XP',
            'fox',
            action('settings', t('이름 변경')),
          ) +
          line(
            tag(t('훈련 {n}회', { n: fmt(total) })),
            tag(t('발견 {n}종', { n: s.codex.length })),
            tag(t('보스') + ' ' + s.cleared.length + ' / ' + AREAS.length),
            tag(t('디펜스') + ' ' + s.defended.length + ' / ' + AREAS.length),
          ) +
          title(t('훈련별 최고 점수')) +
          hint(t('훈련 이름을 누르면 최근 10회의 변화를 볼 수 있어요.')) +
          games
            .map((g) => {
              const r = s.records[g.id]
              return btn(
                'report:' + g.id,
                '<b>' +
                  g.name +
                  '</b>' +
                  meter(r?.best || 0, 100) +
                  '<span>' +
                  (r ? t('{n}점', { n: r.best }) : '—') +
                  '</span><small>' +
                  (r ? t('{n}회 · 최근 {last}점', { n: fmt(r.plays), last: r.last }) : t('미도전')) +
                  ' ›</small>',
                'record',
              )
            })
            .join('') +
          hint(t('게임 내 훈련 기록이며 의학적인 인지 능력 검사는 아니에요.')) +
          line(main('games', t('훈련 선택'))),
      }
    }
    case 'report': {
      const history = s.history[id] ?? [],
        record = s.records[id]
      return {
        title: t('{game} 기록', { game: game(id).name }),
        icon: 'stats',
        back: 'stats',
        content:
          line(
            tag(t('최고 {n}점', { n: record?.best ?? 0 })),
            tag(t('훈련 {n}회', { n: fmt(record?.plays ?? 0) })),
            tag(t('맞춤 {n}단계', { n: suggestedLevel(s, id) })),
          ) +
          (history.length && record
            ? '<div class="history">' +
              history
                .map(
                  (a) =>
                    '<div><b>' +
                    a.score +
                    '</b><i style="height:' +
                    Math.max(a.score, 1) +
                    '%"></i><span>' +
                    a.difficulty +
                    '</span></div>',
                )
                .join('') +
              '</div>' +
              hint(t('오른쪽이 최신 기록이에요. 막대 위는 점수, 아래는 난이도예요.')) +
              hint(t('최근 정답률 {n}%', { n: Math.round(100 * record.accuracy) }))
            : hint(t('아직 저장된 훈련 기록이 없어요.'))) +
          line(main('start:' + id, t('{n}단계 도전', { n: difficulty || suggestedLevel(s, id) }))),
      }
    }
    case 'builds':
      return buildPanel(s, id)
    case 'bag':
    case 'book': {
      const book = page === 'book'
      const inv = ITEMS.filter((i) => s.inventory[i.id])
      return {
        title: book ? t('수집 도감') : t('내 가방'),
        icon: page,
        wide: true,
        content:
          '<div class="spread">' +
          bagTabs +
          (book ? tag(t('발견') + ' ' + s.codex.length + ' / ' + ITEMS.length) : funds) +
          '</div>' +
          (book ? '' : loadout(s)) +
          shelf(
            (book ? ITEMS : inv)
              .map((i) => {
                const seen = s.codex.includes(i.id)
                const on = Object.values(s.equipped).includes(i.id) || s.decor.includes(i.id)
                return btn(
                  (book ? 'entry:' : 'item:') + i.id,
                  art(i.icon, 54) +
                    '<b>' +
                    i.name +
                    '</b>' +
                    (book
                      ? rarity(i.rarity)
                      : '<small>' + (on ? t('사용 중') + ' · ' : '') + '× ' + s.inventory[i.id] + '</small>'),
                  'item r' + i.rarity + (seen ? '' : ' unknown'),
                )
              })
              .join(''),
          ),
      }
    }
    case 'item':
    case 'entry': {
      const i = items[id]
      const count = available(s, id)
      return {
        title: i.name,
        icon: i.icon,
        back: page === 'item' ? 'bag' : 'book',
        content:
          (i.slot && s.gear[id]?.length && page === 'item'
            ? equipment(s, i, Number(index ?? 0))
            : '<div class="center">' +
              art(i.icon, 96) +
              line(
                rarity(i.rarity),
                tag(t(categories[i.kind])),
                i.power ? tag(t('전투력') + ' +' + i.power) : '',
              ) +
              hint(i.description) +
              (summary(i) ? hint(summary(i)) : '') +
              hint(t('보유 {n}개 · 사용 가능 {free}개', { n: fmt(s.inventory[id] || 0), free: fmt(count) })) +
              '</div>' +
              line(
                i.slot
                  ? s.inventory[id]
                    ? main('item:' + id, t('보유 장비 보기'))
                    : action('craft', t('제작소로'))
                  : i.kind === 'egg'
                    ? main('pets', t('부화장으로'))
                    : i.kind === 'decor'
                      ? main('decor', t('섬 꾸미기'))
                      : action('craft', t('제작소로')),
              )) +
          (i.rarity < 6 && i.kind !== 'egg'
            ? card(
                t('랜덤 합성'),
                t('3개를 소모해 {tier} 아이템 하나를 만들어요.', { tier: RARITIES[i.rarity + 1] }),
                'crystal',
                action('fuse:' + id, t('합성') + ' ' + count + '/3', !canFuse(s, id)),
              )
            : ''),
      }
    }
    case 'parts':
      return partsPanel(s)
    case 'craft':
      return {
        title: t('제작소'),
        icon: 'hammer',
        content:
          '<div class="spread">' +
          bagTabs +
          funds +
          '</div>' +
          line(
            btn('parts', art('hammer', 23) + t('부품 제작'), 'action selected'),
            btn('map', art('flag', 23) + t('나만의 맵'), 'action'),
          ) +
          hint(t('보호·장착·배치 중인 물건은 사용하지 않아요. 장비는 전투력과 품질이 낮은 순서로 소모돼요.')) +
          RECIPES.map((r) => {
            const costs = Object.entries(r.cost)
            const ready = costs.every(([key, n]) => available(s, key) >= n) && s.coins >= r.coins
            return card(
              items[r.id].name,
              (summary(items[r.id]) ? summary(items[r.id]) + '<br>' : '') +
                costs.map(([key, n]) => items[key].name + ' ' + available(s, key) + '/' + n).join(' · '),
              items[r.id].icon,
              action('make:' + r.id, art('coin', 22) + r.coins + ' ' + t('제작'), !ready),
            )
          }).join(''),
      }
    case 'pets':
      return {
        title: t('동료와 부화장'),
        icon: 'paw',
        content:
          '<div class="spread">' +
          line(team, power) +
          funds +
          '</div>' +
          card(
            t('신비한 알') + ' × ' + (s.inventory.egg || 0),
            t('중복 동료는 조각 3개와 첫 5회까지 전투력 +1을 줘요. 뇌전여우는 폭풍 5세트로만 만날 수 있어요.'),
            'egg',
            main('hatch', t('부화'), !s.inventory.egg),
          ) +
          title(t('동료 도감') + ' · ' + Object.keys(s.pets).length + ' / ' + SPECIES.length) +
          shelf(
            SPECIES.map((p) => {
              const pet = s.pets[p.id]
              return btn(
                'pet:' + p.id,
                art(p.icon, 63) +
                  '<b>' +
                  p.name +
                  '</b><small>' +
                  (pet
                    ? (s.team.includes(p.id) ? t('탐험대') + ' · ' : '') + 'Lv.' + pet.level
                    : p.id === 'sparkfox'
                      ? t('폭풍 5세트')
                      : t('{element} 속성', { element: t(p.element) })) +
                  '</small>',
                'item r' + p.rarity + (pet ? '' : ' unknown'),
                !pet,
              )
            }).join(''),
          ) +
          line(action('explore', t('탐험 지도'))),
      }
    case 'pet': {
      const p = s.pets[id],
        guard = guardStats(p),
        sp = species[id],
        active = s.team.includes(id)
      return {
        title: sp.name,
        icon: sp.icon,
        back: 'pets',
        content:
          '<div class="spread">' +
          line(rarity(sp.rarity), tag(t('{element} 속성', { element: t(sp.element) }))) +
          funds +
          '</div>' +
          '<div class="center petpic">' +
          art(p.id, 108) +
          title('★'.repeat(p.stars) + '  Lv.' + p.level) +
          hint(t('전투력') + ' ' + petPower(p) + ' · ' + (active ? t('탐험대') : t('휴식 중'))) +
          line(
            tag(t('본부 방어전')),
            tag(t('공격 {n}', { n: guard.attack })),
            tag(t('방어 {n}', { n: guard.defense })),
          ) +
          '</div>' +
          line(
            main(
              'team:' + id,
              active ? t('탐험대에서 빼기') : t('탐험대에 넣기'),
              active ? s.team.length === 1 : s.team.length === 3,
            ),
          ) +
          card(
            t('동료 훈련'),
            t('레벨 +1 · 전투력 +2'),
            'coin',
            action(
              'train:' + id,
              p.level === MAX_LEVEL ? t('최고 레벨') : trainCost(p, s) + ' ' + t('코인'),
              p.level === MAX_LEVEL || s.coins < trainCost(p, s),
            ),
          ) +
          card(
            t('진화'),
            t('별 +1 · 전투력 +5'),
            'gem',
            action(
              'evolve:' + id,
              p.stars === MAX_STARS ? t('진화 완료') : evolveCost(p, s) + ' ' + t('조각'),
              p.stars === MAX_STARS || s.shards < evolveCost(p, s),
            ),
          ) +
          hint(t('한 번에 1~3명이 함께 탐험할 수 있어요.')),
      }
    }
    case 'decor':
      return {
        title: t('섬 꾸미기'),
        icon: 'hammer',
        content:
          hint(t('소품을 고른 뒤 섬에 표시되는 위치를 눌러 주세요. 같은 소품의 효과는 한 번만 적용돼요.')) +
          shelf(
            ITEMS.filter((i) => i.kind === 'decor' && s.inventory[i.id])
              .map((i) =>
                btn(
                  'place:' + i.id,
                  art(i.icon, 58) +
                    i.name +
                    ' × ' +
                    available(s, i.id) +
                    '<small>' +
                    decorText(i.id) +
                    '</small>',
                  'item',
                  !available(s, i.id),
                ),
              )
              .join(''),
          ) +
          line(
            action('place:remove', t('배치한 소품 보관'), !s.decor.some(Boolean)),
            main('craft', t('소품 제작')),
          ),
      }
    case 'mastery':
      return {
        title: t('훈련 특전') + ' · ' + masteryCount(s) + ' / ' + games.length,
        icon: 'pad',
        back: 'explore',
        content:
          hint(t('각 종목에서 70점 이상을 한 번 달성하면 다음 방어전부터 특전이 계속 적용돼요.')) +
          games
            .map((g, i) =>
              card(
                g.name,
                masteryText(g.id),
                icons[i],
                mastered(s, g.id) ? tag('✓ ' + t('해금')) : action('start:' + g.id, t('도전')),
              ),
            )
            .join(''),
      }
    case 'explore':
    case 'bosses': {
      const defense = page === 'explore'
      const wins = defense ? s.defended : s.cleared
      return {
        title: t('탐험 지도'),
        icon: 'compass',
        content:
          '<div class="spread">' +
          list([
            ['explore', t('섬 방어전')],
            ['bosses', t('훈련 보스')],
            ['map', art('hammer', 22) + t('나만의 맵')],
          ]) +
          tag('✓ ' + wins.length + ' / ' + AREAS.length) +
          '</div>' +
          (defense
            ? '<div class="defense-tip">' +
              art('shield', 48) +
              '<div>' +
              t('탑 공격력은 강화로만 올라요. 본부에 도착한 적은 동료가 막아요.') +
              '<small>' +
              t('첫 승리에는 경험치와 코인이 두 배예요.') +
              '</small>' +
              btn(
                'mastery',
                art('pad', 22) + t('훈련 특전') + ' ' + masteryCount(s) + ' / ' + games.length + ' ›',
                'perk-link',
              ) +
              '</div></div>'
            : hint(
                t(
                  '지역 속성과 일치하면 해당 동료의 전투력은 두 배, 장비 전투력은 25% 올라요. 목표 점수에 도달하면 보스를 물리칠 수 있어요.',
                ),
              )) +
          '<div class="spread">' +
          line(team, power) +
          action('pets', t('탐험대 편성')) +
          '</div>' +
          AREAS.map((a) => {
            const n = teamPower(s, a)
            return card(
              (wins.includes(a.id) ? '✓ ' : '') +
                a.name +
                ' · ' +
                t('{element} 유리', { element: t(a.element) }),
              (defense
                ? ''
                : a.boss + ' / ' + game(a.game).name + ' ' + t('{n}점 이상', { n: a.score }) + '<br>') +
                t('전투력') +
                ' ' +
                fmt(n) +
                ' / ' +
                a.power +
                ' · ' +
                t('보상') +
                ' ' +
                items[a.reward].name,
              a.icon,
              main(
                (defense ? 'defense:' : 'boss:') + a.id,
                n < a.power ? t('잠김') : defense ? t('방어 시작') : a === challenge ? t('재도전') : t('도전'),
                n < a.power,
              ),
            )
          }).join('') +
          (challenge && !defense ? line(action('cancelboss', t('보스 도전 취소'))) : ''),
      }
    }
    case 'settings':
      return {
        title: t('설정'),
        icon: 'gear',
        content:
          `<div class="language-head"><b>${t('언어')}</b>${locale() === 'en' ? '' : '<small>Language</small>'}</div><div class="languages">${codes.map((code) => `<button class="action ${locale() === code ? 'selected' : ''}" aria-pressed="${code === locale()}" data-action="language:${code}" lang="${code}" style="font-family:${fontFamily(code).replaceAll('"', "'")}">${languages[code]}</button>`).join('')}</div>` +
          '<label for="nickname">' +
          t('모험가 이름') +
          '</label>' +
          line(
            '<input id="nickname" maxlength="16" value="' + displayName(s) + '">',
            main('rename', t('저장')),
          ) +
          line(action('players', t('플레이어 전환')), action('newPlayer', t('플레이어 추가'))) +
          title(t('소리와 화면')) +
          line(
            action('toggle', muted ? t('소리 켜기') : t('소리 끄기')),
            action('motion', still ? t('연출 효과 켜기') : t('연출 효과 끄기')),
          ) +
          '<div id="app-install" hidden aria-live="polite"></div>' +
          title(t('진행 상황 옮기기')) +
          hint(t('현재 기기에 자동 저장돼요. 다른 브라우저나 PC에서는 저장 파일을 가져와 이어갈 수 있어요.')) +
          line(action('export', t('파일 내보내기')), action('import', t('가져오기'))) +
          title(t('Brain Isles · 구름섬 모험단')) +
          hint(
            t(
              '두뇌 훈련으로 얻은 재료로 소품과 장비를 만들고 동료를 키워 보세요. 섬의 집을 누르면 제작소가 열려요.',
            ),
          ) +
          line(action('info', t('보상 안내'))),
      }
    default:
      throw Error('Unknown panel')
  }
}
export function rewards(r: Result, before: GameState, id?: string, score = 0, detail = '', combo = 0): Panel {
  const loot = r.loot!
  const level = levelInfo(r.state.xp).level
  const up = level > levelInfo(before.xp).level
  const record = id && before.records[id] && before.records[id].best < score
  const prizes = Object.entries(loot.items)
    .map(([k, count]) => ({ ...items[k], count, fresh: !before.codex.includes(k) }))
    .sort((a, b) => b.rarity - a.rarity)
  const banner = loot.boss ? t('보스 격파!') : !id ? t('오늘의 도전 완료!') : undefined
  const badges = [
    score === 100 ? 'PERFECT!' : '',
    record ? t('최고 기록!') : '',
    up ? 'LEVEL UP!  Lv.' + level : '',
  ]
    .filter(Boolean)
    .map((label) => '<em class="special">' + label + '</em>')
    .join('')
  return {
    title: id ? t('{game} 결과', { game: game(id).name }) : t('오늘의 도전 보상'),
    icon: 'star',
    content:
      (id || up
        ? '<div class="score-board">' +
          (id
            ? '<div class="score"><b data-score="' +
              score +
              '">' +
              score +
              '</b><span>' +
              t('점') +
              '</span></div>'
            : '') +
          '<div>' +
          badges +
          (combo >= 2 ? '<em>' + t('최대 {n} 콤보', { n: combo }) + '</em>' : '') +
          (id
            ? '<small>' + detail + ' · ' + t('최고 {n}점', { n: r.state.records[id].best }) + '</small>'
            : '') +
          '</div></div>'
        : '') +
      podium(prizes, 'chest', banner) +
      (loot.boss ||
      (id && r.state.pendingBoss && AREAS.some((a) => a.id === r.state.pendingBoss && a.game === id))
        ? hint(r.message)
        : '') +
      (id && mastered(r.state, id) && !mastered(before, id)
        ? '<div class="mastery-earned">' +
          art('shield', 24) +
          t('방어 특전 해금!') +
          ' ' +
          masteryText(id) +
          '</div>'
        : '') +
      line(tag('+' + loot.xp + ' XP'), cash(loot.coins, loot.shards)) +
      (loot.bonuses?.length ? hint(loot.bonuses.join(' / ')) : '') +
      (!id && Object.keys(loot.items).some((k) => items[k].slot)
        ? line(newGearLinks(r.state, Object.keys(loot.items)))
        : '') +
      (id
        ? ''
        : line(
            action('bag', t('가방')),
            action('games', t('훈련 목록')),
            action('explore', t('디펜스')),
            main('pets', t('부화장으로')),
          )),
  }
}
