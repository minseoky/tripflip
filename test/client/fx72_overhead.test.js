import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enemyOverheadLayout } from '../../src/client/battle/v2/hpbar_model.js';

// 글자 폭 근사(sm: 숫자 5px·'/' 4px) — 실제 폭은 브라우저 표(out/fx72/overlap_*.json)에서 측정
const sw = (s) => [...s].reduce((n, ch) => n + (ch === '/' ? 4 : 5), 0);
const CX = { 1: [500], 2: [440, 560], 3: [392, 488, 584] };
const GAP = 4;
const gap = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
const parts = (l) => ['bar', 'hp', 'block', 'chip'].filter((k) => l[k]).map((k) => [k, l[k]]);

const combos = [];
for (const n of [1, 2, 3]) for (const hp of ['9/9', '45/45', '123/123', '999/999']) for (const blk of [0, 5, 48, 120]) for (const chipW of [0, 40, 70, 84]) combos.push({ n, hp, blk, chipW });

test('적 1/2/3마리 × HP 자릿수 × 방어 × 칩 — 이웃 적 요소와 ≥4px', () => {
  for (const { n, hp, blk, chipW } of combos) {
    const ls = CX[n].map((cx) => enemyOverheadLayout({ cx, n, boss: false, by: 60, hpW: sw(hp), pitch: n > 1 ? CX[n][1] - CX[n][0] : 0, blockW: blk ? sw(`${blk}`) : 0, chipW }));
    for (let i = 0; i + 1 < ls.length; i++) for (const [ka, a] of parts(ls[i])) for (const [kb, b] of parts(ls[i + 1])) {
      assert.ok(gap(a, b) >= GAP, `n${n} ${hp} blk${blk} chip${chipW}: ${i}.${ka} ↔ ${i + 1}.${kb} gap ${gap(a, b)}`);
    }
  }
});

test('3마리: HP 숫자는 막대 위 중앙, 칩은 HP 위, 방패 아이콘 없음', () => {
  const l = enemyOverheadLayout({ cx: 488, n: 3, boss: false, by: 60, hpW: 42, blockW: 14, chipW: 60 });
  assert.equal(l.hp.x + l.hp.w / 2, 488);
  assert.ok(l.hp.y + l.hp.h <= l.bar.y);
  assert.ok(l.chip.y + l.chip.h <= l.hp.y);
  assert.equal(l.block.w, 14);
});

test('1~2마리는 FX60 현행 배치 그대로 — HP 오른쪽, 방패+숫자 왼쪽', () => {
  for (const n of [1, 2]) {
    const l = enemyOverheadLayout({ cx: 500, n, boss: false, by: 60, hpW: 42, blockW: 14, chipW: 60 });
    assert.equal(l.hp.x, 500 + 28 + 3);
    assert.equal(l.hp.y, 58);
    assert.equal(l.block.x, l.bar.x - 3 - 14 - 17);
    assert.equal(l.chip.y, 60 - 26 - 3);
  }
});

test('오른쪽 끝 밀기(UIQ7): 숫자가 화면 폭 636 을 넘지 않는다', () => {
  for (const n of [1, 3]) {
    const l = enemyOverheadLayout({ cx: 620, n, boss: false, by: 60, hpW: 42, blockW: 0, chipW: 0 });
    assert.ok(l.hp.x + l.hp.w <= 636 && l.bar.x + l.bar.w <= 636);
  }
});
