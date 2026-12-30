import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measureText } from '../../src/client/text.js';
import { shopNameLines, shopCoinLayout, SHOP_NAME_W, SHOP_SLOT } from '../../src/client/scenes/shop_name_model.js';

const coins = JSON.parse(readFileSync('data/v2/coins.json', 'utf8')).coins;
const names = [...new Set(coins.map((c) => c.name))];

test('상점 코인 이름 전수 — 줄임표 없이 2줄 이내, 낱말 중간 끊김 없음', () => {
  assert.ok(names.length >= 186);
  for (const n of names) {
    const lines = shopNameLines(n);
    assert.ok(lines.length <= 2, `${n}: ${lines.length}줄`);
    assert.ok(!lines.join('').includes('…'), n);
    assert.equal(lines.join(' ').replace(/\s+/g, ' '), n.replace(/\s+/g, ' '), `${n} 내용 보존`);
    for (const l of lines) assert.ok(measureText(l, 'sm') <= SHOP_NAME_W, `${n}: ${l}`);
    const words = n.split(' ');
    for (const l of lines) for (const w of l.split(' ')) assert.ok(words.includes(w), `${n} 낱말 끊김 ${l}`);
  }
});

test('이름 줄 사각형 — 가격 영역·칸 밖·이웃 칸 이름과 겹치지 않는다', () => {
  const rect = { x: 183, y: 54 };
  assert.ok(SHOP_NAME_W <= 70 - 4, '이웃 칸 이름 간격 ≥4');
  for (const n of names) for (const price of [5, 45, 130, 999]) {
    const L = shopCoinLayout({ x: rect.x, y: rect.y, lines: shopNameLines(n).map((s) => measureText(s, 'sm')), priceW: measureText(String(price), 'sm') + 14 });
    for (const r of L.names) {
      assert.ok(r.y + r.h + 2 <= L.price.y, `${n}: 가격과 닿음`);
      assert.ok(r.x >= rect.x + 24 - SHOP_NAME_W / 2 - 1 && r.x + r.w <= rect.x + 24 + SHOP_NAME_W / 2 + 1);
    }
    assert.ok(L.price.y + L.price.h <= rect.y + SHOP_SLOT.h, `${n}: 가격이 칸 밖`);
    assert.ok(L.names[0].y >= rect.y + 64, '카드(64px) 아래부터');
  }
});

test('1줄 이름도 가격 줄은 같은 높이(칸마다 가격이 들쭉날쭉하지 않는다)', () => {
  const a = shopCoinLayout({ x: 0, y: 54, lines: [30], priceW: 20 });
  const b = shopCoinLayout({ x: 0, y: 54, lines: [30, 40], priceW: 20 });
  assert.equal(a.price.y, b.price.y);
});
