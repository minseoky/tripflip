// gfx/relicfx.js 순수 부분(FX19): 상태 판정, 모서리 점 시계방향 궤적, reduceFx 정지, 번쩍 전이, 그리기 안전.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  relicUseState, useTipLines, perimeterPoint, cornerDots, frameColors, flashProgress, observe, resetRelicFx, drawManualFx, drawUseChip, RING_MS, FLASH_MS, WAVE_MS,
} from '../../src/client/gfx/relicfx.js';

const loop = { id: 'REL_time_loop', manual: { label: '되감기', perCombat: 1, effects: [{ op: 'rewindTurn' }] } };
const glove = { id: 'REL_flip_glove', manual: { label: '뒤집기', perCombat: 2, effects: [{ op: 'flip', target: 'choose' }] } };
const passive = { id: 'REL_x', text: '패시브' };

test('상태 판정: 패시브·ready·used·sealed·blocked·outside', () => {
  assert.equal(relicUseState({ def: passive }).state, 'passive');
  assert.deepEqual(relicUseState({ def: loop, uses: 0, tableCount: 0 }), { state: 'ready', left: 1, max: 1, reason: '' });
  assert.equal(relicUseState({ def: loop, uses: 1 }).state, 'used');
  assert.equal(relicUseState({ def: glove, uses: 1, tableCount: 2 }).left, 1);
  assert.equal(relicUseState({ def: loop, sealed: true }).state, 'sealed');
  assert.equal(relicUseState({ def: glove, tableCount: 0 }).state, 'blocked');
  assert.match(relicUseState({ def: glove, tableCount: 0 }).reason, /판에 코인/);
  assert.equal(relicUseState({ def: glove, tableCount: 3 }).state, 'ready');
  assert.equal(relicUseState({ def: loop, uses: 1, outside: true }).state, 'ready'); // 전투 밖은 종류 표시
  assert.equal(relicUseState({ def: loop, sealed: true, uses: 1 }).state, 'sealed'); // 봉인이 소진보다 먼저
});

test('툴팁 첫 줄', () => {
  assert.deepEqual(useTipLines(relicUseState({ def: passive })), []);
  assert.match(useTipLines(relicUseState({ def: glove, tableCount: 1 }))[0].text, /^사용형 유물 · 클릭해서 사용\(전투당 2회\)$/);
  assert.match(useTipLines(relicUseState({ def: loop, uses: 1 }))[1].text, /이번 전투엔 이미 썼어요/);
});

test('모서리 점: 4개, 둘레 위, 시계방향, 한 바퀴 = RING_MS', () => {
  const d0 = cornerDots(0);
  assert.deepEqual(d0, [{ x: 0, y: 0 }, { x: 25, y: 0 }, { x: 25, y: 25 }, { x: 0, y: 25 }]);
  const q = cornerDots(RING_MS / 8); // 1/8 바퀴: 첫 점이 윗변을 따라 오른쪽으로
  assert.ok(q[0].x > 0 && q[0].y === 0);
  assert.ok(q[1].x === 25 && q[1].y > 0); // 우변은 아래로
  assert.ok(q[2].y === 25 && q[2].x < 25); // 아랫변은 왼쪽으로
  assert.ok(q[3].x === 0 && q[3].y < 25); // 좌변은 위로
  assert.deepEqual(cornerDots(RING_MS), d0);
  for (let ms = 0; ms < RING_MS; ms += 37) for (const p of cornerDots(ms)) assert.ok(p.x === 0 || p.x === 25 || p.y === 0 || p.y === 25);
  assert.deepEqual(perimeterPoint(1), perimeterPoint(0));
});

test('reduceFx: 점이 모서리에 정지, 번쩍 없음', () => {
  for (const ms of [0, 300, 777, 5000]) assert.deepEqual(cornerDots(ms, { reduce: true }), cornerDots(0));
  resetRelicFx();
  const used = relicUseState({ def: loop, uses: 1 });
  const ready = relicUseState({ def: loop, uses: 0 });
  observe('k', used, 0, { reduce: true });
  const o = observe('k', ready, 100, { reduce: true });
  assert.equal(o.flash, 0);
});

test('호버는 더 밝은 색, 번쩍은 흰빛', () => {
  assert.notDeepEqual(frameColors({}), frameColors({ hov: true }));
  assert.equal(frameColors({ flash: 0.5 }).outer, frameColors({ flash: 1 }).outer);
  assert.equal(flashProgress(0, null), 0);
  assert.ok(flashProgress(10, 0) > 0 && flashProgress(FLASH_MS, 0) === 0);
});

test('전이: used→ready 번쩍 1회(0.3s), 처음 본 ready 는 firstFlash 일 때만, 사용 직후 파동 동안 ready 모양 유지', () => {
  resetRelicFx();
  const ready = relicUseState({ def: loop, uses: 0 });
  const used = relicUseState({ def: loop, uses: 1 });
  assert.equal(observe('a', ready, 0).flash, 0); // 처음 본 ready: 번쩍 없음
  assert.ok(observe('b', ready, 0, { firstFlash: true }).flash > 0);
  assert.equal(observe('a', ready, 16).flash, 0);
  const u = observe('a', used, 32); // 사용: 파동 시작, 아직 ready 모양
  assert.equal(u.shown, 'ready');
  assert.equal(u.useAge, 0);
  assert.equal(observe('a', used, 32 + WAVE_MS + 20).shown, 'used');
  const back = observe('a', ready, 32 + WAVE_MS + 40); // 다음 전투/턴: 다시 ready
  assert.ok(back.flash > 0);
  assert.equal(observe('a', ready, 32 + WAVE_MS + 40 + FLASH_MS + 5).flash, 0);
  // 오래 안 그려지면 새로 본 것으로
  assert.equal(observe('a', ready, 99999).flash, 0);
});

test('그리기: 모든 상태에서 예외 없이, 패시브는 아무것도 안 그림', () => {
  let n = 0;
  const g = new Proxy({}, { get: (_t, k) => (k === 'fillRect' ? () => { n++; } : () => {}), set: () => true });
  resetRelicFx();
  for (const info of [relicUseState({ def: loop }), relicUseState({ def: loop, sealed: true }), relicUseState({ def: glove, tableCount: 0 })]) {
    drawManualFx(g, { x: 10, y: 10 }, { info, now: 100, hov: true, key: 'q' + info.state });
  }
  assert.ok(n > 40);
  n = 0;
  drawManualFx(g, { x: 0, y: 0 }, { info: relicUseState({ def: passive }), now: 0 });
  assert.equal(n, 0);
});
