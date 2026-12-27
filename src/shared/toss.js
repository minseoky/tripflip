// 토스 수식 — 확률·면 결정·버스트·콜·스트릭·패턴 순수 함수 (계약 §6, RULES §6·§8·§9·§12).
// 상태 객체가 아니라 원시 값을 받는다. rng 를 받는 함수만 난수를 소비한다.
import { DEFAULT_CONSTANTS } from './constants.js';
import { mulberry32Step } from './rng.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// §6.1 앞면 확률(정수 %)
export function headsChance(coin, ctx = {}, K = DEFAULT_CONSTANTS) {
  const { luck = 0, blessed = 0, jinx = 0, glitch = 0, headsBonus = 0 } = ctx;
  const base = coin.heads + (coin.merged ? K.MERGED_HEADS : 0);
  if (glitch > 0) return clamp(base, K.P_MIN, K.P_MAX);
  const l = clamp(luck, K.LUCK_MIN, K.LUCK_MAX);
  return clamp(base + l + 5 * blessed - 5 * jinx + headsBonus, K.P_MIN, K.P_MAX);
}

// §6.2 가장자리 확률(정수 %)
export function edgeChance(coin = {}, ctx = {}, K = DEFAULT_CONSTANTS) {
  const { edge = K.EDGE_BASE, merged = false } = coin;
  const { edgeBonus = 0, mergedEdgeBonus = 0 } = ctx;
  return clamp(edge + edgeBonus + (merged ? K.MERGED_EDGE + mergedEdgeBonus : 0), 0, K.EDGE_MAX);
}

// 만분율 정수(툴팁·봇)
export function faceOdds(pH, pE) {
  return { H: (100 - pE) * pH, T: (100 - pE) * (100 - pH), E: pE * 100 };
}

/**
 * 화면 표기용 정수 퍼센트 {H,T,E}(합 100). 모든 확률 표기는 이 함수 하나만 쓴다(HW-10).
 * 앞면 H·가장자리 E 는 반올림, 뒷면 T 는 남은 값 — 같은 코인이 곳곳에서 65%/64% 로 달라지지 않게.
 */
export function faceOddsPct(pH, pE) {
  const fo = faceOdds(pH, pE);
  const E = Math.round(fo.E / 100);
  const H = Math.round(fo.H / 100);
  return { H, T: 100 - H - E, E };
}

const pctOf = (rng) => (typeof rng.pct === 'function' ? rng.pct() : Math.floor(rng.next() * 100));

// §6.3 면 결정. hex 감소는 호출자 몫.
export function rollFace({ pH, pE, hex = 0 }, rng) {
  if (hex > 0) return { face: 'T', r1: null, r2: null, used: 0, hexUsed: true };
  const r1 = pctOf(rng);
  if (r1 < pE) return { face: 'E', r1, r2: null, used: 1, hexUsed: false };
  const r2 = pctOf(rng);
  return { face: r2 < pH ? 'H' : 'T', r1, r2, used: 2, hexUsed: false };
}

// foresight 미리보기: 상태 변화 없이 다음 n 회 토스 결과(hex 없음 가정)
export function peekFaces(rngState, pH, pE, n = 1) {
  const out = [];
  let s = rngState;
  const draw = () => {
    const r = mulberry32Step(s);
    s = r.state;
    return Math.floor(r.value * 100);
  };
  for (let k = 0; k < n; k++) {
    const r1 = draw();
    if (r1 < pE) {
      out.push({ face: 'E', r1, r2: null });
    } else {
      const r2 = draw();
      out.push({ face: r2 < pH ? 'H' : 'T', r1, r2 });
    }
  }
  return out;
}

// §8.2 배드 트립
export function effectiveSafe(tripSafe, tilt = 0) {
  return Math.max(0, tripSafe - tilt);
}

export function bustChance(trip, safe, K = DEFAULT_CONSTANTS) {
  return trip <= safe ? 0 : Math.min(K.BUST_CAP, K.BUST_STEP * (trip - safe));
}

export function rollBust(pBust, rng) {
  if (pBust === 0) return { bust: false, r: null };
  const r = pctOf(rng);
  return { bust: r < pBust, r };
}

// §3.3-5 토스 후 트립 증가량
export function tripGain({ coinTrip = 1, pushed = false, chill = 0, noTrip = false } = {}) {
  if (noTrip) return 0;
  return Math.max(0, coinTrip + (pushed ? 1 : 0) - (chill > 0 ? 1 : 0));
}

export function addTrip(trip, delta, K = DEFAULT_CONSTANTS) {
  return clamp(trip + delta, 0, K.TRIP_MAX);
}

// §8.3 배수 분자(분모 10)
export function tripMult({ trip = 0, hype = 0, tripMulBonus = 0, noTrip = false } = {}) {
  return 10 + (noTrip ? 0 : trip) + hype + tripMulBonus;
}

// §12 콜
export function callResult(called, face) {
  if (called == null) return { hit: null, miss: false };
  const hit = face === called || face === 'E';
  return { hit, miss: !hit };
}

export function callPct(callMulPct = 0, K = DEFAULT_CONSTANTS) {
  return K.CALL_MUL_PCT + callMulPct;
}

// §9 스트릭
export function facesMatch(a, b) {
  return a === b || a === 'E' || b === 'E';
}

export function streakAt(faces, i) {
  if (!Number.isInteger(i) || i < 0 || i >= faces.length) return 0;
  let n = 1;
  for (let j = i; j >= 1 && facesMatch(faces[j - 1], faces[j]); j--) n++;
  return n;
}

export function streakOf(faces) {
  return streakAt(faces, faces.length - 1);
}

export function streakRewards(streak, streakBonusMod = 0, K = DEFAULT_CONSTANTS) {
  return {
    bonus: streak >= 2 ? K.STREAK_BONUS + streakBonusMod : 0,
    draw: streak >= 3 ? 1 : 0,
    mojo: streak >= 4 ? 1 : 0,
    calls: streak >= 5 ? 1 : 0,
  };
}

// §9.3 패턴
export function faceString(table) {
  let s = '';
  for (const c of table) if (c && c.face != null) s += c.face;
  return s;
}

export function matchPattern(faceStr, pattern) {
  return faceStr.length >= pattern.length && faceStr.endsWith(pattern);
}

// §3.4 푸시·토스 모드
export function canPush(handCosts, mojo) {
  return handCosts.length >= 1 && handCosts.every((c) => c > mojo);
}

export function tossMode(cost, mojo, handCosts) {
  if (cost <= mojo) return 'mojo';
  return canPush(handCosts, mojo) ? 'push' : null;
}

// UI "다음 토스 배드 트립 n%"
export function bustOddsAfter({ trip = 0, coinTrip = 1, pushed = false, chill = 0, noTrip = false, tripSafe = 4, tilt = 0 } = {}, K = DEFAULT_CONSTANTS) {
  const next = addTrip(trip, tripGain({ coinTrip, pushed, chill, noTrip }), K);
  if (next === trip) return 0; // 증가 없음(0 이거나 상한)
  return bustChance(next, effectiveSafe(tripSafe, tilt), K);
}
