import type { GameState } from './types.ts'
import { t } from '../i18n.ts'

// Derived from the same best scores shown in the log, including on old saves.
const effects = {
  memory: '번개 피해 +15%',
  reaction: '모든 타워 공격 간격 8% 단축',
  coord: '속사탑 공격력 +15%',
  track: '모든 타워 사거리 +4',
  switch: '서리탑 둔화 시간 +0.5초',
  logic: '웨이브 사이에 전투 루비 +5',
  space: '시작 전투 루비 +15',
  echo: '번개 재사용 시간 1초 단축',
  focus: '화염탑 폭발 반경 +5',
  stop: '집 내구도 +1',
}
type Discipline = keyof typeof effects
export const masteryIds = Object.keys(effects) as Discipline[]
export const masteryText = (id: string) => t(effects[id as Discipline])
export const mastered = (s: GameState, id: string) => (s.records[id]?.best ?? 0) >= 70
export const masteryCount = (s: GameState) => masteryIds.filter((id) => mastered(s, id)).length
export function trainingPerks(s: GameState) {
  return Object.fromEntries(masteryIds.map((id) => [id, mastered(s, id)])) as Record<Discipline, boolean>
}
