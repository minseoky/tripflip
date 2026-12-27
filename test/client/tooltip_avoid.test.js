// 툴팁 금지 영역(FX12): 툴팁·키워드 패널은 조작 버튼(등록된 금지 사각형)을 덮지 않는다 — 후보 위치 선택·회피·모두 겹칠 때의 폴백.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePanel, avoid, avoidRects, clearAvoid, rectsOverlap, AVOID_TTL } from '../../src/client/tooltip.js';
import { placeBeside } from '../../src/client/keywords/layout.js';

const SCREEN = { w: 640, h: 360 };
const inside = (r, m = 4) => r.x >= m && r.y >= m && r.x + r.w <= SCREEN.w - m && r.y + r.h <= SCREEN.h - m;
const BAR = [{ x: 372, y: 310, w: 66, h: 30 }, { x: 442, y: 310, w: 84, h: 30 }, { x: 532, y: 310, w: 84, h: 30 }]; // 주머니 pick 하단 버튼 줄

test('placePanel: 금지 영역이 없으면 예전과 같이 오른쪽', () => {
  const p = placePanel({ w: 150, h: 80 }, { x: 100, y: 100, w: 40, h: 40 }, { avoid: [] });
  assert.equal(p.side, 'right');
  assert.ok(p.clear);
});

test('placePanel: 오른쪽이 버튼을 덮으면 다른 쪽을 고른다', () => {
  const anchor = { x: 300, y: 250, w: 50, h: 50 }; // 아랫줄 코인
  const size = { w: 190, h: 90 };
  const plain = placePanel(size, anchor, { avoid: [] });
  const r0 = { x: plain.x, y: plain.y, w: size.w, h: size.h };
  assert.ok(BAR.some((b) => rectsOverlap(r0, b)), '전제: 회피 없이는 버튼을 덮는다');
  const p = placePanel(size, anchor, { avoid: BAR });
  const r = { x: p.x, y: p.y, w: size.w, h: size.h };
  assert.ok(p.clear && inside(r));
  for (const b of BAR) assert.ok(!rectsOverlap(r, b), `버튼 침범 ${JSON.stringify(b)}`);
  assert.ok(!rectsOverlap(r, anchor));
});

test('placePanel: 터치(above 선호)도 버튼 줄은 피한다', () => {
  const anchor = { x: 520, y: 330, w: 40, h: 20 };
  const size = { w: 180, h: 70 };
  const p = placePanel(size, anchor, { avoid: BAR, prefer: 'above' });
  const r = { x: p.x, y: p.y, w: size.w, h: size.h };
  for (const b of BAR) assert.ok(!rectsOverlap(r, b));
  assert.ok(inside(r));
});

test('placePanel: 격자 전수 — 버튼·앵커를 피하고 화면 안 (후보가 있을 때 clear)', () => {
  const size = { w: 170, h: 80 };
  let clear = 0;
  let n = 0;
  for (let ax = 8; ax < 600; ax += 40) for (let ay = 40; ay < 330; ay += 30) {
    const anchor = { x: ax, y: ay, w: 40, h: 40 };
    for (const prefer of ['right', 'above']) {
      const p = placePanel(size, anchor, { avoid: BAR, prefer });
      const r = { x: p.x, y: p.y, w: size.w, h: size.h };
      n++;
      assert.ok(inside(r), `화면 밖 ${JSON.stringify({ anchor, p })}`);
      if (p.clear) {
        clear++;
        for (const b of BAR) assert.ok(!rectsOverlap(r, b), `clear 인데 버튼 침범 ${JSON.stringify({ anchor, p })}`);
        assert.ok(!rectsOverlap(r, anchor), `clear 인데 앵커 침범 ${JSON.stringify({ anchor, p })}`);
      }
    }
  }
  assert.ok(clear / n > 0.95, `clear 비율 ${clear}/${n}`);
});

test('placePanel: 모두 겹치면 화면 모서리 고정 자리 → 그래도 안 되면 겹침이 가장 적은 자리(clear:false)', () => {
  const size = { w: 100, h: 60 };
  const anchor = { x: 270, y: 150, w: 100, h: 60 };
  // 사방(근처 후보)과 모서리·가장자리를 모두 막는 금지 영역
  const wall = [{ x: 0, y: 0, w: 640, h: 360 }];
  const p = placePanel(size, anchor, { avoid: wall });
  assert.equal(p.clear, false);
  assert.ok(inside({ x: p.x, y: p.y, w: size.w, h: size.h }));
  // 근처 후보는 전부 막히고 모서리 한 곳만 비면 거기로 간다
  const nearBlock = [{ x: 150, y: 80, w: 340, h: 200 }];
  const q = placePanel(size, anchor, { avoid: nearBlock });
  assert.equal(q.clear, true);
  assert.equal(q.side, 'fixed');
  assert.ok(!rectsOverlap({ x: q.x, y: q.y, w: size.w, h: size.h }, nearBlock[0]));
});

test('금지 영역 레지스트리: 소스별 등록·TTL 만료·기본값으로 placePanel 이 사용', () => {
  clearAvoid();
  avoid(BAR, 'a', 1000);
  avoid([{ x: 1, y: 1, w: 5, h: 5 }, { x: 0, y: 0, w: 0, h: 9 }], 'b', 1000);
  assert.equal(avoidRects(1100).length, 4); // 크기 0 사각형은 버린다
  assert.equal(avoidRects(1000 + AVOID_TTL + 1).length, 0); // 갱신이 끊기면 사라진다
  avoid(BAR, 'c');
  const anchor = { x: 300, y: 250, w: 50, h: 50 };
  const size = { w: 190, h: 90 };
  const p = placePanel(size, anchor); // 기본 = 등록분
  for (const b of BAR) assert.ok(!rectsOverlap({ x: p.x, y: p.y, w: size.w, h: size.h }, b));
  clearAvoid();
});

test('placeBeside: 키워드 패널도 버튼을 덮지 않는다 / 전부 막히면 blocked', () => {
  const size = { w: 190, h: 60 };
  const main = { x: 300, y: 240, w: 168, h: 70 };
  const anchor = { x: 262, y: 250, w: 32, h: 40 };
  const p = placeBeside(size, main, anchor, { buttons: BAR });
  const r = { x: p.x, y: p.y, w: size.w, h: size.h };
  assert.equal(p.blocked, false);
  for (const b of BAR) assert.ok(!rectsOverlap(r, b));
  assert.ok(!rectsOverlap(r, main));
  const all = placeBeside(size, main, anchor, { buttons: [{ x: 0, y: 0, w: 640, h: 360 }] });
  assert.equal(all.blocked, true);
});

test('placeBeside: 버튼이 없으면 예전 동작(오른쪽 우선)', () => {
  const p = placeBeside({ w: 190, h: 60 }, { x: 20, y: 20, w: 100, h: 60 }, { x: 4, y: 20, w: 12, h: 12 }, { buttons: [] });
  assert.equal(p.side, 'right');
  assert.equal(p.blocked, false);
});
