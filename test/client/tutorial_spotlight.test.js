// K6 스포트라이트 엔진 순수 로직: 구멍 병합·클립, 패널 자동 배치(대상과 겹치지 않음), 화살표, 이전 가능 규칙, 진행 점, 손가락 경로.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCREEN, mergeRects, clipRect, unionRect, overlapArea, placePanel, panelCovers, arrowFor, panelSize, canGoBack, chapterDots, fingerAt, PANEL_W,
} from '../../src/client/tutorial/spotlight.js';
import * as R from '../../src/client/tutorial/battle_rects.js';
import { RUN_COACH, buildCoachSteps } from '../../src/client/tutorial/run_coach.js';
import { COACH_KEYS, needsTutorial, hintsOn, coachSeen, shouldCoach, seenPatch, resetCoachPatch } from '../../src/client/tutorial/progress.js';

test('mergeRects: 겹치거나 맞닿은 구멍은 하나로, 떨어진 구멍은 그대로', () => {
  const m = mergeRects([{ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }, { x: 100, y: 100, w: 5, h: 5 }]);
  assert.equal(m.length, 2);
  assert.deepEqual(m[0], { x: 0, y: 0, w: 15, h: 15 });
  assert.equal(mergeRects([{ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }]).length, 1, '맞닿음');
  assert.equal(mergeRects([]).length, 0);
});

test('clipRect: 화면 밖은 잘라내고 완전히 밖이면 null', () => {
  assert.deepEqual(clipRect({ x: -4, y: -2, w: 20, h: 10 }), { x: 0, y: 0, w: 16, h: 8 });
  assert.deepEqual(clipRect({ x: 630, y: 350, w: 30, h: 30 }), { x: 630, y: 350, w: 10, h: 10 });
  assert.equal(clipRect({ x: 700, y: 0, w: 10, h: 10 }), null);
});

// 전투 튜토리얼이 실제로 쓰는 구멍 묶음(핸드 5장·테이블·HUD…)
const ENEMY_CX = 500;
const HOLE_SETS = {
  hp: [R.hpRect(), R.playerBodyRect()],
  intent: [R.enemyHpRect(ENEMY_CX, 100), R.enemyIntentRect(ENEMY_CX, 100)],
  name: [R.enemyNameRect(ENEMY_CX)],
  hand: [R.handRect(5)],
  table: [R.tableRect()],
  mojo: [R.mojoRect()],
  luck: [R.luckRect()],
  gauge: [R.gaugeRect()],
  call: [R.callRect()],
  cashout: [R.cashoutRect(true)],
  piles: [R.drawPileRect(), R.discardPileRect()],
  top: [R.relicsRect(), R.itemsRect(), R.menuRect()],
  tableCoin: [R.tableCoinRect(0)],
  throwCoin: [R.handCoinRect(0, 5), R.tableRect()],
  callBtn: [R.callButtonRect('H')],
  edgeField: [R.fieldRect()],
};

test('placePanel: 대상(+여백)과 겹치지 않는 자리를 고르고 화면 안에 둔다(큰 필드 제외)', () => {
  const size = panelSize(4, 0);
  for (const [name, holes] of Object.entries(HOLE_SETS)) {
    if (name === 'edgeField') continue;
    const merged = mergeRects(holes.map((h) => clipRect(h)).filter(Boolean));
    const p = placePanel(merged, size);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + size.w <= SCREEN.w && p.y + size.h <= SCREEN.h, `${name} 화면 안`);
    assert.equal(panelCovers(p, size, merged), false, `${name}: 패널이 구멍을 가린다 ${JSON.stringify(p)}`);
  }
});

test('placePanel: 그림이 붙은 실제 단계들(공명·행운 막대·트립 표·판돈)도 대상과 겹치지 않는다', () => {
  const cases = [
    ['stake', panelSize(3, 18), HOLE_SETS.tableCoin],
    ['streak', panelSize(4, 18), [R.tableCoinRect(0), R.tableCoinRect(1), R.tableCoinRect(2)]],
    ['luckfx', panelSize(4, 32), [R.luckRect(), R.handRect(4)]],
    ['trip', panelSize(5, 30), HOLE_SETS.gauge],
  ];
  for (const [name, size, holes] of cases) {
    const merged = mergeRects(holes.map((h) => clipRect(h)).filter(Boolean));
    const p = placePanel(merged, size);
    assert.equal(panelCovers(p, size, merged), false, name);
    assert.ok(p.x + size.w <= SCREEN.w && p.y + size.h <= SCREEN.h, name);
  }
});

test('placePanel: 구멍이 없으면 가운데, prefer 는 가능한 한 따른다, avoid 영역은 되도록 피한다', () => {
  const size = panelSize(3, 0);
  const c = placePanel([], size);
  assert.ok(Math.abs(c.x + size.w / 2 - 320) <= 1);
  const hole = [{ x: 280, y: 160, w: 80, h: 40 }];
  assert.ok(placePanel(hole, size, { prefer: 'top' }).y + size.h / 2 < 180);
  assert.ok(placePanel(hole, size, { prefer: 'bottom' }).y + size.h / 2 > 180);
  const avoid = [{ x: 0, y: 0, w: 640, h: 120 }];
  const p = placePanel(hole, size, { avoid });
  assert.equal(overlapArea({ x: p.x, y: p.y, w: size.w, h: size.h }, avoid[0]), 0);
});

test('arrowFor: 패널이 구멍 아래/위/옆일 때 구멍 바깥에서 구멍을 가리킨다, 겹치면 null', () => {
  const hole = [{ x: 300, y: 150, w: 60, h: 40 }];
  const below = arrowFor({ x: 250, y: 220, w: 160, h: 80 }, hole);
  assert.equal(below.dir, 'up');
  assert.ok(below.y >= 190 && below.x >= 306 && below.x <= 354);
  const above = arrowFor({ x: 250, y: 30, w: 160, h: 80 }, hole);
  assert.equal(above.dir, 'down');
  assert.ok(above.y <= 150);
  const right = arrowFor({ x: 400, y: 120, w: 160, h: 100 }, hole);
  assert.equal(right.dir, 'left');
  assert.ok(right.x >= 360);
  const left = arrowFor({ x: 60, y: 120, w: 160, h: 100 }, hole);
  assert.equal(left.dir, 'right');
  assert.equal(arrowFor({ x: 280, y: 140, w: 100, h: 80 }, hole), null);
  assert.equal(arrowFor({ x: 0, y: 0, w: 10, h: 10 }, []), null);
});

test('panelSize: 줄 수·그림 높이에 따라 커지고 폭은 고정', () => {
  const a = panelSize(2, 0); const b = panelSize(4, 0); const c = panelSize(4, 30);
  assert.equal(a.w, PANEL_W);
  assert.ok(b.h - a.h === 30 && c.h > b.h);
  assert.ok(panelSize(5, 32).h <= 200, '패널이 화면 절반을 넘지 않는다');
});

test('canGoBack: 같은 장의 설명 단계끼리만', () => {
  const steps = [
    { ch: 'a', kind: 'info' }, { ch: 'a', kind: 'info' }, { ch: 'b', kind: 'info' }, { ch: 'b', kind: 'action' }, { ch: 'b', kind: 'info' }, { ch: 'b', kind: 'info', noBack: true },
  ];
  assert.deepEqual(steps.map((_, i) => canGoBack(steps, i)), [false, true, false, false, false, false]);
});

test('chapterDots: 장 단위 점과 n/N 표기', () => {
  const steps = [{ ch: 'a' }, { ch: 'a' }, { ch: 'b' }, { ch: 'c' }];
  assert.deepEqual(chapterDots(steps, 0), { dots: ['cur', 'todo', 'todo'], label: '1/4' });
  assert.deepEqual(chapterDots(steps, 2), { dots: ['done', 'cur', 'todo'], label: '3/4' });
  assert.deepEqual(chapterDots(steps, 3).dots, ['done', 'done', 'cur']);
});

test('fingerAt: 시작→끝으로 움직이다 멈추고 반복', () => {
  const from = { x: 0, y: 100 }; const to = { x: 100, y: 0 };
  assert.deepEqual(fingerAt(from, to, 0), { x: 0, y: 100, press: true });
  const mid = fingerAt(from, to, 30);
  assert.ok(mid.x > 0 && mid.x < 100 && mid.press);
  const end = fingerAt(from, to, 50);
  assert.deepEqual({ x: end.x, y: end.y, press: end.press }, { x: 100, y: 0, press: false });
  assert.deepEqual(fingerAt(from, to, 64), fingerAt(from, to, 0));
});

test('battle_rects: 모든 사각형이 640×360 안(상단 줄·화면 가장자리 제외)·양의 크기', () => {
  for (const [name, hs] of Object.entries(HOLE_SETS)) {
    for (const h of hs) {
      assert.ok(h.w > 0 && h.h > 0, name);
      const u = unionRect([h]);
      assert.ok(u.x >= -4 && u.y >= -4 && u.x + u.w <= SCREEN.w + 4 && u.y + u.h <= SCREEN.h + 4, `${name} ${JSON.stringify(h)}`);
    }
  }
  // 손패 구멍은 실제 손패 배치(layout.handLayout)의 코인을 모두 포함
  const hr = R.handRect(5);
  for (let i = 0; i < 5; i++) { const c = R.handCoinRect(i, 5); assert.ok(c.x >= hr.x && c.x + c.w <= hr.x + hr.w && c.y >= hr.y && c.y + c.h <= hr.y + hr.h); }
});

test('진행 기록(progress.js): 첫 접속·안내 켬/끔·화면별 본 기록', () => {
  assert.equal(needsTutorial({}), true);
  assert.equal(needsTutorial({ tutorialDone: false }), true);
  assert.equal(needsTutorial({ tutorialDone: true }), false);
  assert.equal(hintsOn({}), true);
  assert.equal(hintsOn({ tutorialHints: false }), false);
  assert.equal(shouldCoach({}, 'map'), true);
  assert.equal(shouldCoach({ tutorialSeen: { map: true } }, 'map'), false);
  assert.equal(shouldCoach({ tutorialSeen: { map: true } }, 'shop'), true);
  assert.equal(shouldCoach({ tutorialHints: false }, 'shop'), false, '모든 안내 끄기');
  assert.equal(shouldCoach({}, 'nope'), false, '알 수 없는 키');
  assert.deepEqual(seenPatch({ tutorialSeen: { map: true } }, 'shop'), { tutorialSeen: { map: true, shop: true } });
  assert.equal(coachSeen({ tutorialSeen: { rest: true } }, 'rest'), true);
  assert.deepEqual(resetCoachPatch(), { tutorialSeen: {}, tutorialHints: true });
});

test('RUN_COACH: 8개 화면 모두 2~4단계, 키가 COACH_KEYS 와 같다', () => {
  assert.deepEqual(Object.keys(RUN_COACH).sort(), [...COACH_KEYS].sort());
  for (const [k, steps] of Object.entries(RUN_COACH)) {
    assert.ok(steps.length >= 2 && steps.length <= 4, `${k} ${steps.length}단계`);
    const ids = new Set();
    for (const s of steps) { assert.ok(s.title && s.body && s.rects.length, `${k}.${s.id}`); assert.ok(!ids.has(s.id)); ids.add(s.id); assert.ok(s.body.length <= 120, `${k}.${s.id} 본문 길이`); }
  }
});

test('buildCoachSteps: 대상이 없는 단계는 빠지고, 있는 단계만 남는다(예: 휴식 카드만)', () => {
  const steps = buildCoachSteps('shop', { coins: { x: 1, y: 1, w: 5, h: 5 }, leave: () => ({ x: 9, y: 9, w: 5, h: 5 }) });
  assert.deepEqual(steps.map((s) => s.id), ['shop_shelf', 'shop_leave']);
  assert.deepEqual(steps[0].targets(), [{ x: 1, y: 1, w: 5, h: 5 }]);
  assert.equal(buildCoachSteps('map', {}).length, 0);
  assert.equal(steps.every((s) => s.kind === 'info' && s.ch === 'shop'), true);
});
