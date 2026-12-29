// FX65: 타격 연출 배정표 전수 가드 — 적에게 피해를 주는 코인(면 단위)·유물·소모품이 전부 배정돼 있고 스키마·분포 규칙을 지킨다(HIT_FX §9).
// 새 코인·유물·소모품에 피해 연산을 넣고 배정표에 안 넣으면 여기서 막힌다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkHitFx } from '../../../tools/hit_fx_check.mjs';
import { FX_IDS } from '../../../src/client/battle/v2/hitfx/archetypes.js';
import { SFX_NAMES } from '../../../src/shared/constants.js';

const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../../../data/v2/${f}.json`, import.meta.url), 'utf8'));
const table = rd('hit_fx');
const r = checkHitFx({ table, coins: rd('coins').coins, relics: rd('relics').relics, items: rd('items').items });

describe('hit_fx.json 전수 가드', () => {
  test('오류 0 · 미배정 0(코인·유물·소모품 모두)', () => {
    assert.deepEqual(r.errors, []);
    const total = r.dmgCoins.length + r.dmgRelics.length + r.dmgItems.length;
    assert.equal(r.assigned, total, `배정 ${r.assigned} / 피해 연산 ${total}`);
    assert.ok(total >= 98, `피해 연산 항목 ${total}`);
  });
  test('분포 경고 0(한 원형이 면 기준 15% 초과·3면 미만이거나 안 쓰이는 원형 없음)', () => {
    assert.deepEqual(r.warns.filter((w) => /분포|너무 드묾|쓰는 항목이 없음|저주 코인/.test(w)), []);
  });
  test('구현된 원형 16종 = 배정표 원형(default 제외), 톤은 전부 구현 목록 안', () => {
    assert.deepEqual([...FX_IDS].sort(), Object.keys(table.archetypes).filter((k) => k !== 'default').sort());
  });
  test('배정표가 쓰는 사운드 원형마다 sfx 가 등록돼 있다', () => {
    for (const fx of FX_IDS) assert.ok(SFX_NAMES.includes(`sfx_hit_${fx}`), fx);
    assert.ok(SFX_NAMES.includes('sfx_hit_pick'));
  });
  test('kinds·faces 규칙: 가시 반격 = spike.reflect, 잭팟 면 = jackpot.face, 터짐·nonAttack 은 default', () => {
    assert.deepEqual([table.kinds.spikes.fx, table.kinds.spikes.tone], ['spike', 'reflect']);
    assert.deepEqual([table.faces.J.fx, table.faces.J.tone], ['jackpot', 'face']);
    assert.equal(table.kinds.bust.fx, 'default'); assert.equal(table.kinds.nonAttack.fx, 'default');
  });
  test('저주 코인에 적 피해가 생기면 hex 여야 한다(현재 0개)', () => {
    const coins = rd('coins').coins;
    for (const c of coins.filter((x) => x.curse)) {
      const v = table.coins[c.id];
      if (!v) continue;
      for (const e of [v.fx ? v : null, v.H, v.T].filter(Boolean)) assert.equal(e.fx, 'hex', c.id);
    }
  });
  test('새 코인에 피해가 생겼는데 배정표를 안 고친 상황을 잡아낸다(검사기 자체 점검)', () => {
    const coins = rd('coins').coins.map((c) => ({ ...c }));
    const fake = { id: 'ZZZ_fake', name: '가짜', species: null, faces: { H: { instant: [{ op: 'damage', amount: 5 }], payout: [] }, T: { instant: [], payout: [] } } };
    const bad = checkHitFx({ table, coins: [...coins, fake], relics: rd('relics').relics, items: rd('items').items });
    assert.ok(bad.errors.some((e) => e.includes('ZZZ_fake')), bad.errors.join('\n'));
  });
});
