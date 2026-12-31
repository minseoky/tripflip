// Rules v2 공개 진입점 — API_CONTRACT_V2 §1. 테스트·rules.js·클라이언트는 이 파일만 import 한다.
export * from './constants.js';
export {
  headsChance, jackpotChance, faceOdds, rollFace, peekFaces, bustChance, rollBust, multPct, addHeat, carryHeat, bustSelfDamage,
  facesMatch, streakAt, streakOf, faceString, matchPattern,
} from './toss.js';
export { validateContent, createContent, coinType } from './content.js';
export {
  evalCond, computeAmount, attackDamage, blockGain, validateEffect, validateCond, validateTrigger,
} from './dsl.js';
export {
  createBattle, dispatch, legalActions, canToss, battleResult, resolveEffects, tossOdds, coinChances, cashoutPreview, heatView, bustOutlook, intentView,
  createBattleSession, enemyMaxHp, encounterMaxHp,
} from './battle.js';
export {
  createRun, dispatchRun, legalRunActions, summarizeRun, serializeRun, restoreRun, validateRunSnapshot, computeScore, doseEffects, runEnemyMaxHp, debugReward, resolveEventNode,
} from './run.js';
export { KEYWORDS_V2, RETIRED_TERMS } from './keywords.js';
export { migrateRunSnapshot, RETIRED_COIN_MAP } from './legacy.js';

// migrate.js(D1 담당)는 migrateContentV2·MANUAL_EXPECTED·faceText·faceHeatFor 를 내보낸다(계약 §14·§15, 결정 D28).
// 파일이 아직 없을 때(병렬 개발 중)만 건너뛴다 — 다른 오류(문법·내부 import 실패)는 그대로 던진다.
let M = {};
try {
  M = await import('./migrate.js');
} catch (e) {
  const missingSelf = e && e.code === 'ERR_MODULE_NOT_FOUND' && /v2\/migrate\.js/.test(String(e.message)) && !/imported from .*migrate\.js/.test(String(e.message));
  if (!missingSelf) throw e;
}
export const migrateContentV2 = M.migrateContentV2;
export const MANUAL_EXPECTED = M.MANUAL_EXPECTED;
export const faceText = M.faceText;
export const faceTextPlain = M.faceTextPlain;
export const jackpotLine = M.jackpotLine;
export const jackpotSegs = M.jackpotSegs;
export const hasJackpotBranch = M.hasJackpotBranch;
export const hasJackpotLine = M.hasJackpotLine; // FX76
export const jackpotFaceOf = M.jackpotFaceOf; // FX76
export const jackpotPart = M.jackpotPart; // FX76
export const faceLines = M.faceLines;
export const curseLine = M.curseLine;
export const faceHeatFor = M.faceHeatFor;
