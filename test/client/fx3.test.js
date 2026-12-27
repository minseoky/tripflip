// FX3: 코인 호버 흔들림이 옆면/세움 프레임을 건너뛰는지(HW-18), __tf 디버그 훅이 ?debug=1 가드 안에서만 만들어지는지(DY-11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idleSpinFrame, COIN_FRAMES } from '../../src/client/coinrender.js';

test('idleSpinFrame: 옆면(edge)·세움(stand) 프레임을 지나지 않는다', () => {
  const seen = new Set();
  for (let t = 0; t < 600; t++) seen.add(idleSpinFrame(t));
  for (const k of seen) assert.ok(['H', 'T'].includes(COIN_FRAMES[k].side), `frame ${k} 은 정면/뒷면 계열이어야 함`);
  assert.equal(idleSpinFrame(0), 0);
  assert.equal(idleSpinFrame(-5), 0);
});

test('FX15 idleSpinFrame: 시간이 지나면 앞(0)→뒤(6)→앞으로 한 바퀴 돈다(뒷면이 보인다)', () => {
  const seen = new Set();
  for (let t = 0; t < 600; t++) seen.add(idleSpinFrame(t));
  assert.ok(seen.has(0) && seen.has(6), '앞·뒤 프레임이 모두 나타나야 함');
  const T = [];
  for (let t = 0; t < 200; t++) if (COIN_FRAMES[idleSpinFrame(t)].side === 'T') T.push(t);
  assert.ok(T.length > 0 && T[0] > 0);
  // 위상이 0→π 를 지난다: 각도가 0..180 구간 프레임을 순서대로 거친다
  const order = [];
  for (let t = 0; t < 200; t += 4) { const k = idleSpinFrame(t); if (order[order.length - 1] !== k) order.push(k); }
  assert.deepEqual(order.slice(0, 6), [0, 1, 2, 4, 5, 6]);
});

test('FX15 spinOpts: 장치 무관 회전, reduceFx 는 1.2초마다 앞/뒤 크로스페이드', async () => {
  const { spinOpts, idleFadeSpin } = await import('../../src/client/coinrender.js');
  assert.equal(spinOpts(0, false).xfade, 0);
  const fr = new Set();
  for (let t = 0; t < 300; t++) fr.add(spinOpts(t, false).frame);
  assert.ok(fr.has(6));
  for (let t = 0; t < 300; t++) assert.equal(spinOpts(t, true).frame, 0);
  assert.equal(idleFadeSpin(0).xfade, 0); // 시작은 앞면
  assert.equal(idleFadeSpin(71).xfade, 0);
  assert.equal(idleFadeSpin(72 + 20).xfade, 1); // 1.2초 뒤 뒷면
  assert.equal(idleFadeSpin(144 + 20).xfade, 0); // 다시 앞면
  assert.ok(idleFadeSpin(72 + 6).xfade > 0 && idleFadeSpin(72 + 6).xfade < 1);
});

test('window.__tf 는 debug(=?debug=1) 분기 안에서만 대입된다', () => {
  const src = readFileSync(new URL('../../src/client/main.js', import.meta.url), 'utf8');
  const lines = src.split('\n');
  const asg = lines.map((l, i) => [l, i]).filter(([l]) => /\bwin\.__tf\s*=|window\.__tf\s*=/.test(l));
  assert.equal(asg.length, 1);
  const before = lines.slice(0, asg[0][1]).reverse().find((l) => /^\s*if \(/.test(l));
  assert.match(before, /if \(debug\)/);
});
