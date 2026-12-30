import { t } from '../i18n.ts'
import { restSeconds } from './crew.ts'
import { removalCost, repairPerPoint, type Foe } from './battle.ts'
import { enemyIcon } from './enemies.ts'

function line(title: string, text: string, icon = '') {
  return `<p>${icon}<span><b>${title}</b> ${text}</span></p>`
}

export function guide(region: number, boss: string): string {
  const foe = (type: Foe, title: string, text: string) =>
    line(title, text, `<img src="${enemyIcon(type, region)}" width="28" height="28" alt="" />`)

  return `<details class="td-guide">
    <summary>${t('적 도감')}</summary>
    ${foe('imp', t('도깨비'), t('기본 적이에요. 속사탑으로 꾸준히 공격하세요.'))}
    ${foe('wing', t('날개박쥐'), t('빠르게 날아와요. 서리탑으로 느리게 하세요.'))}
    ${foe('rock', t('바위 골렘'), t('느리지만 체력이 높아요. 강화한 속사탑을 써 보세요.'))}
    ${foe('miner', t('굴착꾼'), t('굴착 중에 처치하세요. 개통된 샛길은 개척대원이 철거할 때까지 남아요. 샛길을 팔 수 없는 맵에는 포격병이 나와요.'))}
    ${foe('siege', t('포격병'), t('첫 포격에 공격 간격이 35% 늘어요. 내구도 0이면 3.5초간 멈춘 뒤 절반 속도로 공격해요. 번개와 전격탑은 조준을 끊어요.'))}
    ${foe('healer', t('치유사'), t('2.6초마다 가까운 아군을 치유해요. 서리로 치유를 막으세요.'))}
    ${foe('shell', t('방패병'), t('보호막이 피해를 먼저 받아요. 화염탑은 보호막에 두 배 피해를 줘요.'))}
    ${foe('boss', boss, t('5·10차 웨이브에 나타나요. 체력이 높고 집에 닿으면 패배해요.'))}
    <h3>${t('탑과 기술')}</h3>
    ${line(t('속사탑'), t('네 번째 화살마다 피해가 75% 증가해요.'))}
    ${line(t('서리탑'), t('주변 적의 이동 속도를 절반으로 줄이고 치유를 막아요.'))}
    ${line(t('화염탑'), t('서리가 걸린 적을 맞히면 서리가 녹고 피해가 55% 증가해요.'))}
    ${line(t('전격탑'), t('강화 단계에 따라 3·4·5명에게 연쇄 피해를 주고 포격 조준을 취소해요.'))}
    ${line(t('대원 파견'), t('각자 한 번에 한 곳만 맡아요. 파견마다 에너지 한 칸을 쓰고, 본부에서 {n}초 쉴 때마다 한 칸씩 회복해요. 에너지가 남으면 복귀 중에도 다시 파견할 수 있어요.', { n: restSeconds }))}
    ${line(t('정비사'), t('손상된 탑을 누르고 파견을 고르세요. 내구도 한 칸당 속사탑 {leaf}, 서리탑 {ice}, 전격탑 {arc}, 화염탑 {fire}루비예요. 작업을 마치면 내구도가 모두 회복돼요.', repairPerPoint))}
    ${line(t('개척대원'), t('샛길이 열리면 위쪽 철거 버튼으로 파견하세요. {n}루비가 들어요. 이미 들어간 적은 통과할 수 있어요.', { n: removalCost }))}
    ${line(t('방벽'), t('5초간 모든 탑을 포격에서 보호해요. 재사용은 입문 12초, 표준 16초, 도전 20초예요.'))}
    ${line(t('표적 변경'), t('탑을 선택하고 표적을 바꿔 보세요. 선두는 집에 가장 가까운 적, 특수는 굴착 중인 적과 포격병·치유사, 강적은 최대 체력과 현재 보호막의 합이 가장 높은 적을 우선해요.'))}
    <h3>${t('전투 난이도')}</h3>
    ${line(t('입문'), t('시작 집 내구도 +3, 시작 루비 +55. 적 체력 72%, 이동 속도 92%.'))}
    ${line(t('표준'), t('적 체력과 이동 속도가 100%예요.'))}
    ${line(t('도전 난이도'), t('시작 집 내구도 −2. 적 체력 138%, 이동 속도 109%.'))}
  </details>`
}
