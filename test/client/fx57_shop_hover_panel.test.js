// FX57: 상점 하단 설명창 = 호버 미리보기(코인·유물·소모품), 해제 시 선택 항목, 떠다니는 툴팁 없음.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPanelFocus, HOLD } from '../../src/client/scenes/shop_panel.js';

const src = fs.readFileSync(new URL('../../src/client/scenes/shop.js', import.meta.url), 'utf8');

describe('상점 하단 패널 포커스(FX57)', () => {
  for (const k of ['coin:1', 'relic:0', 'item:2']) {
    test(`${k} 호버 → 패널 = 호버 칸`, () => {
      const f = createPanelFocus();
      f.update(k, 1);
      assert.equal(f.key('coin:0'), k);
    });
  }
  test('호버 없으면 선택 항목', () => {
    const f = createPanelFocus();
    assert.equal(f.key('coin:0'), 'coin:0');
    assert.equal(f.key(null), null);
  });
  test('호버 해제 → 디바운스 뒤 선택 항목으로 복귀', () => {
    const f = createPanelFocus();
    f.update('relic:0', 10);
    f.update(null, 10 + HOLD);
    assert.equal(f.key('coin:0'), 'relic:0');
    f.update(null, 10 + HOLD + 1);
    assert.equal(f.key('coin:0'), 'coin:0');
  });
  test('칸 사이를 건너도 깜빡이지 않는다', () => {
    const f = createPanelFocus();
    f.update('coin:0', 1); f.update(null, 2);
    assert.equal(f.key('item:0'), 'coin:0');
    f.update('coin:1', 3);
    assert.equal(f.key('item:0'), 'coin:1');
  });
  test('shop.js: 코인 툴팁 제거·안내 문구·패널 포커스 사용', () => {
    assert.ok(!/drawCoinTip|shopcoin/.test(src));
    assert.match(src, /올리거나 누르면 설명이 떠요\. 사려면 「구매」 버튼을 눌러요\./);
    assert.match(src, /createPanelFocus/);
  });
});
