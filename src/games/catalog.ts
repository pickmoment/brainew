import { t } from '../i18n.ts'

function training(id: string, name: string, area: string, description: string) {
  return {
    id,
    get name() {
      return t(name)
    },
    get area() {
      return t(area)
    },
    get description() {
      return t(description)
    },
  }
}

export const games: { id: string; name: string; area: string; description: string }[] = [
  training('memory', '기억 타일', '기억력', '별이 반짝였던 칸을 모두 찾아요.'),
  training('reaction', '번개 반응', '반응 속도', '번개가 치는 순간 최대한 빨리 눌러요.'),
  training('coord', '양손 리듬', '협응력', '별이 판정선에 닿을 때 양쪽 북을 쳐요.'),
  training('track', '별 추적', '집중력', '다른 별 사이로 움직이는 황금별을 따라가요.'),
  training('switch', '규칙 전환', '인지 유연성', '색과 모양 중 지금 규칙에 맞는 카드를 골라요.'),
  training('logic', '수열 추리', '추론력', '숫자의 규칙을 찾아 빈칸을 채워요.'),
  training('space', '회전 퍼즐', '공간 지각력', '화살표 방향으로 돌린 블록을 찾아요.'),
  training('echo', '메아리 기억', '기억력', '불빛이 켜졌던 순서대로 소리판을 눌러요.'),
  training('focus', '다른 그림', '관찰력', '작은 그림들 사이에서 다른 하나를 찾아요.'),
  training('stop', '멈춰!', '억제력', '새싹은 누르고 가시는 그냥 보내요.'),
]
