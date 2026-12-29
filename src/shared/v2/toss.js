// Rules v2 토스·열기 수식 — 원시 값을 받는 순수 함수(API_CONTRACT_V2 §3). rng 를 받는 함수만 난수를 소비한다.
import { DEFAULT_CONSTANTS_V2 } from './constants.js';
import { mulberry32Step } from '../rng.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pctOf = (rng) => (typeof rng.pct === 'function' ? rng.pct() : Math.floor(rng.next() * 100));

// 앞면 확률(정수 %): clamp(heads + 합성 5 + 10×축복 − 10×징크스 + headsBonus, 5, 95)
export function headsChance(coin, ctx = {}, K = DEFAULT_CONSTANTS_V2) {
  const { blessed = 0, jinx = 0, headsBonus = 0 } = ctx;
  return clamp(coin.heads + (coin.merged ? K.MERGED_HEADS : 0) + K.BLESS_PCT * blessed - K.BLESS_PCT * jinx + headsBonus, K.P_MIN, K.P_MAX);
}

// 잭팟 확률(정수 %): clamp(jackpot + jackpotBonus + 합성 3, 0, 50). FX67: 코인 jackpot 이 0 이면 보너스·합성과 상관없이 항상 0(잭팟 없음 코인).
export function jackpotChance(coin = {}, ctx = {}, K = DEFAULT_CONSTANTS_V2) {
  const { jackpot = K.JACKPOT_BASE, merged = false } = coin;
  const { jackpotBonus = 0 } = ctx;
  if (jackpot === 0) return 0;
  return clamp(jackpot + jackpotBonus + (merged ? K.MERGED_JACKPOT : 0), 0, K.JACKPOT_MAX);
}

// 만분율 정수
export function faceOdds(pH, pJ) {
  return { H: (100 - pJ) * pH, T: (100 - pJ) * (100 - pH), J: pJ * 100 };
}

// 면 결정. pJ = 0 이어도 r1 은 소비한다.
export function rollFace({ pH, pJ }, rng) {
  const r1 = pctOf(rng);
  if (r1 < pJ) return { face: 'J', r1, r2: null, used: 1 };
  const r2 = pctOf(rng);
  return { face: r2 < pH ? 'H' : 'T', r1, r2, used: 2 };
}

// 상태 변화 없이 다음 n 회 rollFace 결과(연속 토스 가정)
export function peekFaces(rngState, pH, pJ, n = 1) {
  const out = [];
  let s = rngState;
  const draw = () => {
    const r = mulberry32Step(s);
    s = r.state;
    return Math.floor(r.value * 100);
  };
  for (let k = 0; k < n; k++) {
    const r1 = draw();
    if (r1 < pJ) out.push({ face: 'J', r1, r2: null });
    else {
      const r2 = draw();
      out.push({ face: r2 < pH ? 'H' : 'T', r1, r2 });
    }
  }
  return out;
}

// 터질 확률(정수 %). 열기 0 이하는 항상 0, 그 밖엔 표 인덱스 clamp(heat − safeHeat, 0, HEAT_MAX)
export function bustChance(heat, safeHeat = 0, K = DEFAULT_CONSTANTS_V2) {
  if (heat <= 0) return 0;
  return K.BUST_PCT[clamp(heat - safeHeat, 0, K.HEAT_MAX)];
}

export function rollBust(pBust, rng) {
  if (pBust === 0) return { bust: false, r: null };
  const r = pctOf(rng);
  return { bust: r < pBust, r };
}

export function multPct(heat, multBonus = 0, K = DEFAULT_CONSTANTS_V2) {
  return K.MULT_PCT[clamp(heat, 0, K.HEAT_MAX)] + multBonus;
}

export function addHeat(heat, delta, K = DEFAULT_CONSTANTS_V2) {
  return clamp(heat + delta, 0, K.HEAT_MAX);
}

// 턴 시작 열기: 'flat'(v9~) = max(0, heat − HEAT_DECAY_FLAT) + 불씨, 'pct'(v8) = floor(heat × HEAT_CARRY_PCT / 100) + 불씨
export function carryHeat(heat, ember = 0, K = DEFAULT_CONSTANTS_V2) {
  const kept = (K.HEAT_CARRY_MODE ?? DEFAULT_CONSTANTS_V2.HEAT_CARRY_MODE) === 'pct'
    ? Math.floor((heat * K.HEAT_CARRY_PCT) / 100)
    : Math.max(0, heat - (K.HEAT_DECAY_FLAT ?? DEFAULT_CONSTANTS_V2.HEAT_DECAY_FLAT));
  return clamp(kept + ember, 0, K.HEAT_MAX);
}

// 터짐 자해 = floor(min(판 코인 수, 10) × pct / 100). 최소 1 규칙 없음.
export function bustSelfDamage(lost, bustDamagePct = 100, K = DEFAULT_CONSTANTS_V2) {
  return Math.floor((Math.min(lost, K.BUST_HP_CAP) * bustDamagePct) / 100);
}

// 연속(스트릭): J 는 와일드
export function facesMatch(a, b) {
  return a === b || a === 'J' || b === 'J';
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

export function faceString(table) {
  let s = '';
  for (const c of table) if (c && c.face != null) s += c.face;
  return s;
}

export function matchPattern(faceStr, pattern) {
  return faceStr.length >= pattern.length && faceStr.endsWith(pattern);
}
