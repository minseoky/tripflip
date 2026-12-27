// FX14: 소모품 칸 수(n)에 따라 줄이 오른쪽 버튼 묶음(메뉴·속도 / 주머니) 왼쪽 4px 여백에 오른쪽 정렬된다 — 4칸 이상에서도 겹치지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemRect, itemsX, MENU, SPEED, ITEM } from '../../src/client/battle/geom.js';
import { runItemRect, runItemsX } from '../../src/client/runscreens/hud.js';
import { itemsRect } from '../../src/client/tutorial/battle_rects.js';

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('전투 HUD: 3칸은 기존 자리, 4·5칸도 메뉴 버튼과 4px 이상 떨어진다', () => {
  assert.equal(itemsX(3), ITEM.x);
  for (const n of [3, 4, 5]) {
    const rects = Array.from({ length: n }, (_, i) => itemRect(i, n));
    const last = rects[n - 1];
    assert.ok(MENU.x - (last.x + last.w) >= 4, `n=${n}`);
    for (let i = 1; i < n; i++) assert.ok(!overlap(rects[i - 1], rects[i]));
    for (const r of rects) { assert.ok(!overlap(r, MENU)); assert.ok(!overlap(r, SPEED)); }
  }
  assert.ok(itemsX(4) < itemsX(3) && itemsX(5) < itemsX(4));
});

test('런 HUD: 3칸은 거의 기존 자리, 4·5칸도 주머니 버튼(x=569)과 4px 이상 떨어진다', () => {
  assert.ok(runItemsX(3) <= 480 && runItemsX(3) >= 478); // 3칸은 (거의) 기존 자리
  for (const n of [3, 4, 5]) {
    const last = runItemRect(n - 1, n);
    assert.ok(569 - (last.x + last.w) >= 4, `n=${n}`);
    assert.ok(runItemRect(0, n).x < runItemRect(1, n).x);
  }
});

test('튜토리얼 itemsRect 는 n 칸 전부를 덮는다', () => {
  const r = itemsRect(4);
  const last = itemRect(3, 4);
  assert.ok(r.x <= itemRect(0, 4).x && r.x + r.w >= last.x + last.w);
});
