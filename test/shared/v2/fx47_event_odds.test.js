// FX47-2: 이벤트가 화면에 적은 "N%" 는 엔진이 실제로 굴리는 확률과 ±0.5%p 안에서 같다(몬테카를로 10만 회).
// 문구는 데이터(chance.p)에서 나오고, 라벨의 "<등급> 코인" 은 실제 뽑힌 코인의 등급과 맞는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';

const C = contentV2();
const N = 100000;
const EVENTS = C.listEvents();

function baseRun(eventId) {
  let run = V.createRun(C, { seed: 3, speciesId: 'SP_glim' }).run;
  run = structuredClone(run);
  run.gold = 999;
  run.screen = 'event';
  run.event = { id: eventId, chosen: null, result: null, fx: [] };
  return run;
}
const reseed = (run, i) => {
  const r = { ...run, rng: { ...run.rng } };
  for (const k of Object.keys(r.rng)) if (typeof r.rng[k] === 'number') r.rng[k] = (Math.imul(i + 1, 2654435761) ^ Math.imul(k.length + 7, 40503)) >>> 0;
  return r;
};

describe('이벤트 확률 표기 == 실제 확률(FX47-2)', () => {
  test('chance 가 있는 모든 선택지: 라벨의 앞쪽 N% 와 실제 성공률 차이 ≤ 0.5%p', () => {
    const cases = [];
    for (const e of EVENTS) e.choices.forEach((c, i) => { if (c.chance) cases.push({ e, c, i }); });
    assert.ok(cases.length >= 10, `chance 선택지 ${cases.length}`);
    const bad = [];
    for (const { e, c, i } of cases) {
      const shown = Number(c.label.match(/(\d+)\s*%\s*:/)?.[1]);
      assert.ok(Number.isFinite(shown), `${e.id}: 라벨에 확률 없음 "${c.label}"`);
      const base = baseRun(e.id);
      let hit = 0;
      let n = 0;
      for (let k = 0; k < N; k++) {
        const r = V.dispatchRun(C, reseed(base, k), { type: 'eventChoice', index: i });
        const res = r.events.find((x) => x.t === 'eventResult'); // 전투로 이어지는 분기는 run.event 가 비워지므로 이벤트 로그가 정본
        if (!res || res.success === null || res.success === undefined) continue;
        n++;
        if (res.success) hit++;
      }
      assert.ok(n > N * 0.9, `${e.id}[${i}] 굴림 ${n}`);
      const real = (hit / n) * 100;
      if (Math.abs(real - shown) > 0.5) bad.push(`${e.id}[${i}] 표기 ${shown}% ≠ 실제 ${real.toFixed(2)}%`);
    }
    assert.deepEqual(bad, []);
  });

  test('가챠 기계: 안내·라벨의 "희귀 코인 15%" 가 데이터(chance.p·coinChoice.rarity)에서 나온 값이고, 그 분기는 희귀 코인만 낸다', () => {
    const e = EVENTS.find((x) => x.id === 'EV_gacha_machine');
    const ch = e.choices[0];
    const p = Math.round(ch.chance.p * 100);
    assert.match(e.text.join(' '), new RegExp(`희귀 코인 ${p}%`));
    assert.match(ch.label, new RegExp(`${p}%: 희귀 코인`));
    const rarity = ch.chance.effects.find((o) => o.op === 'coinChoice').rarity;
    assert.equal(rarity, 'rare');
    const seen = new Set();
    for (let k = 0; k < 400; k++) {
      const r = V.dispatchRun(C, reseed(baseRun(e.id), k), { type: 'eventChoice', index: 0 });
      if (r.run.event.success && r.run.pending) for (const id of r.run.pending.coins) seen.add(C.getCoin(id).rarity);
    }
    assert.deepEqual([...seen], ['rare']);
  });
});
