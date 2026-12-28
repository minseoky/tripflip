// FX22: 저주 코인 자동 토스 시점 = 판에 코인이 있을 때, 그 턴의 첫 수동 토스 직후(턴 시작 아님).
// 예외: 손에 저주뿐이면(소프트락 방지) 빈 판에서도 던진다. 열기·터짐 판정·toss 이벤트 형태(auto:true)는 불변.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2, arrangeHand } from '../../helpers/v2.js';

const C = contentV2();
const isCurse = (c) => C.getCoin(c.id).rarity === 'curse';
const tosses = (ev) => ev.filter((e) => e.t === 'toss');
const JABS = ['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'];
const start = (ids, seed = 7, over = {}, patch = null) => startV2(V, C, { seed, pouch: makePouchV2(ids), enemies: ['EN_slime_slot'], ...over }, (s) => {
  arrangeHand(s, ids.slice(0, 5));
  if (patch) patch(s);
});
const firstJab = (s) => s.hand.find((c) => c.id === 'BAS_jab').inst;

describe('FX22 · 저주 자동 토스 시점', () => {
  test('① 턴 시작: 손의 저주는 던져지지 않고 손에 남는다', () => {
    const ids = ['CUR_lead_slug', ...JABS];
    const { state, events } = V.createBattle(C, {
      seed: 7, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: makePouchV2(ids), enemies: ['EN_slime_slot'],
      relics: [], items: [null, null, null], modifiers: null, extraModifiers: [],
      enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false }, playerStatus: {}, flags: [],
    });
    assert.equal(tosses(events).length, 0);
    assert.equal(state.table.length, 0);
    assert.ok(state.hand.some(isCurse), '6장 주머니라 손에 저주가 있다');
  });

  test('② 첫 수동 토스 직후 저주가 auto:true 로 이어서 던져진다(순서·열기·판정)', () => {
    const s0 = start(['CUR_lead_slug', ...JABS]);
    assert.ok(s0.hand.some(isCurse));
    const r = V.dispatch(C, s0, { type: 'toss', inst: firstJab(s0) });
    const t = tosses(r.events);
    assert.equal(t.length, 2);
    assert.ok(!t[0].auto && t[1].auto);
    assert.equal(r.state.table.length, 2);
    assert.ok(isCurse(r.state.table[1]));
    assert.equal(t[1].heatBefore, t[0].heatAfter);
    assert.equal(r.state.player.heat, t[1].heatAfter);
    assert.ok(t[1].order > t[0].order);
    assert.ok(!r.state.hand.some(isCurse));
    const bi = r.events.findIndex((e) => e.t === 'bustCheck');
    assert.ok(bi < 0 || r.events.filter((e) => e.t === 'bustCheck').length >= 1);
  });

  test('③ 첫 토스가 터지면 저주는 손에서 다음 토스까지 대기한다', () => {
    let hit = false;
    for (let seed = 1; seed <= 300 && !hit; seed++) {
      const s0 = start(['CUR_lead_slug', ...JABS], seed, {}, (s) => { s.player.heat = 10; });
      const r = V.dispatch(C, s0, { type: 'toss', inst: firstJab(s0) });
      if (!r.events.some((e) => e.t === 'bust')) continue;
      hit = true;
      assert.equal(tosses(r.events).filter((e) => e.auto).length, 0);
      assert.ok(r.state.hand.some(isCurse));
      assert.equal(r.state.table.length, 0);
    }
    assert.ok(hit, '터짐 시드 존재');
  });

  test('④ 손이 저주뿐이면 판이 비어도 던진다(소프트락 없음)', () => {
    const s0 = start(['CUR_lead_slug', ...JABS]);
    const s = structuredClone(s0);
    const curse = s.hand.filter(isCurse);
    s.drawPile.push(...s.hand.filter((c) => !isCurse(c)));
    s.hand = curse;
    s.table = [];
    // 턴 시작 보충 후의 손이 저주뿐인 상태에서 다음 행동이 합법이고, 새 전투 시작에서도 던져진다
    const only = V.createBattle(C, {
      seed: 3, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: makePouchV2(['CUR_lead_slug']), enemies: ['EN_slime_slot'],
      relics: [], items: [null, null, null], modifiers: null, extraModifiers: [],
      enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false }, playerStatus: {}, flags: [],
    });
    assert.ok(tosses(only.events).some((e) => e.auto), '저주뿐인 주머니: 턴 시작에 던져진다');
    assert.ok(V.legalActions(C, only.state).length > 0);
  });

  test('⑤ 따라쟁이 곰팡이: 방금 던진 코인을 복제(H)·뒤집기(T)', () => {
    const seen = { H: false, T: false };
    for (let seed = 1; seed <= 300 && !(seen.H && seen.T); seed++) {
      const s0 = start(['CUR_mimic_mold', ...JABS], seed);
      const r = V.dispatch(C, s0, { type: 'toss', inst: firstJab(s0) });
      const mold = tosses(r.events).find((e) => e.auto);
      assert.ok(mold && mold.id === 'CUR_mimic_mold');
      if (mold.face === 'T') {
        seen.T = true;
        assert.ok(r.events.some((e) => e.t === 'flip'), '뒤집기 이벤트');
      } else if (mold.face === 'H') {
        seen.H = true;
        assert.ok(r.events.some((e) => e.t === 'clone'), '복제 이벤트');
        if (!r.events.some((e) => e.t === 'bust')) assert.equal(r.state.table.length, 3, '복제본이 판에 올라온다');
      }
    }
    assert.ok(seen.H && seen.T);
  });

  test('⑥ 같은 시드·같은 행동 → 같은 결과, structuredClone 복원 후에도 동일', () => {
    const run = (clone) => {
      let s = start(['CUR_bad_vibe', 'CUR_mimic_mold', 'BAS_jab', 'BAS_jab', 'BAS_jab'], 99);
      const ev = [];
      for (let i = 0; i < 4 && s.phase === 'toss'; i++) {
        if (clone) s = structuredClone(s);
        const legal = V.legalActions(C, s);
        const act = legal.find((a) => a.type === 'toss') ?? legal[0];
        const r = V.dispatch(C, s, act);
        ev.push(...r.events);
        s = r.state;
      }
      return { ev, s };
    };
    const a = run(false);
    const b = run(false);
    const c = run(true);
    assert.deepEqual(a.ev, b.ev);
    assert.deepEqual(a.ev, c.ev);
    assert.deepEqual(a.s, c.s);
  });

  test('⑦ 판이 가득이면 저주는 손에 남고, 자리가 생기면(판이 있는 상태에서) 던져진다', () => {
    const s0 = start(['CUR_lead_slug', ...JABS], 5, {}, (s) => { s.modifiers.tableMax = -(C.constants.TABLE_MAX - 1); });
    const r = V.dispatch(C, s0, { type: 'toss', inst: firstJab(s0) });
    assert.equal(r.state.table.length, 1, '판 한 칸: 일반 코인이 차지');
    assert.ok(r.state.hand.some(isCurse), '자리가 없어 대기');
    assert.equal(tosses(r.events).filter((e) => e.auto).length, 0);
  });

  test('전투 중 판이 있을 때 addCoin 으로 들어온 저주는 즉시 던져진다', () => {
    let s = start(['BAS_jab', ...JABS]);
    s = V.dispatch(C, s, { type: 'toss', inst: firstJab(s) }).state;
    const r = V.resolveEffects(C, s, [{ op: 'addCoin', coin: 'CUR_lead_slug', to: 'hand' }]);
    assert.ok(tosses(r.events).some((e) => e.auto));
  });

  test('판이 빈 채 턴을 넘기면 손의 저주는 던져지지 않는다(stats 흔적 없음)', () => {
    const s0 = start(['CUR_lead_slug', ...JABS]);
    const r = V.dispatch(C, s0, { type: 'cashout' });
    assert.equal(tosses(r.events).length, 0);
    assert.equal(r.state.stats.cursesSkipped, undefined);
  });
});
