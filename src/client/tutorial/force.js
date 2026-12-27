// 튜토리얼 시나리오용 RNG 주입(순수): 다음 토스의 면·배드 트립 판정을 원하는 값으로 만든다.
// 엔진 API 는 건드리지 않고 상태 객체의 rng.toss / rng.bust 정수 상태만 시나리오 값으로 바꾼다(계약 §8 의 상태 스냅샷 필드).
import { tossOdds } from '../../shared/battle.js';
import { peekFaces } from '../../shared/toss.js';
import { peekValues } from '../../shared/rng.js';

/** toss 스트림 상태: 다음 토스가 원하는 면(H/T/E)이 나오게 하는 정수 상태를 찾는다. */
export function seedFor(pH, pE, face, { from = 1 } = {}) {
  for (let n = from; n < 400000; n++) {
    const s = (Math.imul(n, 2654435761) >>> 0) || 1;
    if (peekFaces(s, pH, pE, 1)[0].face === face) return s;
  }
  return null;
}

/** bust 스트림 상태: 다음 판정이 배드 트립(true)/안전(false) 이 되는 정수 상태. */
export function bustSeedFor(pBust, wantBust) {
  for (let n = 1; n < 400000; n++) {
    const s = (Math.imul(n, 2246822519) >>> 0) || 1;
    const r = Math.floor(peekValues(s, 1)[0] * 100);
    if ((r < pBust) === wantBust) return s;
  }
  return null;
}

/**
 * battle(엔진 상태, 제자리 수정) 의 inst 코인을 다음에 던질 때 face·bust 가 원하는 대로 나오게 한다.
 * face: 'H'|'T'|'E'|null, bust: true|false|null. 반환 { ok, pH, pE, bustPct }.
 */
export function forceToss(content, battle, inst, { face = null, bust = null } = {}) {
  const od = tossOdds(content, battle, inst);
  const out = { ok: true, pH: od.pH, pE: od.pE, bustPct: od.bustPct };
  if (face) {
    const s = seedFor(od.pH, od.pE, face);
    if (s === null) return { ...out, ok: false };
    battle.rng.toss = s;
  }
  // [FX9] 판정 확률은 착지 면에 따라 다를 수 있다(즉시 효과·냉정) → 강제한 면의 값으로
  const pB = face && od.bustByFace && od.bustByFace[face] != null ? od.bustByFace[face] : od.bustPct;
  if (bust !== null && pB > 0) {
    const sb = bustSeedFor(pB, !!bust);
    if (sb === null) return { ...out, ok: false };
    battle.rng.bust = sb;
  }
  return out;
}
