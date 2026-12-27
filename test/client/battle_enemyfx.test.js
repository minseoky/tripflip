// FX7: 적 행동 연출 순수 계산(분류·단계 길이·자세 곡선) + 하단 문구 체류 시간 + 문구 쌓기.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMove, motionPlan, poseAt, reachFor, isVibeMove } from '../../src/client/battle/enemyfx.js';
import { ENEMY, NOTICE, scaleTicks, actTotalTicks, noticeTicks } from '../../src/client/battle/timing.js';
import { createResState, pushNote, tickResState, pushBubble, noticeAlpha } from '../../src/client/battle/resource_log.js';

const mv = (name, ...effects) => ({ name, effects });

describe('classifyMove', () => {
  test('피해 → 공격(원거리 이름이면 ranged), 소환, 디버프, 버프, 방어', () => {
    assert.equal(classifyMove(mv('찰싹', { op: 'damage', n: 4, target: 'player' })), 'attack');
    assert.equal(classifyMove(mv('포자 뿜기', { op: 'damage', n: 4, target: 'player' }, { op: 'luck', n: -1 })), 'ranged');
    assert.equal(classifyMove(mv('방패 들기', { op: 'block', n: 4, target: 'self' }, { op: 'damage', n: 3, target: 'player' })), 'attack');
    assert.equal(classifyMove(mv('분열 복구', { op: 'summon', id: 'x' })), 'summon');
    assert.equal(classifyMove(mv('현란한 스텝', { op: 'apply', status: 'jinx', n: 1, target: 'player' })), 'debuff');
    assert.equal(classifyMove(mv('운 훔치기', { op: 'luck', n: -1 })), 'debuff');
    assert.equal(classifyMove(mv('성장', { op: 'apply', status: 'strength', n: 1, target: 'self' })), 'buff');
    assert.equal(classifyMove(mv('껍질 속으로', { op: 'block', n: 5, target: 'self' })), 'defend');
    assert.equal(classifyMove(mv('오아시스 한 모금', { op: 'heal', n: 5, target: 'self' })), 'defend');
    assert.equal(classifyMove(undefined), 'defend');
    assert.equal(isVibeMove(mv('x', { op: 'apply', status: 'jinx', target: 'player' })), true);
    assert.equal(isVibeMove(mv('x', { op: 'apply', status: 'strength', target: 'self' })), false);
  });
});

describe('motionPlan·timing', () => {
  test('배율은 틱을 줄이되 0 이 되지 않는다', () => {
    assert.equal(scaleTicks(21, 1), 21);
    assert.equal(scaleTicks(21, 2), 11);
    assert.equal(scaleTicks(1, 2), 1);
    assert.equal(scaleTicks(0, 2), 0);
    const p1 = motionPlan('attack', { speed: 1 });
    const p2 = motionPlan('attack', { speed: 2 });
    assert.equal(p1.lead, ENEMY.telegraph + ENEMY.windup + ENEMY.dash);
    assert.ok(p2.lead < p1.lead && p2.lead >= 3);
    assert.ok(motionPlan('attack', { boss: true }).lead > p1.lead, '보스는 윈드업이 더 길다');
    assert.equal(motionPlan('defend').wind, 0);
  });

  test('행동 1건 ≈ 1.2~1.5s (공격), 적 3마리 ≤ 4.5s, 2× 에서는 더 짧다', () => {
    const one = actTotalTicks('attack', { hits: 1 });
    assert.ok(one >= 72 && one <= 90, `공격 1건 ${one}틱`);
    assert.ok(one * 3 <= 270, '3마리');
    const sup = actTotalTicks('defend', { hits: 0 });
    assert.ok(sup >= 54 && sup <= 90, `지원 ${sup}틱`);
    assert.ok(actTotalTicks('attack', { hits: 1, speed: 2 }) < one);
  });

  test('돌진 거리: 테이블(x<330)로 들어가지 않고 보스는 더 짧다', () => {
    assert.equal(reachFor(500, false), 84);
    assert.equal(reachFor(500, true), 56);
    assert.equal(reachFor(340, false), 10);
    assert.equal(reachFor(300, false), 0);
  });
});

describe('poseAt — 시작 → 돌진 → 명중 → 복귀', () => {
  const o = { boss: false, reach: 84 };
  test('윈드업은 뒤로(+), 돌진 끝은 −reach, 명중 중 유지, 복귀 끝은 0', () => {
    assert.ok(poseAt('attack', 'wind', 1, o).dx > 0);
    assert.equal(poseAt('attack', 'dash', 1, o).dx, -84);
    assert.equal(poseAt('attack', 'hold', 0.5, o).dx, -84);
    assert.equal(poseAt('attack', 'ret', 1, o).dx, 0);
    assert.equal(poseAt('attack', 'tele', 0.5, o).dx, 0);
    assert.equal(poseAt('attack', 'dash', 0.5, o).ghost, true);
  });
  test('돌진 구간은 단조롭게 앞으로 나아간다', () => {
    let prev = Infinity;
    for (let i = 0; i <= 10; i++) { const dx = poseAt('attack', 'dash', i / 10, o).dx; assert.ok(dx <= prev); prev = dx; }
  });
  test('원거리는 제자리에서 살짝만 나가고 잔상이 없다', () => {
    assert.equal(poseAt('ranged', 'dash', 1, o).dx, -6);
    assert.equal(poseAt('ranged', 'dash', 0.5, o).ghost, false);
  });
  test('지원 모션: 방어는 아래로 웅크림(dy>0), 버프는 점프(dy<0), 끝은 원위치', () => {
    assert.ok(poseAt('defend', 'dash', 0.4, o).dy > 0);
    assert.ok(poseAt('buff', 'dash', 0.5, o).dy < 0);
    assert.equal(poseAt('buff', 'ret', 1, o).dy, 0);
    for (const ph of ['tele', 'wind', 'dash', 'hold', 'ret']) for (const k of [0, 0.5, 1]) { const p = poseAt('summon', ph, k, o); assert.ok(Number.isInteger(p.dx) && Number.isInteger(p.dy)); }
  });
});

describe('하단 문구 체류', () => {
  test('기본 ≥ 2.2s(기존 1.2s 의 ×1.8 이상), 긴 문장은 글자 수에 비례', () => {
    assert.ok(noticeTicks('모조 +1') >= 132);
    assert.ok(noticeTicks('이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1') > noticeTicks('모조 +1'));
    assert.ok(NOTICE.fadeTicks >= 30);
  });
  test('2× 속도에서도 최소 1.6s', () => {
    assert.ok(noticeTicks('모조 +1', 2) >= 96);
    assert.ok(noticeTicks('모조 +1', 1.5) >= 96);
    assert.ok(noticeTicks('모조 +1', 2) <= noticeTicks('모조 +1', 1));
  });
  test('문구가 겹치면 쌓이고(최대 3줄 유지), 덮어쓰지 않으며, 오래된 것부터 사라진다', () => {
    const R = createResState();
    for (let i = 2; i <= 5; i++) pushNote(R, { n: i, text: `모조 +${i}`, parts: [{ kind: 'mojo', text: `모조 +${i}` }] });
    const live = R.notes.filter((n) => n.life - n.t > NOTICE.fadeTicks);
    assert.equal(live.length, NOTICE.maxLines);
    assert.deepEqual(live.map((n) => n.n), [3, 4, 5]);
    assert.equal(R.note.n, 5);
    for (let i = 0; i < NOTICE.fadeTicks + 1; i++) tickResState(R);
    assert.ok(R.notes.every((n) => n.n !== 2), '가장 오래된 줄은 먼저 사라짐');
    assert.deepEqual(R.notes.map((n) => n.n), [3, 4, 5]);
  });
  test('같은 문구는 시간만 갱신, 마우스를 올리면(hold) 시간이 흐르지 않는다', () => {
    const R = createResState();
    const note = { n: 4, text: '모조 +1', parts: [{ kind: 'mojo', text: '모조 +1' }] };
    pushNote(R, note);
    for (let i = 0; i < 100; i++) tickResState(R);
    pushNote(R, note);
    assert.equal(R.notes.length, 1);
    assert.equal(R.notes[0].t, 0);
    R.hold = true;
    for (let i = 0; i < 1000; i++) tickResState(R);
    assert.equal(R.notes.length, 1);
    assert.equal(R.notes[0].t, 0);
    R.hold = false;
    const life = R.notes[0].life;
    for (let i = 0; i < life; i++) tickResState(R);
    assert.equal(R.notes.length, 0);
    assert.equal(R.note, null);
  });
  test('말풍선도 life 만큼 머문다', () => {
    const R = createResState();
    const b = pushBubble(R, 'mojo', { kind: 'turn', label: '턴 시작' }, 1, 2);
    assert.ok(b.life >= 96 + NOTICE.fadeTicks);
    assert.equal(noticeAlpha(0, b.life), 1);
    assert.equal(noticeAlpha(b.life - 1, b.life) > 0, true);
    assert.equal(noticeAlpha(b.life, b.life), 0);
  });
});
