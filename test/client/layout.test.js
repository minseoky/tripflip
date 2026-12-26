// 계약 §18.2 layout.js(순수, 교체) — GDD §4.4, ART_BIBLE §5.4 의 전투 화면 배치(640×360 논리 좌표).
// 기대값은 계약 식을 손으로 풀어 적었다(주석). 구현 모듈: src/client/layout.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  handLayout, tableSlot, enemyLayout, PLAYER, tripGaugeCells, UI, nodeMapLayout, hitTest,
} from '../../src/client/layout.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

const isInt = (v) => Number.isInteger(v);
const card = (cx) => ({ cx, cy: 312, x: cx - 16, y: 296, w: 32, h: 32, hit: { x: cx - 20, y: 290, w: 40, h: 44 } });

describe('계약 §18.2 handLayout — 손패(하단 y=312, 간격 40/32)', () => {
  test('§18.2 n=5: spacing 40, cx = 320 + (i−2)×40 = [240,280,320,360,400], 전체 사각형·히트 40×44', () => {
    assert.deepStrictEqual(handLayout(5), [240, 280, 320, 360, 400].map(card));
  });

  test('§18.2 n=1 → 중앙 320 하나', () => {
    assert.deepStrictEqual(handLayout(1), [card(320)]);
  });

  test('§18.2 n=2 → (i−0.5)×40 → [300, 340]; n=4 → [260,300,340,380]', () => {
    assert.deepStrictEqual(handLayout(2).map((c) => c.cx), [300, 340]);
    assert.deepStrictEqual(handLayout(4).map((c) => c.cx), [260, 300, 340, 380]);
  });

  test('§18.2 / ART §5.4 n=8(최대 표시 8): spacing 40, x 중심 180~460', () => {
    // (n−1)/2 = 3.5 → 320 − 3.5×40 = 180, 320 + 3.5×40 = 460
    assert.deepStrictEqual(handLayout(8).map((c) => c.cx), [180, 220, 260, 300, 340, 380, 420, 460]);
  });

  test('§18.2 / §20#49 n=9: spacing 32 → 320 + (i−4)×32 = 192…448', () => {
    assert.deepStrictEqual(handLayout(9).map((c) => c.cx), [192, 224, 256, 288, 320, 352, 384, 416, 448]);
  });

  test('§18.2 / §20#49 n=10(HAND_MAX): spacing 32 → 320 + (i−4.5)×32 = 176…464', () => {
    assert.deepStrictEqual(handLayout(10).map((c) => c.cx), [176, 208, 240, 272, 304, 336, 368, 400, 432, 464]);
  });

  test('§18.2 n=0 → 빈 배열', () => {
    assert.deepStrictEqual(handLayout(0), []);
  });

  test('§18.2 성질(n=1..10): 모두 정수, 좌우 대칭(cx_i + cx_{n−1−i} = 640), 화면 안', () => {
    for (let n = 1; n <= 10; n++) {
      const h = handLayout(n);
      assert.equal(h.length, n);
      for (let i = 0; i < n; i++) {
        const c = h[i];
        for (const v of [c.cx, c.cy, c.x, c.y, c.w, c.h, c.hit.x, c.hit.y, c.hit.w, c.hit.h]) assert.ok(isInt(v), `n=${n} i=${i}`);
        assert.equal(c.cx + h[n - 1 - i].cx, 640, `n=${n} i=${i} 대칭`);
        assert.ok(c.hit.x >= 0 && c.hit.x + c.hit.w <= 640 && c.hit.y + c.hit.h <= 360, `n=${n} i=${i} 화면 밖`);
      }
    }
  });

  test('§18.2 성질: n ≤ 8 이면 히트 영역이 겹치지 않는다(간격 40 = 히트 폭 40)', () => {
    for (let n = 2; n <= 8; n++) {
      const h = handLayout(n);
      for (let i = 1; i < n; i++) assert.ok(h[i - 1].hit.x + h[i - 1].hit.w <= h[i].hit.x, `n=${n} i=${i}`);
    }
  });
});

describe('계약 §18.2 tableSlot — 테이블 2줄 × 5칸(ART §5.4)', () => {
  test('§18.2 i=0 → (184,168), 좌상단 (168,152), 32×32', () => {
    assert.deepStrictEqual(tableSlot(0), { cx: 184, cy: 168, x: 168, y: 152, w: 32, h: 32 });
  });

  test('§18.2 윗줄 i=0..4 → cx = 184 + 36k = [184,220,256,292,328], cy 168', () => {
    assert.deepStrictEqual([0, 1, 2, 3, 4].map((i) => [tableSlot(i).cx, tableSlot(i).cy]), [[184, 168], [220, 168], [256, 168], [292, 168], [328, 168]]);
  });

  test('§18.2 아랫줄 i=5..9 → 같은 열, cy 204; i=9 → (328,204), 좌상단 (312,188)', () => {
    assert.deepStrictEqual([5, 6, 7, 8, 9].map((i) => [tableSlot(i).cx, tableSlot(i).cy]), [[184, 204], [220, 204], [256, 204], [292, 204], [328, 204]]);
    assert.deepStrictEqual(tableSlot(9), { cx: 328, cy: 204, x: 312, y: 188, w: 32, h: 32 });
  });

  test('§18.2 / ART §5.4 테이블 마지막 칸 오른쪽 끝(344)은 x 160~352 구간 안', () => {
    for (let i = 0; i < 10; i++) {
      const s = tableSlot(i);
      assert.ok(s.x >= 160 && s.x + s.w <= 352, `i=${i}`);
    }
  });

  for (const i of [10, 11, 99]) {
    test(`§18.2 tableSlot(${i}) — TABLE_MAX 10 이상 → throw BAD_ARG`, () => {
      assert.throws(() => tableSlot(i), { code: 'BAD_ARG' });
    });
  }
});

describe('계약 §18.2 enemyLayout — 적 1~3 + 보스 위성', () => {
  const box = (cx) => ({ cx, cy: 172, x: cx - 64, y: 108, w: 128, h: 128, sats: [] });

  test('§18.2 적 1 → cx 500, x = 436, y = 236−128 = 108, cy = 108+64 = 172, sats []', () => {
    assert.deepStrictEqual(enemyLayout([{ slot: 0, size: 'medium' }]), [box(500)]);
  });

  test('§18.2 적 2 → cx [440, 560]', () => {
    assert.deepStrictEqual(enemyLayout([{ slot: 0, size: 'small' }, { slot: 1, size: 'small' }]), [box(440), box(560)]);
  });

  test('§18.2 적 3 → cx [392, 488, 584]', () => {
    assert.deepStrictEqual(enemyLayout([{ slot: 0, size: 'small' }, { slot: 1, size: 'medium' }, { slot: 2, size: 'small' }]), [box(392), box(488), box(584)]);
  });

  test('§18.2 보스 단독(size "boss", n=1) → cx 500 + 위성 2개 {cx:404,cy:120} {cx:596,cy:120} 64×64', () => {
    assert.deepStrictEqual(enemyLayout([{ slot: 0, size: 'boss' }]), [{
      ...box(500), sats: [{ cx: 404, cy: 120, w: 64, h: 64 }, { cx: 596, cy: 120, w: 64, h: 64 }],
    }]);
  });

  test('§18.2 보스 + 소환체(n=2) → 위성 없음, 일반 2개 배치', () => {
    assert.deepStrictEqual(enemyLayout([{ slot: 0, size: 'boss' }, { slot: 1, size: 'small' }]), [box(440), box(560)]);
  });

  test('§18.2 / ART §5.4 적 바닥선 236: 모든 적 y + h = 236, 첫 적 실루엣 x ≥ 328 (테이블은 y ≤ 220 으로 겹치지 않음)', () => {
    for (const n of [1, 2, 3]) {
      const l = enemyLayout(Array.from({ length: n }, (_, i) => ({ slot: i, size: 'medium' })));
      for (const e of l) assert.equal(e.y + e.h, 236);
      assert.ok(l[0].x >= 328, `n=${n} x=${l[0].x}`);
    }
  });

  test('§0.5 enemyLayout 은 입력을 변경하지 않고 결과는 JSON 직렬화 가능', () => {
    const r = assertNotMutated([{ slot: 0, size: 'boss' }], (a) => enemyLayout(a));
    assertJsonRoundTrip(r);
  });
});

describe('계약 §18.2 상수 PLAYER·UI', () => {
  test('§18.2 PLAYER = {cx:96, x:32, y:108, w:128, h:128} (적과 같은 바닥선 236)', () => {
    assert.deepStrictEqual({ ...PLAYER }, { cx: 96, x: 32, y: 108, w: 128, h: 128 });
    assert.equal(PLAYER.y + PLAYER.h, 236);
  });

  test('§18.2 UI 표 전체', () => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(UI)), {
      cashout: { x: 556, y: 298, w: 72, h: 28 },
      callH: { x: 48, y: 292, w: 32, h: 20 },
      callT: { x: 48, y: 316, w: 32, h: 20 },
      mojo: { x: 12, y: 300, r: 6, gap: 14 },
      drawPile: { x: 8, y: 340, w: 28, h: 16 },
      discardPile: { x: 604, y: 340, w: 28, h: 16 },
      items: { x: 552, y: 4, w: 16, h: 16, gap: 20 },
      settings: { x: 620, y: 4, w: 16, h: 16 },
      relics: { x: 200, y: 4, w: 16, h: 16, gap: 18 },
      hpBar: { x: 8, y: 6, w: 96, h: 8 },
      luck: { x: 4, y: 34 },
      enemyHp: { w: 56, h: 4, dy: -8 },
      intent: { w: 16, h: 16, dy: -28 },
    });
  });

  test('§18.2 UI: 정산 버튼·콜 버튼·더미는 화면 안이고 서로 겹치지 않는다', () => {
    const rects = ['cashout', 'callH', 'callT', 'drawPile', 'discardPile', 'settings'].map((k) => UI[k]);
    for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 360);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${i}·${j} 겹침`);
      }
    }
  });
});

describe('계약 §18.2 tripGaugeCells — 트립 게이지 칸(아래 → 위)', () => {
  test('§18.2 기본 12칸: i=0 y = 232−14+2 = 220, i=1 206, i=11 = 232−168+2 = 66, x 8, 16×12', () => {
    const c = tripGaugeCells();
    assert.equal(c.length, 12);
    assert.deepStrictEqual(c[0], { x: 8, y: 220, w: 16, h: 12 });
    assert.deepStrictEqual(c[1], { x: 8, y: 206, w: 16, h: 12 });
    assert.deepStrictEqual(c[11], { x: 8, y: 66, w: 16, h: 12 });
  });

  test('§18.2 칸 간격 14(칸 높이 12 + 틈 2), 위로 갈수록 y 감소', () => {
    const c = tripGaugeCells(12);
    for (let i = 1; i < 12; i++) assert.equal(c[i - 1].y - c[i].y, 14);
  });

  test('§18.2 cells 인자: 6 → 6칸, 마지막 y = 232 − 84 + 2 = 150', () => {
    const c = tripGaugeCells(6);
    assert.equal(c.length, 6);
    assert.deepStrictEqual(c[5], { x: 8, y: 150, w: 16, h: 12 });
  });
});

describe('계약 §18.2 nodeMapLayout — 맵 노드 좌표', () => {
  const MAP = {
    act: 1, rows: 10, start: ['r1c0', 'r1c1', 'r1c2'], bossId: 'BOSS_slime_croupier',
    nodes: [
      { id: 'r1c0', row: 1, col: 0, type: 'combat', next: ['r2c1'], encounter: ['EN_slime_slot'], event: null, visited: false },
      { id: 'r1c1', row: 1, col: 1, type: 'combat', next: ['r2c1'], encounter: ['EN_slime_slot'], event: null, visited: false },
      { id: 'r1c2', row: 1, col: 2, type: 'combat', next: ['r2c1'], encounter: ['EN_slime_slot'], event: null, visited: false },
      { id: 'r2c1', row: 2, col: 1, type: 'event', next: ['r9c2'], encounter: null, event: 'EV_street_flipper', visited: false },
      { id: 'r9c2', row: 9, col: 2, type: 'rest', next: ['boss'], encounter: null, event: null, visited: false },
      { id: 'boss', row: 10, col: 1, type: 'boss', next: [], encounter: ['BOSS_slime_croupier'], event: null, visited: false },
    ],
  };

  test('§18.2 y = 336 − (row−1)×28, x = 240 + col×80, 보스 x = 320', () => {
    assert.deepStrictEqual(nodeMapLayout(MAP), {
      r1c0: { x: 240, y: 336 },
      r1c1: { x: 320, y: 336 },
      r1c2: { x: 400, y: 336 },
      r2c1: { x: 320, y: 308 },
      r9c2: { x: 400, y: 112 },
      boss: { x: 320, y: 84 },
    });
  });

  test('§18.2 보스는 col 이 달라도 x 320 (최종막 단일 열 맵)', () => {
    const fin = {
      act: 4, rows: 3, start: ['r1c1'], bossId: 'BOSS_the_house',
      nodes: [
        { id: 'r1c1', row: 1, col: 1, type: 'elite', next: ['boss'], encounter: ['EL_moon_rabbit'], event: null, visited: false },
        { id: 'boss', row: 3, col: 0, type: 'boss', next: [], encounter: ['BOSS_the_house'], event: null, visited: false },
      ],
    };
    assert.deepStrictEqual(nodeMapLayout(fin), { r1c1: { x: 320, y: 336 }, boss: { x: 320, y: 280 } });
  });

  test('§0.5 nodeMapLayout: 입력 불변, 정수 좌표, 결정론', () => {
    const r = assertNotMutated(MAP, (m) => assertDeterministic(() => nodeMapLayout(m)));
    for (const p of Object.values(r)) assert.ok(isInt(p.x) && isInt(p.y));
  });
});

describe('계약 §18.2 hitTest — 반열린 사각형, 뒤에서부터', () => {
  const RECTS = [{ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }];

  test('§18.2 겹친 곳은 뒤(나중) 사각형: (7,7) → 1', () => {
    assert.equal(hitTest(RECTS, 7, 7), 1);
  });

  test('§18.2 한쪽만: (2,2) → 0, (12,12) → 1', () => {
    assert.equal(hitTest(RECTS, 2, 2), 0);
    assert.equal(hitTest(RECTS, 12, 12), 1);
  });

  test('§18.2 반열린 경계: 왼쪽·위 포함((0,0) → 0), 오른쪽·아래 제외((10,2) → -1, (15,15) → -1)', () => {
    assert.equal(hitTest(RECTS, 0, 0), 0);
    assert.equal(hitTest(RECTS, 10, 2), -1);
    assert.equal(hitTest(RECTS, 15, 15), -1);
    assert.equal(hitTest(RECTS, 14, 14), 1);
  });

  test('§18.2 빈 배열 → -1', () => {
    assert.equal(hitTest([], 1, 1), -1);
  });

  test('§18.2 손패 히트: n=5 에서 (240,312) → 0, (419,333) → 4, (420,312) → -1', () => {
    const hits = handLayout(5).map((c) => c.hit);
    assert.equal(hitTest(hits, 240, 312), 0);
    assert.equal(hitTest(hits, 419, 333), 4); // hit 4 = x 380..419, y 290..333
    assert.equal(hitTest(hits, 420, 312), -1);
    assert.equal(hitTest(hits, 300, 289), -1);
  });

  test('§18.2 / §20#49 손패 9장(간격 32 < 히트 40) 겹친 곳은 오른쪽(뒤) 코인 — (206,312) → 1', () => {
    // hit0 = 172..211, hit1 = 204..243 → 206 은 둘 다 → 뒤에서부터 → 1
    assert.equal(hitTest(handLayout(9).map((c) => c.hit), 206, 312), 1);
  });
});
