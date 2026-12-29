// FX49 / P2-BG-1: 이벤트 코인 선택의 건너뛰기 — 화면에 적은 지급(표시)과 실제 지급이 같다.
// 정본은 엔진(건너뛰기 = 지급 0)이고, 화면(pending.js)은 별빛 조각 금액을 부제로 적지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';

const C = contentV2();

function baseRun(eventId, seed) {
  const run = structuredClone(V.createRun(C, { seed, speciesId: 'SP_glim' }).run);
  run.gold = 500;
  run.screen = 'event';
  run.event = { id: eventId, chosen: null, result: null, fx: [] };
  return run;
}

test('모든 이벤트 선택지 × 여러 시드: 코인 선택이 열리면 건너뛰기는 별빛 조각을 주지 않고, 화면도 금액을 적지 않는다', () => {
  const src = readFileSync(new URL('../../../src/client/runscreens/pending.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /건너뛰면 별빛 조각/, '부제에 건너뛰기 지급 금액 문구가 남아 있다');
  let opened = 0;
  for (const e of C.listEvents()) {
    e.choices.forEach((_, i) => {
      for (let seed = 1; seed <= 40; seed++) {
        const r = V.dispatchRun(C, baseRun(e.id, seed), { type: 'eventChoice', index: i });
        const p = r.run && r.run.pending;
        if (!p || p.kind !== 'coinChoice' || p.skippable === false) continue;
        opened++;
        const before = r.run.gold;
        const s = V.dispatchRun(C, r.run, { type: 'choose', skip: true });
        assert.notEqual(s.events[0]?.t, 'rejected', `${e.id}[${i}] 건너뛰기 거부`);
        assert.equal(s.run.gold, before, `${e.id}[${i}] 건너뛰기가 별빛 조각 ${s.run.gold - before} 을 지급`);
      }
    });
  }
  assert.ok(opened >= 5, `코인 선택 경로 ${opened}개만 확인`);
});
