// ART1: 전투 진입 때 기다릴 코인 에셋 = 몸체 + 주머니 코인 두 면 엠블럼(나머지는 뒤에서).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pouchCoinFilter } from '../../src/client/battle/need_art.js';

test('몸체와 주머니 코인의 H/T 엠블럼만 true', () => {
  const f = pouchCoinFilter({ pouch: { cards: [{ id: 'BAS_jab' }, { id: 'GLM_omen' }, { id: 'BAS_jab' }] } });
  assert.equal(f('coin_body'), true);
  assert.equal(f('coin_body_edge'), true);
  assert.equal(f('coin_bas_jab_h'), true);
  assert.equal(f('coin_bas_jab_t'), true);
  assert.equal(f('coin_glm_omen_h'), true);
  assert.equal(f('coin_bas_shell_h'), false);
});

test('주머니가 없거나 비어 있어도 던지지 않는다', () => {
  assert.equal(pouchCoinFilter(null)('coin_body'), true);
  assert.equal(pouchCoinFilter({})('coin_x_h'), false);
  assert.equal(pouchCoinFilter({ pouch: { cards: [] } })('coin_x_h'), false);
});
