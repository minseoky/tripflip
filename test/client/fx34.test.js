// FX34: 코인 상세 툴팁 "한 덩어리" 배치 — 조각끼리 닿되 겹치지 않고, hard 영역(핵심 정보)을 덮지 않으며, 대상이 같으면 자리가 안 바뀐다.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { planLump, planCached, resetPlanCache } from '../../src/client/battle/v2/tipplan.js';
import { lumpAvoidSets } from '../../src/client/battle/v2/tipmode.js';

const hit = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const anchor = { x: 240, y: 152, w: 32, h: 32 };
// 전투 v2 의 실제 핵심 영역(1280×720 캡처 기준 논리 좌표): 체력·적 이름/예고·정산 줄·열기 게이지·상태·다른 판 위 코인
const HARD = [
  { x: 52, y: 101, w: 96, h: 15 }, { x: 0, y: 32, w: 64, h: 185 }, { x: 146, y: 233, w: 210, h: 17 },
  { x: 405, y: 84, w: 71, h: 24 }, { x: 408, y: 104, w: 64, h: 20 }, { x: 529, y: 77, w: 62, h: 24 }, { x: 528, y: 98, w: 64, h: 20 },
  { x: 548, y: 262, w: 88, h: 40 }, { x: 548, y: 302, w: 88, h: 40 }, { x: 600, y: -6, w: 40, h: 40 }, { x: 8, y: 330, w: 38, h: 36 },
  { x: 168, y: 152, w: 32, h: 32 }, { x: 204, y: 152, w: 32, h: 32 }, { x: 276, y: 152, w: 32, h: 32 }, { x: 312, y: 152, w: 32, h: 32 },
  anchor,
];
const SOFT = [{ x: 396, y: 90, w: 88, h: 150 }, { x: 56, y: 120, w: 80, h: 116 }, { x: 156, y: 146, w: 196, h: 86 }];
const pieces = (kwOpts) => ({ coin: { w: 168, h: 132 }, extra: { w: 168, h: 28 }, kw: kwOpts });
const ladder = [{ w: 190, h: 70, n: 2, detail: true }, { w: 190, h: 40, n: 2, detail: false }, { w: 190, h: 20, n: 1, detail: false }];

describe('planLump (FX34)', () => {
  test('조각은 서로 겹치지 않고 화면 안에 들어온다', () => {
    const p = planLump(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    const parts = [p.coin, p.extra, p.kw].filter(Boolean);
    assert.equal(parts.length, 3);
    for (let i = 0; i < parts.length; i++) {
      assert.ok(parts[i].x >= 1 && parts[i].y >= 1 && parts[i].x + parts[i].w <= 639 && parts[i].y + parts[i].h <= 359, JSON.stringify(parts[i]));
      for (let j = i + 1; j < parts.length; j++) assert.ok(!hit(parts[i], parts[j]), `${i}↔${j}`);
    }
  });

  test('hard 영역을 덮지 않는 자리가 있으면 항상 그 자리를 쓴다(앵커 위치 전수)', () => {
    for (const ax of [60, 168, 204, 240, 276, 312, 380]) for (const ay of [152, 190, 300]) {
      const a = { x: ax, y: ay, w: 32, h: 32 };
      const hard = HARD.filter((r) => r !== anchor).concat([a]);
      const p = planLump(pieces(ladder), { hard, soft: SOFT, anchor: a });
      const parts = [p.coin, p.extra, p.kw].filter(Boolean);
      assert.equal(p.hard, 0, `anchor ${ax},${ay}`);
      for (const r of parts) for (const h of hard) assert.ok(!hit(r, h), `anchor ${ax},${ay} ${JSON.stringify(r)} ↔ ${JSON.stringify(h)}`);
    }
  });

  test('키워드 패널은 부모(코인 툴팁 또는 공식 상자)에 맞닿는다', () => {
    const p = planLump(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    const touch = (a, b) => {
      const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
      const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      return Math.max(dx, dy) <= 2 && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) >= -2;
    };
    assert.ok(touch(p.kw, p.coin) || touch(p.kw, p.extra), '키워드 패널이 부모에서 떨어져 있다');
    assert.ok(touch(p.extra, p.coin) || touch(p.extra, p.kw), '공식 상자가 떨어져 있다');
  });

  test('들어갈 자리가 모자라면 옵션 사다리를 내려간다(상세 → 압축 → 항목 줄이기)', () => {
    // 키워드 패널을 상세 크기(190×70)로 두면 못 들어가는 좁은 화면
    const screen = { w: 400, h: 200 };
    const hard = [{ x: 0, y: 0, w: 400, h: 120 }];
    const p = planLump({ coin: { w: 168, h: 60 }, extra: null, kw: [{ w: 190, h: 90, n: 2, detail: true }, { w: 190, h: 30, n: 2, detail: false }] }, { hard, soft: [], anchor: { x: 20, y: 130, w: 32, h: 32 }, screen });
    assert.equal(p.hard, 0);
    assert.equal(p.kwOpt, 1);
  });

  test('같은 입력은 같은 결과', () => {
    const a = planLump(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    const b = planLump(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    assert.deepEqual(a, b);
  });
});

describe('planCached — 이미 보이는 패널은 고정 (FX34 ③)', () => {
  beforeEach(() => resetPlanCache());
  test('핵심 영역이 조금 움직여도 지금 자리가 안 가려지면 그대로', () => {
    const p1 = planCached(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    const moved = HARD.map((r) => (r.x > 400 ? { ...r, y: r.y + 1 } : r));
    const p2 = planCached(pieces(ladder), { hard: moved, soft: SOFT, anchor });
    assert.equal(p2, p1);
  });
  test('새 hard 영역이 지금 자리를 덮으면 그때만 다시 배치', () => {
    const p1 = planCached(pieces(ladder), { hard: HARD, soft: SOFT, anchor });
    const blocker = { ...p1.coin };
    const p2 = planCached(pieces(ladder), { hard: [...HARD, blocker], soft: SOFT, anchor });
    assert.notEqual(p2, p1);
    assert.ok(!hit(p2.coin, blocker));
  });
});

describe('lumpAvoidSets (UIQ7)', () => {
  test('열기 띠(gauge)는 상세 덩어리에서 soft — 하늘 한가운데라 hard 면 상세가 면 설명만으로 깎인다', () => {
    const { hard, soft } = lumpAvoidSets({ hot: [{ kind: 'gauge', x: 156, y: 94, w: 196, h: 51 }, { kind: 'hp', x: 52, y: 101, w: 96, h: 15 }] });
    assert.equal(hard.length, 1);
    assert.deepEqual(soft.map((r) => r.h), [51]);
  });
});

describe('lumpAvoidSets (FX34)', () => {
  test('큰 핫 영역(적·플레이어 그림)은 soft, 체력·예고·버튼·다른 코인은 hard', () => {
    const { hard, soft } = lumpAvoidSets({
      hot: [{ kind: 'enemy', x: 396, y: 90, w: 88, h: 150 }, { kind: 'enemy', x: 408, y: 104, w: 64, h: 20 }, { kind: 'intent', x: 405, y: 84, w: 71, h: 24 }, { kind: 'hp', x: 52, y: 101, w: 96, h: 15 }, { kind: 'pile', x: 8, y: 330, w: 38, h: 36 }, { kind: 'gold', x: 4, y: 2, w: 76, h: 14 }],
      handRects: [{ x: 1, y: 2, w: 3, h: 4 }], tableRects: [{ x: 5, y: 6, w: 7, h: 8 }], table: { x: 156, y: 146, w: 196, h: 86 }, anchor: { x: 9, y: 9, w: 9, h: 9 },
    });
    assert.equal(hard.length, 7); // 이름줄·예고·체력·주머니 + 손패 + 판 위 코인 + 호버한 코인
    assert.deepEqual(soft.map((r) => r.h).sort((a, b) => a - b), [14, 86, 150]); // 적 그림·금화·판 틀
  });
});
