// 지도·도감 등 표시용 적 체력: 전투 생성(src/shared/v2/battle.js enemyMaxHp)과 같은 함수를 호출한다(공식 복제 금지, FX24-4).
// v1 콘텐츠(BOSS_HP_PCT 없음)는 정의 체력 그대로. dose 를 주면 도즈 보정까지, 없으면 0(도감).
import { runEnemyMaxHp } from '../shared/v2/index.js';

export function enemyDisplayHp(content, id, dose = 0) {
  const def = content.getEnemy(id);
  if (content.constants?.BOSS_HP_PCT === undefined) return def.hp;
  return runEnemyMaxHp(content, dose, id);
}

/** 도즈 보정이 체력을 바꿨는지(안내 문구용). */
export function hasDoseHpAdjust(content, id, dose = 0) {
  if (!dose || content.constants?.BOSS_HP_PCT === undefined) return false;
  return runEnemyMaxHp(content, dose, id) !== runEnemyMaxHp(content, 0, id);
}
