// CUR1 클라이언트: 저주 코인 툴팁 한 줄 · 첫 턴 도입 이벤트(자동 토스 재현) · 새 전투 판정.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { introEvents } from '../../src/client/battle/v2/model.js';
import { isFreshBattle } from '../../src/client/battle/model.js';
import { createBattle } from '../../src/shared/v2/battle.js';
import { contentV2 } from '../helpers/c1_v2.js';

const pouch = (ids) => ids.map((id, i) => ({ inst: `k${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));
const setup = (ids) => ({
  seed: 4242, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: pouch(ids), enemies: ['EN_slime_slot'],
  relics: [], items: [null, null, null], modifiers: null, extraModifiers: [],
  enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false }, playerStatus: {}, flags: [],
});

describe('CUR1 · 클라이언트', () => {
  test('저주 코인 툴팁에 "뽑히면 저절로 던져져요" 한 줄(일반 코인엔 없음)', () => {
    const C = contentV2();
    const cur = coinTipModel(C.coinView({ id: 'CUR_bad_vibe', up: { H: 0, T: 0 }, merged: false }), {});
    // D3: 타이밍 칩 + 시점별 한 줄(나쁜 기운 = 첫 토스 뒤)
    assert.ok(cur.rows.some((r) => r.kind === 'chip' && r.chip.timing === 'firstToss'));
    assert.ok(cur.rows.filter((r) => r.kind === 'tags').map((r) => r.text).join('').replace(/ /g, '').includes('저절로따라던져져요'));
    const jab = coinTipModel(C.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false }), {});
    assert.ok(!jab.rows.some((r) => String(r.text).includes('저절로 따라 던져져요')));
  });

  test('첫 턴에 저주가 판에 올라가도 새 전투로 판정하고, 도입 이벤트가 draw → 자동 toss 쌍을 재현한다', () => {
    const C = contentV2();
    const { state } = createBattle(C, setup(['CUR_bad_vibe', 'CUR_lead_slug'])); // FX22: 손에 저주뿐일 때만 턴 시작에 던져진다(소프트락 방지)
    assert.equal(state.table.length, 2);
    assert.ok(isFreshBattle(C, state));
    const evs = introEvents(C, state);
    const tosses = evs.filter((e) => e.t === 'toss');
    assert.equal(tosses.length, 2);
    assert.ok(tosses.every((e) => e.auto === true));
    for (const t of tosses) assert.ok(evs.findIndex((e) => e.t === 'draw' && e.inst === t.inst) < evs.indexOf(t), 'draw 가 먼저');
    const heats = evs.filter((e) => e.t === 'heat');
    assert.equal(heats.at(-1).value, state.player.heat, '열기는 토스마다 올라 최종값에 닿는다');
  });

  test('수동 토스가 한 번이라도 있으면 새 전투가 아니다', () => {
    const C = contentV2();
    assert.equal(isFreshBattle(C, { turn: 2, stats: { busts: 0, tosses: 0 }, table: [] }), false);
    assert.equal(isFreshBattle(C, { turn: 1, stats: { busts: 0, tosses: 1 }, table: [{ id: 'BAS_jab' }] }), false);
    assert.equal(isFreshBattle(C, { turn: 1, stats: { busts: 0, tosses: 0 }, table: [] }), true);
  });
});
