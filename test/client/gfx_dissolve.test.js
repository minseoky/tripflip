// gfx/dissolve.js: 사망 분해 마스크·블록 파티클 규칙(tools/sprites/dissolve.py 의 JS 이식).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, thresholdMap, maskAt, makeBlocks, stepBlock } from '../../src/client/gfx/dissolve.js';

test('mulberry32: 시드 결정론, [0,1)', () => {
  const a = mulberry32(5); const b = mulberry32(5);
  for (let i = 0; i < 100; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
  assert.notEqual(mulberry32(5)(), mulberry32(6)());
});

test('thresholdMap: 순위 기반 균일 분포, 위쪽이 먼저 사라짐, 결정론', () => {
  const t = thresholdMap(16, 16, 7);
  assert.equal(t.length, 256);
  const sorted = [...t].sort((x, y) => x - y);
  sorted.forEach((v, i) => assert.ok(Math.abs(v - i / 256) < 1e-6));
  assert.deepEqual([...thresholdMap(16, 16, 7)], [...t]);
  // 윗 4행 평균 < 아랫 4행 평균
  const avg = (y0) => { let s = 0; for (let y = y0; y < y0 + 4; y++) for (let x = 0; x < 16; x++) s += t[y * 16 + x]; return s / 64; };
  assert.ok(avg(0) < avg(12));
});

test('maskAt: 12단계에서 남는 픽셀이 단조 감소, 마지막은 0', () => {
  const t = thresholdMap(32, 32, 3);
  const counts = Array.from({ length: 12 }, (_, k) => maskAt(t, k, 12).reduce((a, v) => a + v, 0));
  for (let k = 1; k < 12; k++) assert.ok(counts[k] < counts[k - 1]);
  assert.equal(counts[11], 0);
  assert.ok(counts[0] > 1024 * 0.85);
});

test('makeBlocks: 불투명 4×4 블록만, 최대 256, 색은 블록 최빈 인덱스, 결정론', () => {
  const w = 64; const h = 64;
  const idx = new Uint8Array(w * h).fill(255);
  for (let y = 8; y < 40; y++) for (let x = 8; x < 40; x++) idx[y * w + x] = (x < 24 ? 9 : 17);
  const bl = makeBlocks(idx, w, h, 1);
  assert.equal(bl.length, 64); // 32×32 영역 = 8×8 블록
  assert.ok(bl.length <= 256);
  for (const b of bl) { assert.ok(b.color === 9 || b.color === 17); assert.ok(b.life >= 20 && b.life <= 30); }
  assert.deepEqual(makeBlocks(idx, w, h, 1), bl);
  // 중심(24,24)에서 바깥쪽으로 퍼지고 위로 −0.5 편향
  const far = bl.find((b) => b.x === 8 && b.y === 8);
  assert.ok(far.vx < 0 && far.vy < 0);
  assert.equal(makeBlocks(new Uint8Array(w * h).fill(255), w, h).length, 0);
});

test('stepBlock: 중력 0.05, 수명 소진 시 false', () => {
  const p = { x: 0, y: 0, vx: 1, vy: 0, life: 2 };
  assert.equal(stepBlock(p), true);
  assert.equal(p.x, 1);
  assert.ok(Math.abs(p.vy - 0.05) < 1e-9);
  assert.equal(stepBlock(p), false);
});
