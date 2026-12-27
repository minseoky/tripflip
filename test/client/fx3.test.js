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

test('window.__tf 는 debug(=?debug=1) 분기 안에서만 대입된다', () => {
  const src = readFileSync(new URL('../../src/client/main.js', import.meta.url), 'utf8');
  const lines = src.split('\n');
  const asg = lines.map((l, i) => [l, i]).filter(([l]) => /\bwin\.__tf\s*=|window\.__tf\s*=/.test(l));
  assert.equal(asg.length, 1);
  const before = lines.slice(0, asg[0][1]).reverse().find((l) => /^\s*if \(/.test(l));
  assert.match(before, /if \(debug\)/);
});
