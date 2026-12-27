// 보상 화면 회귀: 코인 설명 상자가 열 폭·영역 바닥 안에 있고, 오른쪽 패널(골드·유물·소모품·버튼)과 절대 교차하지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { COIN_AREA, coinColumns, coinDescLayout, rewardRight, rightRects, rectsOverlap, RIGHT_X } from '../../src/client/runscreens/reward_layout.js';
import { measureText } from '../../src/client/text.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);
const coinList = Array.isArray(raw.coins) ? raw.coins : raw.coins.coins;
const views = coinList.map((c) => content.coinView({ id: c.id, up: { H: 0, T: 0 }, merged: false }));
const textLen = (v) => ['H', 'T', 'E'].reduce((s, f) => s + (v.faces[f] ? (v.faces[f].text || '').length : 0), 0);
const longest = [...views].sort((a, b) => textLen(b) - textLen(a)).slice(0, 8);
const BOTTOM = COIN_AREA.y + COIN_AREA.h;
const SCENARIOS = [
  { relicMode: 'none', hasItem: false }, { relicMode: 'auto', relicN: 1, hasItem: true }, { relicMode: 'pick', relicN: 3, hasItem: true },
  { relicMode: 'pick', relicN: 3, hasItem: false }, { relicMode: 'none', hasItem: true },
];

test('가장 긴 설명 상위 코인 × 3·4열 × 모든 위치: 설명 상자는 열·영역 안, 오른쪽 패널과 교차 없음', () => {
  assert.ok(longest.length >= 5);
  for (const n of [3, 4]) {
    for (const sc of SCENARIOS) {
      const right = rightRects(rewardRight(sc));
      for (const v of longest) {
        for (let pos = 0; pos < n; pos++) {
          const col = coinColumns(COIN_AREA, n)[pos];
          const L = coinDescLayout(v, col, { bottom: BOTTOM });
          const b = L.box;
          const tag = `${v.id} n=${n} pos=${pos}`;
          assert.ok(b.x >= col.x && b.x + b.w <= col.x + col.w, `열 폭 안 ${tag}`);
          assert.ok(b.x + b.w <= COIN_AREA.x + COIN_AREA.w, `428 이내 ${tag}`);
          assert.ok(b.y + b.h <= BOTTOM, `영역 바닥 이내 ${tag}: ${b.y + b.h}`);
          for (const r of L.rows) for (const ln of r.lines) assert.ok(measureText(ln, 'sm') <= col.w - 25, `줄 폭 ${tag}: ${ln}`);
          for (const r of right) assert.ok(!rectsOverlap(b, r), `오른쪽 패널과 교차 ${tag} ${JSON.stringify(r)}`);
          assert.ok(!rectsOverlap(col, { x: RIGHT_X, y: 0, w: 192, h: 360 }), `열이 오른쪽 영역 침범 ${tag}`);
        }
      }
    }
  }
});

test('오른쪽 패널 사각형끼리 겹치지 않고 화면·버튼 줄 위에 있다', () => {
  for (const sc of SCENARIOS) {
    const L = rewardRight(sc);
    const list = rightRects(L);
    for (let i = 0; i < list.length; i++) {
      assert.ok(list[i].x >= RIGHT_X && list[i].x + list[i].w <= 640 && list[i].y + list[i].h <= 360);
      for (let j = i + 1; j < list.length; j++) assert.ok(!rectsOverlap(list[i], list[j]), `${JSON.stringify(sc)} ${i}/${j}`);
    }
    for (const r of [L.relic, L.item].filter(Boolean)) assert.ok(r.y + r.h <= L.skip.y - 4, '버튼 줄 위');
  }
});

test('설명이 길어 줄 수를 줄이면 …으로 끝난다(영역 바닥은 넘지 않는다)', () => {
  const long = { id: 'x', rarity: 'common', cost: 1, faces: { H: { text: '아주 긴 설명 '.repeat(14) }, T: { text: '뒷면 '.repeat(20) }, E: { text: '가장자리 '.repeat(20) } } };
  const col = coinColumns(COIN_AREA, 4)[3];
  const L = coinDescLayout(long, col, { bottom: BOTTOM });
  assert.ok(L.truncated && L.rows.some((r) => r.lines[r.lines.length - 1].endsWith('…')));
  assert.ok(L.box.y + L.box.h <= BOTTOM);
});

test('실제 코인 전수: 3·4열 설명이 모두 영역 안', () => {
  for (const v of views) for (const n of [3, 4]) {
    for (const col of coinColumns(COIN_AREA, n)) { const L = coinDescLayout(v, col, { bottom: BOTTOM }); assert.ok(L.box.y + L.box.h <= BOTTOM, `${v.id} n=${n}`); }
  }
});
