// RULE1 — 턴 사이 열기 유지: v8 은 절반(floor(heat/2)), v9 부터 3단계씩 감소 clamp(max(0, heat-3)+불씨, 0..HEAT_MAX).
// 'pct' 모드는 v8 규칙(되돌리기용). 근거: docs/playtest/PLAY2_REVIEW.md §주인님 요청.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadV2, v2Raw, startV2 } from '../../helpers/v2.js';

let V;
let C;
describe('RULE1 · 열기 유지 3단계 감소', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  test('기본 상수: flat 모드, 3씩, pct 값은 되돌리기용으로 유지', () => {
    assert.equal(V.V2_CONSTANTS.HEAT_CARRY_MODE, 'flat');
    assert.equal(V.V2_CONSTANTS.HEAT_DECAY_FLAT, 3);
    assert.equal(V.V2_CONSTANTS.HEAT_CARRY_PCT, 50);
    assert.equal(C.constants.HEAT_CARRY_MODE, 'flat');
    assert.equal(C.constants.HEAT_DECAY_FLAT, 3);
  });

  const FLAT = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7];
  for (let h = 0; h <= 10; h++) {
    test(`열기 ${h} → 다음 턴 ${FLAT[h]}`, () => {
      assert.equal(V.carryHeat(h, 0), FLAT[h]);
    });
  }
  test('예시: 8→5, 5→2, 3 이하→0, 10→7', () => {
    assert.deepEqual([8, 5, 3, 2, 0, 10].map((h) => V.carryHeat(h, 0)), [5, 2, 0, 0, 0, 7]);
  });
  test('불씨는 감소 뒤에 더하고 0..HEAT_MAX 로 clamp', () => {
    assert.equal(V.carryHeat(2, 2), 2);
    assert.equal(V.carryHeat(8, 2), 7);
    assert.equal(V.carryHeat(10, 5), 10);
    assert.equal(V.carryHeat(0, 3), 3);
    assert.equal(V.carryHeat(10, 9), 10);
  });
  test('모드 전환: pct 는 v8 절반 규칙, 감소량은 상수 반영', () => {
    const pct = { ...V.V2_CONSTANTS, HEAT_CARRY_MODE: 'pct' };
    assert.equal(V.carryHeat(7, 0, pct), 3);
    assert.equal(V.carryHeat(10, 1, pct), 6);
    const d2 = { ...V.V2_CONSTANTS, HEAT_DECAY_FLAT: 2 };
    assert.equal(V.carryHeat(8, 0, d2), 6);
  });

  describe('엔진 통합', () => {
    function cashAt(heat, mut) {
      const s = startV2(V, C, {}, (x) => { x.player.heat = heat; if (mut) mut(x); });
      return V.dispatch(C, s, { type: 'cashout' });
    }
    test('정산 뒤 다음 턴 시작 열기 = carryHeat(열기)', () => {
      for (const h of [8, 5, 3]) {
        const r = cashAt(h);
        if (r.state.phase !== 'toss') continue; // 전투가 끝났으면 건너뜀
        assert.equal(r.state.player.heat, V.carryHeat(h, r.state.player.statuses.ember ?? 0, C.constants), `열기 ${h}`);
      }
    });
    test('heatCap 은 감소 뒤 적용', () => {
      const r = cashAt(10, (x) => { x.modifiers.heatCap = 4; });
      if (r.state.phase === 'toss') assert.equal(r.state.player.heat, 4);
    });
    test('noHeat 면 0', () => {
      const r = cashAt(6, (x) => { x.modifiers.noHeat = true; });
      if (r.state.phase === 'toss') assert.equal(r.state.player.heat, 0);
    });
    test('heatView.carryNext 가 새 규칙', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 8; });
      assert.equal(V.heatView(C, s).carryNext, 5);
    });
  });
});
