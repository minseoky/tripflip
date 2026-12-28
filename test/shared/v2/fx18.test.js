// FX18: 코인별 피해 산식·초과 피해 — 실제 data/v2 콘텐츠(수줍은 코인 뒤·네온 잽 뒤·운세 다트 앞) 시나리오.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { coinFormulaLines, settleFormulaLines, multExact } from '../../../src/client/battle/v2/model.js';
import { startV2, tossAs, makePouchV2 } from '../../helpers/v2.js';

const C = contentV2();
const IDS = ['UNC_void_coin', 'BAS_jab', 'GLM_fortune_dart'];

describe('Rules v2 · cashoutPreview 코인별 산식·초과 피해(FX18)', () => {
  const setup = (hp, block = 0) => {
    let s = startV2(V, C, { pouch: makePouchV2(IDS), enemies: ['EN_slime_slot'] });
    const faces = { UNC_void_coin: 'T', BAS_jab: 'T', GLM_fortune_dart: 'H' };
    for (const id of IDS) s = tossAs(V, C, s, s.hand.find((c) => c.id === id).inst, faces[id]).state;
    s = structuredClone(s);
    s.player.heat = 7;
    s.enemies[0].hp = hp;
    s.enemies[0].block = block;
    return s;
  };

  test('적이 버티면: 코인별 피해 = floor(면 피해 × 열기 배수), calc 가 재료를 준다', () => {
    const pv = V.cashoutPreview(C, setup(300));
    assert.equal(pv.lethal, false);
    assert.deepEqual(pv.coins.map((c) => c.calc.base), [5, 3, 8]);
    for (const c of pv.coins) {
      assert.equal(c.over, false);
      assert.equal(c.wouldDamage, c.damage);
      assert.equal(c.calc.mult, pv.mult);
      assert.equal(c.damage, Math.floor((c.calc.base * pv.mult) / 100));
    }
  });

  test('앞 코인으로 적이 쓰러지면 뒤 코인은 초과: damage 0, over, wouldDamage = 원래 값', () => {
    const full = V.cashoutPreview(C, setup(300));
    const pv = V.cashoutPreview(C, setup(1));
    assert.equal(pv.lethal, true);
    assert.equal(pv.coins[0].over, false);
    assert.ok(pv.coins[0].damage > 0);
    const rest = pv.coins.slice(1);
    assert.ok(rest.length === 2 && rest.every((c) => c.over && c.damage === 0));
    assert.deepEqual(rest.map((c) => c.wouldDamage), [full.coins[1].damage, full.coins[2].damage]);
    assert.equal(pv.total.damage, pv.coins[0].damage);
  });

  test('방어에 막힌 몫은 calc.blocked', () => {
    const pv = V.cashoutPreview(C, setup(300, 4));
    assert.equal(pv.coins[0].calc.blocked, 4);
    assert.equal(pv.coins[1].calc.blocked, 0);
  });
});

describe('FX18 산식 문구(순수)', () => {
  const calc = (o = {}) => ({ base: 5, hits: 1, strength: 0, mult: 220, weak: 0, vulnerable: 0, blocked: 0, ...o });
  test('multExact: 220 → 2.2, 235 → 2.35', () => { assert.equal(multExact(220), '2.2'); assert.equal(multExact(235), '2.35'); });
  test('기본 산식 한 줄', () => {
    const l = coinFormulaLines({ damage: 11, block: 0, heal: 0, calc: calc(), over: false, wouldDamage: 11 }, { name: '수줍은 코인', face: 'T' });
    assert.deepEqual(l, ['수줍은 코인 · 뒤', '면 피해 5 × 열기 배수 2.2 = 11']);
  });
  test('힘·약화·취약·방어 흡수 줄', () => {
    const l = coinFormulaLines({ damage: 16, block: 0, heal: 0, calc: calc({ base: 7, strength: 2, weak: 1, vulnerable: 1, blocked: 4 }), over: false, wouldDamage: 16 }, { name: 'A', face: 'H' });
    assert.equal(l[1], '(면 피해 5 + 힘 2) × 열기 배수 2.2 × 약화 0.75 × 적 취약 1.5 = 16');
    assert.equal(l[2], '방어 4 흡수 → 체력 피해 12');
  });
  test('초과 코인: 원래 값과 사유', () => {
    const l = coinFormulaLines({ damage: 0, block: 0, heal: 0, calc: calc({ base: 8, mult: 250 }), over: true, wouldDamage: 20 }, { name: '운세 다트', face: 'H' });
    assert.equal(l[1], '면 피해 8 × 열기 배수 2.5 = 20');
    assert.match(l[2], /^초과: 앞 코인들이 이미 적을 쓰러뜨렸어요\. 이 코인의 피해\(20\)는 쓰이지 않아요\.$/);
  });
  test('합계 줄: 면 피해 합 × 배수 = 피해, 초과 안내', () => {
    const coins = [{ calc: calc(), over: false, damage: 11, wouldDamage: 11 }, { calc: calc({ base: 8 }), over: true, damage: 0, wouldDamage: 17 }];
    assert.deepEqual(settleFormulaLines(coins, { damage: 11, block: 0, heal: 0 }, 220), [
      '각 코인의 면 피해 합 5 × 열기 배수 2.2 = 11', '초과 17 — 적이 쓰러져서 남은 코인 1장은 쓰이지 않아요.']);
  });
});
