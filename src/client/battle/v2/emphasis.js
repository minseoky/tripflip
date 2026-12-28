// 연출 강약(FX25): 사건 → tier(0 무연출 · 1 약 · 2 보통 · 3 강 · 4 최대) 순수 계산 + 반복 압축 곡선.
// "반복되는 것은 빠르게, 특별한 것은 강렬하게". 상수는 data/v2/tuning.json 의 `emphasis` 로 덮어쓴다(cfgOf).
// 배너·문구 조건(안전 배너·대박·연속 문구)의 정본도 여기다 — TXT1c 와 director/fx 가 이 함수를 부른다.

export const EMPHASIS = Object.freeze({
  safeMaxPct: 15, // 일반 토스(터질 확률 미만) = tier 0~1, 안전 배너 없음
  nearMaxPct: 35, // 15~35% 통과 = tier 2(아슬 미니 연출), 이상 = tier 3
  extremePct: 60, // 이 이상을 넘기면 tier 4
  bannerBigPct: 25, // 안전 배너 큰 글씨(scale 2) 기준(TEXT_DIET §6)
  quietPct: 5, // 이 미만 통과는 tier 0(소리만)
  highHeat: 7, // 열기 이 이상의 정산 성공 = tier 3
  bigMult: 220, // 정산 배수(×2.2 = 열기 7) 이상 = 대박(TEXT_DIET §6)
  crisisHpPct: 30, // 체력이 이 % 이하면 위기 → 터짐·보스 공격 tier +1
  streakText: 3, // 연속 ×n 문구는 n ≥ 3 부터(2 는 불꽃·소리만)
  repeat: [100, 70, 45], // 같은 종류 연출 1회차·2회차·3회차 이상 길이 %
  releasePct: 60, // tier ≤ 1 토스는 비행의 이 %가 지나면 다음 코인을 던질 수 있다
  enemyRepeat: [100, 70, 50], // 적 행동 반복 압축(읽혀야 해서 토스보다 완만)
  resetTier: 3, // 이 tier 이상 사건이 끼면 반복 횟수 리셋
});

export const cfgOf = (raw2) => ({ ...EMPHASIS, ...((raw2 && raw2.tuning && raw2.tuning.emphasis) || {}) });
const clampTier = (n) => Math.max(0, Math.min(4, Math.round(n)));
const isHot = (c, hpPct) => typeof hpPct === 'number' && hpPct <= c.crisisHpPct;

/** 토스 한 번의 결과. in = { pBust(%, 판정 시점), bust, jackpot, heat(착지 후), hpPct, selfDamage } */
export function tossTier(i, c = EMPHASIS) {
  const p = Number(i.pBust) || 0;
  if (i.bust) return clampTier(3 + (isHot(c, i.hpPct) || (i.heat || 0) >= c.highHeat ? 1 : 0));
  let t;
  if (p < c.quietPct) t = 0;
  else if (p < c.safeMaxPct) t = 1;
  else if (p < c.nearMaxPct) t = 2;
  else if (p < c.extremePct) t = 3;
  else t = 4;
  if (i.jackpot) t = Math.max(3, t + (p >= c.safeMaxPct ? 1 : 0));
  return clampTier(t);
}

/** 정산. in = { mult(×100), heat, kills: [{ kind: 'normal'|'elite'|'boss' }], jackpot, hpPct } */
export function cashoutTier(i, c = EMPHASIS) {
  const kills = i.kills || [];
  if (kills.some((k) => k.kind === 'boss')) return 4;
  let t = 1;
  if (kills.length) t = 2;
  if (kills.some((k) => k.kind === 'elite') || kills.length >= 2) t = 3;
  if (i.jackpot) t = Math.max(t, 3);
  if ((i.mult || 0) >= c.bigMult || (i.heat || 0) >= c.highHeat) t = Math.max(t, 3);
  if ((i.mult || 0) >= 300 && (kills.length || i.jackpot)) t = 4;
  return clampTier(t);
}

/** 보스 단계 전환: 마지막 단계 4, 그 앞 3. */
export const phaseTier = ({ phase = 1, last = false } = {}) => (last || phase >= 2 ? 4 : 3);

/** 적 행동 한 건. in = { boss, elite, hpLoss, hpPct } */
export function enemyActTier(i, c = EMPHASIS) {
  let t = i.boss ? 3 : i.elite ? 2 : 1;
  if ((i.hpLoss || 0) >= 15) t += 1;
  if (t >= 2 && isHot(c, i.hpPct)) t += 1;
  return clampTier(t);
}

/** 연속(streak) ×n: 2 는 불꽃·소리만, 3 부터 문구. */
export const streakTier = (n, c = EMPHASIS) => (n >= 5 ? 3 : n >= c.streakText ? 2 : 1);
export const streakShowsText = (n, c = EMPHASIS) => n >= c.streakText;

/** 입장: 일반 1 · 엘리트 3 · 보스 4(암전 + 타이틀 카드). */
export const entryTier = (kind) => (kind === 'boss' ? 4 : kind === 'elite' ? 3 : 1);

/** "안전" 배너 조건(TEXT_DIET §6). null = 문구 없음(소리·링만). scale 1/2, ticks, hold(배너 뒤 쉼). 느낌표 없음. */
export function safeBanner(pBust, tier = 0, c = EMPHASIS) {
  if (!(pBust >= c.safeMaxPct)) return null;
  const big = pBust >= c.bannerBigPct || tier >= 3;
  return { scale: tier >= 4 ? 3 : big ? 2 : 1, ticks: big ? 44 : 34, hold: big ? 12 : 4 };
}

/** 대박 정산 조건(TEXT_DIET §6): 배수 ≥ bigMult · 엘리트/보스 처치 · 2마리 이상 처치 · 잭팟 면. 일반 1마리 처치는 아니다. */
export function isBigCashout({ mult = 0, kills = [], jackpot = false } = {}, c = EMPHASIS) {
  return mult >= c.bigMult || jackpot || kills.length >= 2 || kills.some((k) => k.kind === 'elite' || k.kind === 'boss');
}

/** 반복 압축 배율(0~1): n = 같은 종류가 연달아 나온 횟수(0 = 첫 번째). */
const curveAt = (curve, n) => (curve[Math.max(0, Math.min(curve.length - 1, n))] ?? 100) / 100;
export const repeatFactor = (n, c = EMPHASIS) => curveAt(c.repeat, n);

/** 연출 속도 설정 → 모션 생략 여부. 즉시(speed ≥ 3)는 tier ≤ 2 모션을 건너뛴다. */
export const skipsMotion = (tier, speed = 1) => speed >= 3 && tier <= 2;

/**
 * 종류별 반복 카운터. note(kind, tier) 가 이번 연출의 길이 배율을 돌려주고 카운터를 올린다.
 * tier ≥ resetTier 인 특별 사건이 끼면 모든 종류의 카운터를 리셋(그 사건 자체는 항상 100%).
 */
export function createTempo(c = EMPHASIS, curve = c.repeat) {
  const runs = new Map();
  return {
    note(kind, tier = 1) {
      if (tier >= c.resetTier) { runs.clear(); return 1; }
      const n = runs.get(kind) || 0;
      runs.set(kind, n + 1);
      return curveAt(curve, n);
    },
    peek(kind) { return curveAt(curve, runs.get(kind) || 0); },
    reset() { runs.clear(); },
    count: (kind) => runs.get(kind) || 0,
  };
}
