// HW-04·JA-07: 정산 요약·배드 트립 한 줄·패배 원인(순수)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeEvents, settleLines, bustLine, createTurnLog, turnLine, defeatCause, defeatTip, damageChain } from '../../src/client/battle/turnlog.js';

const dmg = (target, amount, blocked, kind = 'attack', source = 'player') => ({ t: 'damage', source, target, amount, blocked, hpLoss: amount - blocked, kind });

test('정산: 방어에 흡수된 피해는 "피해 21 → 방어 15 흡수 → 6"', () => {
  const s = summarizeEvents([dmg('e1', 10, 7), dmg('e1', 11, 8), { t: 'cashoutEnd' }]);
  assert.deepEqual(s.dealt, [{ target: 'e1', amount: 21, blocked: 15, hpLoss: 6 }]);
  assert.equal(settleLines(s)[0].text, '피해 21 → 방어 15 흡수 → 6');
  assert.equal(damageChain('피해', 8, 0, 8), '피해 8 → 8');
});

test('적 턴 피해는 받은 피해로 기록되고 공격한 적·행동 이름이 붙는다', () => {
  const ev = [{ t: 'enemyMove', instId: 'e1', name: '들이받기' }, dmg('player', 7, 4, 'attack', 'e1'), { t: 'turnStart', side: 'player', turn: 2 }];
  const s = summarizeEvents(ev, (id) => (id === 'e1' ? '슬라임' : id));
  assert.deepEqual(s.taken, [{ enemy: '슬라임', move: '들이받기', amount: 7, blocked: 4, hpLoss: 3 }]);
  assert.equal(settleLines(s)[0].text, '받은 피해 7 → 방어 4 흡수 → 3');
});

test('여러 적이면 이름을 앞에 붙인다', () => {
  const s = summarizeEvents([dmg('e1', 5, 0), dmg('e2', 4, 4)], (id) => ({ e1: '푸퍼', e2: '큐브' })[id]);
  const l = settleLines(s, { multi: true });
  assert.equal(l[0].text, '푸퍼: 피해 5 → 5');
  assert.equal(l[1].text, '큐브: 피해 4 → 방어 4 흡수 → 0');
  assert.equal(l[1].tone, 'warn');
});

test('배드 트립 한 줄', () => {
  assert.equal(bustLine({ lost: 4, selfDamage: 6 }), '테이블 코인 4장 소멸 · 체력 −6');
  assert.equal(bustLine({ lost: 2, selfDamage: 0 }), '테이블 코인 2장 소멸');
  assert.equal(bustLine(null), '');
});

test('패배 원인: 마지막으로 체력을 깎은 적 행동, 마지막 3턴 요약', () => {
  const log = createTurnLog((id) => '크루피에');
  log.feed([dmg('e1', 12, 12), { t: 'enemyMove', instId: 'e1', name: '칩 던지기' }, dmg('player', 5, 5, 'attack', 'e1')], 1);
  log.feed([{ t: 'bust', lost: 3, selfDamage: 3 }], 2);
  log.feed([{ t: 'enemyMove', instId: 'e1', name: '7×2' }, dmg('player', 14, 0, 'attack', 'e1')], 3);
  const c = defeatCause(log);
  assert.match(c.headline, /크루피에의 7×2에 쓰러졌어요/);
  assert.match(c.detail, /3턴 적의 공격 피해 14/);
  assert.match(c.detail, /방어도가 없었어요/);
  assert.equal(log.last(3).length, 3);
  assert.match(turnLine(log.turns[0]), /^1턴 +입힌 피해 0\(방어 12 흡수\) · 받은 피해 5 → 방어 5 흡수 → 0$/);
  assert.match(turnLine(log.turns[1]), /배드 트립\(코인 3장, 체력 −3\)/);
  assert.match(defeatTip(c, log), /의도/);
});

test('배드 트립 자해로 쓰러지면 그 원인', () => {
  const log = createTurnLog();
  log.feed([{ t: 'bust', lost: 5, selfDamage: 5 }], 4);
  assert.equal(defeatCause(log).headline, '배드 트립으로 쓰러졌어요');
  assert.match(defeatTip(defeatCause(log), log), /안전선/);
});
