// UIQ4: 결과 화면 — 버튼 줄과 「눌러서 건너뛰기」 안내가 겹치지 않는다(UIQ0 캡처 result_defeat_main 우하단 「둘러자세히뷔기」 재발 방지). 버튼끼리도 겹치지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESULT_BUTTONS, RESULT_SKIP_HINT } from '../../src/client/scenes/result.js';

const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('건너뛰기 안내는 어떤 버튼과도 겹치지 않는다', () => {
  for (const [name, r] of Object.entries(RESULT_BUTTONS)) assert.equal(hit(RESULT_SKIP_HINT, r), false, `skip hint ↔ ${name}`);
});

test('버튼 5개는 서로 겹치지 않고 640×360 안에 있다', () => {
  const list = Object.entries(RESULT_BUTTONS);
  for (const [n, r] of list) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 360, `${n} 화면 밖`);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) assert.equal(hit(list[i][1], list[j][1]), false, `${list[i][0]} ↔ ${list[j][0]}`);
});
