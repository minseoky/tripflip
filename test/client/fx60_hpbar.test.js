import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAL } from '../../src/client/text.js';
import { hpFill, blockFrac, blockBand, stepBand, HP_GHOST, HP_FLOOR, BLOCK_BAND } from '../../src/client/battle/v2/hpbar_model.js';

const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(PAL[a]), lum(PAL[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('적 체력은 주황 계열, 위험은 더 붉은 단계 + danger 표시', () => {
  assert.equal(hpFill('enemy', 1).idx, 24);
  assert.equal(hpFill('enemy', 0.31).danger, false);
  assert.deepEqual(hpFill('enemy', 0.3), { idx: 23, danger: true });
});
test('플레이어는 초록→노랑→주황 유지', () => {
  assert.deepEqual([1, 0.5, 0.3].map((f) => hpFill('player', f).idx), [16, 27, 24]);
});
test('팔레트 대비: 채움-바닥 ≥3:1, 잔상은 바닥과 구분되고 채움보다 어둡다', () => {
  for (const i of [24, 23, 16, 27]) assert.ok(ratio(i, HP_FLOOR) >= 3, `fill ${i}`);
  assert.ok(ratio(HP_GHOST, HP_FLOOR) >= 1.3);
  assert.ok(lum(PAL[HP_GHOST]) < lum(PAL[23]));
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(PAL[HP_GHOST].slice(i, i + 2), 16));
  assert.ok(r > g * 2 && r > b * 2, '붉은 계열');
  assert.notEqual(PAL[BLOCK_BAND], PAL[24]);
});
test('방어도 띠 길이 = min(1, block/maxHp)', () => {
  assert.equal(blockFrac(0, 40), 0);
  assert.equal(blockFrac(10, 40), 0.25);
  assert.equal(blockFrac(99, 40), 1);
  assert.deepEqual(blockBand(0, 40, 48), { len: 0, over: false });
  assert.deepEqual(blockBand(10, 40, 48), { len: 12, over: false });
  assert.deepEqual(blockBand(40, 40, 48), { len: 48, over: true });
  assert.equal(blockBand(1, 400, 48).len, 1);
});
test('트윈: 즉시/수렴', () => {
  assert.equal(stepBand(0, 1, true), 1);
  let s = 0; for (let i = 0; i < 12; i++) s = stepBand(s, 1, false);
  assert.equal(s, 1);
});
