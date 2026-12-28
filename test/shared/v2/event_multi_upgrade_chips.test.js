// 깨진 스테인드글라스(면 강화 2회): 선택이 두 번 이어져도 결과 칩에 강화가 두 번 모두 남는다.
// 회귀: 클라이언트가 마지막 선택의 이벤트만 모아 "앞면 강화" 한 칩만 보였다(중간 단계 누락).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { summarizeEvents } from '../../../src/client/runscreens/model.js';
import { readFileSync } from 'node:fs';

const C = contentV2();

test('면 강화 2회 이벤트: 단계별 이벤트를 모두 모으면 칩이 2개', () => {
  let run = V.createRun(C, { seed: 7, speciesId: 'SP_glim' }).run;
  run = { ...run, screen: 'event', event: { id: 'EV_broken_stained_glass', chosen: null, result: null, fx: [] } };
  let r = V.dispatchRun(C, run, { type: 'eventChoice', index: 1 });
  const acc = [...r.events];
  let steps = 0;
  while (r.run.pending && steps++ < 4) {
    const a = V.legalRunActions(C, r.run).find((x) => x.type === 'choose');
    r = V.dispatchRun(C, r.run, a);
    acc.push(...r.events); // 클라이언트 event.js 의 onStep 과 같은 누적
  }
  const chips = summarizeEvents(acc, C).filter((c) => /강화/.test(c.text));
  assert.equal(chips.length, 2, JSON.stringify(chips.map((c) => c.text)));
  assert.equal((r.run.event.fx || []).filter((e) => e.t === 'coinUpgraded').length, 2); // 이어하기 복원용 로그도 2개
});

test('이벤트 화면은 선택 단계마다 이벤트를 누적한다(onStep)', () => {
  const ev = readFileSync(new URL('../../../src/client/scenes/event.js', import.meta.url), 'utf8');
  const pf = readFileSync(new URL('../../../src/client/runscreens/pending.js', import.meta.url), 'utf8');
  assert.match(pf, /owner\.onStep\(res\)/);
  assert.match(ev, /onStep:\s*\(res\)\s*=>\s*\{\s*acc\.push\(\.\.\.res\.events\)/);
  assert.doesNotMatch(ev, /onSettled:\s*\(res\)\s*=>\s*\{\s*acc\.push/);
});
