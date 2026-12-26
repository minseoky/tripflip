// 전투 튜토리얼 순수 로직: 단계 전환·시작 조건·말풍선 배치·화살표.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, advanceStep, shouldStart, firstStep, bubbleLayout, arrowPoints } from '../../src/client/battle/tutorial.js';
import { createSave, validateSave, setSettings } from '../../src/shared/save.js';

const snap = (o = {}) => ({ tableCount: 0, canAct: true, resolving: false, turn: 1, startTurn: 1, ...o });

test('STEPS: 6단계, 요구한 순서(던지기→앞뒤→정산→트립→콜→턴 종료)', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['toss', 'faces', 'settle', 'trip', 'call', 'end']);
  for (const s of STEPS) {
    assert.ok(s.title && s.text, s.id);
    assert.ok(s.text.length <= 80, `${s.id} 본문이 길다`);
    assert.ok(s.target.w > 0 && s.target.h > 0);
  }
});

test('advanceStep: 던지기는 코인이 테이블에 놓이고 연출이 끝나야 넘어간다', () => {
  assert.equal(advanceStep(0, snap()), 0);
  assert.equal(advanceStep(0, snap({ tableCount: 1, canAct: false })), 0);
  assert.equal(advanceStep(0, snap({ tableCount: 1 })), 1);
});

test('advanceStep: 설명 단계는 "다음" 을 눌러야만 넘어간다', () => {
  for (const i of [1, 2, 3, 4]) {
    assert.equal(advanceStep(i, snap({ tableCount: 3 })), i);
    assert.equal(advanceStep(i, snap({ tableCount: 3 }), true), i + 1);
  }
});

test('advanceStep: 마지막 단계는 정산(연출 시작·턴 경과)이나 다음으로 끝난다', () => {
  assert.equal(advanceStep(5, snap()), 5);
  assert.equal(advanceStep(5, snap({ resolving: true })), STEPS.length);
  assert.equal(advanceStep(5, snap({ turn: 2 })), STEPS.length);
  assert.equal(advanceStep(99, snap()), STEPS.length);
});

test('shouldStart / firstStep', () => {
  assert.equal(shouldStart({}), true);
  assert.equal(shouldStart(null), true);
  assert.equal(shouldStart({ tutorialDone: false }), true);
  assert.equal(shouldStart({ tutorialDone: true }), false);
  assert.equal(firstStep({ tableCount: 0 }), 0);
  assert.equal(firstStep({ tableCount: 2 }), 1);
});

test('bubbleLayout: 화면 안, 단추는 말풍선 안에 있다', () => {
  for (const n of [1, 2, 3, 4]) {
    const l = bubbleLayout(n);
    assert.ok(l.box.x >= 0 && l.box.x + l.box.w <= 640 && l.box.y + l.box.h <= 240);
    for (const b of [l.next, l.skip]) {
      assert.ok(b.x >= l.box.x && b.x + b.w <= l.box.x + l.box.w && b.y + b.h <= l.box.y + l.box.h);
    }
    assert.ok(l.skip.x + l.skip.w < l.next.x, '단추가 겹치지 않는다');
  }
});

test('arrowPoints: 목표가 아래·왼쪽·오른쪽일 때 목표 가장자리를 가리킨다', () => {
  const box = { x: 162, y: 40, w: 316, h: 108 };
  const below = arrowPoints(box, { x: 140, y: 288, w: 360, h: 48 });
  assert.equal(below.from.y, 148);
  assert.equal(below.to.y, 283);
  const left = arrowPoints(box, { x: 2, y: 52, w: 24, h: 116 });
  assert.equal(left.from.x, 162);
  assert.equal(left.to.x, 31);
  const right = arrowPoints(box, { x: 556, y: 90, w: 72, h: 28 });
  assert.equal(right.from.x, 478);
  assert.equal(right.to.x, 551);
});

test('세이브: tutorialDone 은 선택 키(없어도 유효, 불리언만 허용, setSettings 로 설정)', () => {
  const save = createSave({ nick: 'a', now: 1 });
  assert.equal(validateSave(save).ok, true);
  const next = setSettings(save, { tutorialDone: true }, 2);
  assert.equal(next.settings.tutorialDone, true);
  assert.equal(validateSave(next).ok, true);
  const bad = { ...next, settings: { ...next.settings, tutorialDone: 'yes' } };
  assert.equal(validateSave(bad).ok, false);
  assert.throws(() => setSettings(save, { notAKey: 1 }, 2));
});
