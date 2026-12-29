// 씬 이동 규칙(순수): 런 화면 ↔ 씬 ID. 계약 §11.2 `screen` 과 §18.1 씬 ID 의 대응.
export const SCENE_FOR_SCREEN = Object.freeze({
  map: 'runMap', battle: 'battle', reward: 'reward', shop: 'shop', rest: 'rest', event: 'event', over: 'result',
});

/** run.screen → 씬 ID. 알 수 없으면 'hub'. */
export function sceneForRunScreen(screen) {
  return SCENE_FOR_SCREEN[screen] || 'hub';
}

/** 이어하기 요약(허브 카드): 진행 중 런이 있으면 { speciesId, act, floors, actFloor(막 내 층), hp, maxHp, gold, dose } 아니면 null. */
export function runSummaryLine(run) {
  if (!run || run.outcome) return null;
  return { speciesId: run.speciesId, act: run.act, floors: run.stats ? run.stats.floors : 0, actFloor: run.nodeId && run.map ? ((run.map.nodes.find((q) => q.id === run.nodeId) || {}).row ?? 0) : 0, hp: run.hp, maxHp: run.maxHp, gold: run.gold, dose: run.dose };
}
