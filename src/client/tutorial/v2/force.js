// Rules v2 튜토리얼용 난수 고정(순수): 다음 토스의 면(H/T)과 터짐 판정을 원하는 값으로 만든다.
// 엔진 API 는 건드리지 않고 상태의 rng.toss / rng.bust 정수 상태만 바꾼다(계약 V2 §3 의 스냅샷 필드).
import { tossOdds, peekFaces } from '../../../shared/v2/index.js';
import { mulberry32Step } from '../../../shared/rng.js';

/** toss 스트림 상태: 다음 토스가 원하는 면(H/T)이 나오게 하는 정수 상태. */
export function seedFor(pH, pJ, face, { from = 1 } = {}) {
  for (let n = from; n < 400000; n++) {
    const s = (Math.imul(n, 2654435761) >>> 0) || 1;
    if (peekFaces(s, pH, pJ, 1)[0].face === face) return s;
  }
  return null;
}

/** bust 스트림 상태: 다음 판정이 터짐(true)/안전(false) 이 되는 정수 상태. */
export function bustSeedFor(pBust, wantBust) {
  for (let n = 1; n < 400000; n++) {
    const s = (Math.imul(n, 2246822519) >>> 0) || 1;
    const r = Math.floor(mulberry32Step(s).value * 100);
    if ((r < pBust) === wantBust) return s;
  }
  return null;
}

/**
 * battle(엔진 상태, 제자리 수정) 의 inst 코인을 다음에 던질 때 face·bust 가 원하는 대로 나오게 한다.
 * face: 'H'|'T'|null, bust: true|false|null. 반환 { ok, pH, pJ, pBust }.
 * 터짐 판정이 없는 던지기(확률 0)에 bust:true 를 요구하면 ok:false.
 */
export function forceTossV2(content, battle, inst, { face = null, bust = null } = {}) {
  const od = tossOdds(content, battle, { inst, skipCashout: true });
  if (!od) return { ok: false, pH: 0, pJ: 0, pBust: 0 };
  const out = { ok: true, pH: od.pH, pJ: od.pJ, pBust: od.bustMax };
  if (face) {
    const s = seedFor(od.pH, od.pJ, face);
    if (s === null) return { ...out, ok: false };
    battle.rng.toss = s;
  }
  const pB = face && od.bustByFace[face] != null ? od.bustByFace[face] : od.bustMax;
  out.pBust = pB;
  if (bust !== null) {
    if (bust && pB <= 0) return { ...out, ok: false };
    if (pB > 0) {
      const sb = bustSeedFor(pB, !!bust);
      if (sb === null) return { ...out, ok: false };
      battle.rng.bust = sb;
    }
  }
  return out;
}
