// DIFF1: 달아오름 의도 칩(불꽃 + 수치)·툴팁 줄·열기 원인 문구.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { intentChipParts, describeEffectsV2, foldIntentChip } from '../../src/client/battle/v2/model.js';
import { attributeCausesV2, causeLabel } from '../../src/client/battle/v2/cause.js';
import { contentV2 } from '../helpers/c1_v2.js';

const view = (parts, extra = {}) => ({ icon: 'hinder', secondary: null, hidden: false, label: '달아오름 +2', parts, ...extra });

describe('DIFF1 의도 칩 요소', () => {
  test('heat 요소는 불꽃 아이콘 + "+N" 이고 한 줄 풀이를 가진다', () => {
    const [c] = intentChipParts(view([{ kind: 'heat', status: null, n: 2, gain: 2 }]));
    assert.equal(c.icon, 'icon_intent_heat');
    assert.equal(c.num, '+2');
    assert.equal(c.word, '달아오름');
    assert.match(c.line, /^달아오름 \+2: 적이 움직이면 내 열기가 올라요$/);
  });
  test('상한·noHeat 로 덜 오르면 풀이에 실제 값이 붙는다', () => {
    const [c] = intentChipParts(view([{ kind: 'heat', status: null, n: 3, gain: 1 }]));
    assert.match(c.line, /\(지금은 \+1\)/);
    assert.equal(c.num, '+3', '칩 숫자는 적힌 수치');
  });
  test('피해 + 달아오름 복합 행동은 모든 요소가 칩에 나온다(피해가 맨 앞)', () => {
    const parts = [{ kind: 'attack', status: null, n: 18, times: 1, total: 18 }, { kind: 'heat', status: null, n: 1, gain: 1 }];
    const chip = intentChipParts({ ...view(parts), icon: 'attack', total: 18 });
    assert.deepEqual(chip.map((c) => c.icon), ['icon_intent_attack_heavy', 'icon_intent_heat']);
  });
  test('적 행동 한 줄 풀이(도감·툴팁)에 달아오름이 들어간다', () => {
    assert.equal(describeEffectsV2([{ op: 'damage', n: 18, target: 'player' }, { op: 'heat', n: 1, target: 'player' }]), '피해 18, 달아오름 +1');
  });
});

describe('DIFF1 의도 칩 접기(폭 90px)', () => {
  const W = (c) => (c.fold ? 20 : 30);
  const atk = { icon: 'icon_intent_attack', num: '8', line: '공격' };
  const heat = { icon: 'icon_intent_heat', num: '+3', line: '열기' };
  const ember = { icon: 'icon_intent_tilt', num: '2', line: '불씨' };
  test('요소 3개가 90px 를 넘으면 열기·피해만 남기고 나머지를 "외 N" 으로 접는다', () => {
    const out = foldIntentChip([atk, ember, heat], W, 90);
    assert.deepEqual(out.map((c) => c.icon), ['icon_intent_attack', 'icon_intent_heat', null]);
    assert.equal(out[2].num, '외 1');
    assert.equal(out[2].line, '불씨');
  });
  test('열기는 피해가 없어도 접히지 않는다(불씨·약화와 함께)', () => {
    const out = foldIntentChip([ember, { ...ember, icon: 'icon_intent_jinx' }, heat], W, 60);
    assert.ok(out.some((c) => c.icon === 'icon_intent_heat'));
  });
  test('폭에 들어가면 그대로', () => {
    const list = [atk, heat];
    assert.equal(foldIntentChip(list, W, 90), list);
  });
});

describe('DIFF1 열기 원인 문구', () => {
  test('적 행동이 올린 열기는 "← 달아오름 「행동 이름」"', () => {
    const events = [
      { t: 'enemyMove', instId: 'e0', move: 'stomp', name: '짓밟기' },
      { t: 'heat', value: 6, delta: 1, cause: 'enemy' },
    ];
    const m = attributeCausesV2(events, contentV2());
    const c = m.get(events[1]);
    assert.equal(c.kind, 'enemy');
    assert.equal(c.label, '← 달아오름 「짓밟기」');
    assert.equal(causeLabel({ kind: 'enemy', name: 'x' }), '← 달아오름 「x」');
  });
  test('적 행동 정보가 없으면 원인을 만들지 않는다(옛 기록 호환)', () => {
    const events = [{ t: 'heat', value: 6, delta: 1, cause: 'enemy' }];
    assert.equal(attributeCausesV2(events, contentV2()).size, 0);
  });
});
