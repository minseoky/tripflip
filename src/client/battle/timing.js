// 전투 연출 타임라인 상수(한 곳) + 순수 계산. 1틱 = 1/60초. 적 턴 연출(enemyfx.js)과 하단 문구(notices.js)가 쓴다.
// 연출 속도 옵션(1×/1.5×/2×)의 배율을 받아 지연을 줄이되, 읽혀야 하는 문구는 NOTICE_MIN_FAST 밑으로 내려가지 않는다.

/** 적 행동 한 건의 단계 길이(틱, 속도 1×). 예고 → 모션(윈드업·돌진) → [명중: 이벤트가 만든다] → 복귀·여운. */
export const ENEMY = Object.freeze({
  telegraph: 21, // 0.35s: 하이라이트 + 행동 이름 라벨
  windup: 12, // 몸을 뒤로 젖힘
  dash: 8, // 돌진(여기서 끝나면 명중 이벤트가 이어진다)
  flight: 14, // 원거리: 투사체 비행
  bossWindup: 18, // 보스는 더 큰 윈드업
  bossDash: 10,
  support: 20, // 방어·버프·디버프·소환: 모션 길이
  hit: 18, // 0.3s: 단일 명중 뒤 머무름
  hitMulti: 9, // 다단 히트의 타마다
  ret: 12, // 복귀 모션
  recover: 15, // 0.25s 여운
  gap: 0, // 행동 사이 추가 간격(여운이 이미 간격 역할)
  dimAlpha: 0.55, // 행동하지 않는 적의 밝기
  popupMin: 60, // 적이 준 피해 숫자 체류(≥1.0s)
});

export const MOTION_KINDS = Object.freeze(['attack', 'ranged', 'defend', 'buff', 'debuff', 'summon']);

/** 속도 배율을 틱에 적용(최소 1). 배율은 1 이상으로 클램프. */
export function scaleTicks(n, speed = 1) {
  if (!(n > 0)) return 0;
  const s = speed > 0 ? speed : 1;
  return Math.max(1, Math.round(n / s));
}

/** 행동 종류·보스 여부에 따른 "명중 직전까지" 블로킹 길이(틱, 배율 전). */
export function actLeadTicks(kind, boss = false) {
  const tele = ENEMY.telegraph;
  if (kind === 'attack') return tele + (boss ? ENEMY.bossWindup + ENEMY.bossDash : ENEMY.windup + ENEMY.dash);
  if (kind === 'ranged') return tele + ENEMY.windup + ENEMY.flight; // 투사체가 도착하면 명중
  return tele + ENEMY.support;
}

/** 행동 한 건의 총 길이(틱): 예고+모션 + 명중(hits 번) + 여운. hits = 피해 이벤트 수(0 이면 명중 없음). */
export function actTotalTicks(kind, { boss = false, hits = 0, speed = 1 } = {}) {
  const hitTicks = hits <= 0 ? 0 : hits === 1 ? ENEMY.hit : ENEMY.hit + (hits - 1) * ENEMY.hitMulti;
  return scaleTicks(actLeadTicks(kind, boss), speed) + scaleTicks(hitTicks, speed) + scaleTicks(ENEMY.recover, speed);
}

// ── 하단 문구(이벤트 알림) ──
export const NOTICE = Object.freeze({
  baseTicks: 132, // 2.2s (기존 70틱의 ×1.8 이상)
  minTicks: 132,
  charTicks: 3, // 12자를 넘는 글자마다 +3틱
  freeChars: 12,
  fadeTicks: 30, // 0.5s 페이드아웃
  fastMinTicks: 96, // 2× 속도에서도 최소 1.6s
  maxLines: 3,
  dropTicks: 24, // 중요도 낮은 문구를 다음 입력에서 단축할 때 남기는 시간
});

/** 문구 체류 틱(페이드 제외). 글자 수 비례 + 속도 배율(최소 fastMinTicks). */
export function noticeTicks(text, speed = 1) {
  const len = [...String(text || '')].length;
  const base = Math.max(NOTICE.minTicks, NOTICE.baseTicks + Math.max(0, len - NOTICE.freeChars) * NOTICE.charTicks);
  return Math.max(NOTICE.fastMinTicks, scaleTicks(base, speed));
}
