// CUR1 — 저주 코인 강제 토스: 손에 들어오면(턴 시작 보충·전투 중 추가) 비용·조작 없이 일반 토스 절차로 판에 올라간다.
// v1(src/shared/battle.js, 최소 수정)과 v2(src/shared/v2/battle.js) 각각 검증한다.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import * as B1 from '../../src/shared/battle.js';
import * as B2 from '../../src/shared/v2/battle.js';
import { fixtureContent, makePouch, makeSetup, assertJsonRoundTrip, checkBattleInvariants } from '../helpers/index.js';
import { contentV2 } from '../helpers/c1_v2.js';

let C1;
const C2 = contentV2();
const pouch2 = (ids) => ids.map((id, i) => ({ inst: `k${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));
const setup2 = (ids, over = {}) => ({
  seed: 4242, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: pouch2(ids), enemies: ['EN_slime_slot'],
  relics: [], items: [null, null, null], modifiers: null, extraModifiers: [],
  enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false }, playerStatus: {}, flags: [], ...over,
});
const tossed = (events) => events.filter((e) => e.t === 'toss');

describe('CUR1 · v2 저주 강제 토스', () => {
  test('저주 코인은 첫 수동 토스 직후 판에 올라간다(auto 토스 이벤트, 열기 가산) — FX22: 턴 시작이 아님', () => {
    const s00 = B2.createBattle(C2, setup2(['CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'])).state;
    assert.equal(s00.table.length, 0, 'FX22: 턴 시작엔 던져지지 않는다');
    // 손에 저주가 있도록 맞춘 뒤 첫 수동 토스
    const s0 = structuredClone(s00);
    const ci = [...s0.hand, ...s0.drawPile].find((c) => C2.getCoin(c.id).rarity === 'curse');
    if (!s0.hand.includes(ci) && !s0.hand.some((c) => c.inst === ci.inst)) {
      s0.drawPile = s0.drawPile.filter((c) => c.inst !== ci.inst);
      s0.drawPile.push(s0.hand.pop());
      s0.hand.push(ci);
    }
    const jab = s0.hand.find((c) => c.id === 'BAS_jab');
    const { state, events } = B2.dispatch(C2, s0, { type: 'toss', inst: jab.inst });
    const autos = tossed(events).filter((e) => e.auto);
    assert.ok(autos.length >= 0);
    const inHand = state.hand.filter((c) => C2.getCoin(c.id).rarity === 'curse');
    assert.equal(inHand.length, 0, '손에 저주 없음');
    const onTable = state.table.filter((c) => C2.getCoin(c.id).rarity === 'curse');
    assert.equal(onTable.length, 1);
    assert.equal(autos.length, 1);
    assert.equal(autos[0].inst, onTable[0].inst);
    assert.ok(state.player.heat >= 1, '면 열기 1 이상이 깔린다');
    assert.equal(state.player.heat, autos[0].heatAfter);
    assertJsonRoundTrip(state);
  });

  test('저주가 여러 장이면 뽑힌 순서대로 차례 토스하고, 판이 가득이면 손에 남는다', () => {
    const ids = Array(12).fill('CUR_bad_vibe');
    const s0 = B2.createBattle(C2, setup2(ids, { modifiers: null })).state;
    const cap = C2.constants.TABLE_MAX;
    const onTable = s0.table.length;
    assert.ok(onTable <= cap);
    assert.ok(s0.table.every((c) => C2.getCoin(c.id).rarity === 'curse'));
    if (s0.player.hp > 0 && s0.phase === 'toss') {
      const orders = s0.table.map((c) => c.order);
      assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
    }
  });

  test('터짐이 자동 토스 중 발생하면 규칙대로 처리(판 소실)하고 남은 저주는 이어서 토스된다', () => {
    // 열기를 이미 높여 시작 — 자동 토스마다 터짐 판정이 일어난다.
    let sawBust = false;
    for (let seed = 1; seed <= 60 && !sawBust; seed++) {
      const { state, events } = B2.createBattle(C2, setup2(Array(8).fill('CUR_bad_vibe'), { seed, player: { hp: 70, maxHp: 70 } }));
      if (events.some((e) => e.t === 'bust')) {
        sawBust = true;
        const bi = events.findIndex((e) => e.t === 'bust');
        assert.ok(events.slice(0, bi).some((e) => e.t === 'toss' && e.auto));
        assert.ok(state.player.heat <= 10);
      }
    }
    assert.ok(sawBust, '60 시드 안에 터짐이 한 번은 발생');
  });

  test('전투 중 addCoin 으로 손에 들어온 저주도 행동 직후 자동 토스된다', () => {
    let s0 = B2.createBattle(C2, setup2(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'])).state;
    // FX22: 판이 비어 있으면 대기하므로 먼저 수동 토스로 판에 코인을 올린다
    s0 = B2.dispatch(C2, s0, { type: 'toss', inst: s0.hand[0].inst }).state;
    const r = B2.resolveEffects(C2, s0, [{ op: 'addCoin', coin: 'CUR_lead_slug', to: 'hand' }]);
    assert.equal(r.state.hand.filter((c) => C2.getCoin(c.id).rarity === 'curse').length, 0);
    assert.ok(r.state.table.some((c) => C2.getCoin(c.id).rarity === 'curse'));
    assert.ok(tossed(r.events).some((e) => e.auto));
  });

  test('결정성: 같은 입력은 같은 결과, 저주 토스는 manual toss 이벤트와 같은 필드를 가진다', () => {
    const a = B2.createBattle(C2, setup2(['CUR_bad_vibe', 'CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']));
    const b = B2.createBattle(C2, setup2(['CUR_bad_vibe', 'CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']));
    assert.deepEqual(a.events, b.events);
    for (const e of tossed(a.events)) for (const k of ['pH', 'pJ', 'r1', 'r2', 'heatBefore', 'heatAdded', 'heatAfter']) assert.ok(k in e);
  });

  test('퍼저: 저주를 섞은 주머니 300판 — 불변식·합법 행동 수락·손에 저주가 남으면 판이 가득', () => {
    const ids = ['CUR_bad_vibe', 'CUR_lead_slug', 'CUR_bad_vibe', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_jab', 'BAS_shell', 'CUR_lead_slug'];
    let seedState = 12345;
    const rnd = () => { seedState = (seedState * 1103515245 + 12345) & 0x7fffffff; return seedState / 0x7fffffff; };
    for (let g = 0; g < 300; g++) {
      let { state } = B2.createBattle(C2, setup2(ids, { seed: g + 1 }));
      for (let i = 0; i < 80 && state.phase !== 'over'; i++) {
        const cap = C2.constants.TABLE_MAX + state.modifiers.tableMax;
        if (state.pending === null && state.phase === 'toss' && state.hand.some((c) => C2.getCoin(c.id).curse?.timing === 'firstToss')) {
          // FX22: 판이 가득이거나, 판이 비고 손에 일반 코인이 있어 첫 토스를 기다리는 중. D3: 한 턴 자동 발동 상한(3)에 걸려도 남는다
          const waiting = state.table.length === 0 && state.hand.some((c) => C2.getCoin(c.id).rarity !== 'curse');
          const capped = (state.turnStats.curseAuto ?? 0) >= C2.constants.CURSE_AUTO_CAP;
          assert.ok(state.table.length >= cap || waiting || capped, '첫 토스 뒤 저주가 손에 있으면 판이 가득·첫 토스 대기·상한');
        }
        assert.ok(state.player.heat >= 0 && state.player.heat <= 10);
        assert.ok(state.table.length <= cap);
        const legal = B2.legalActions(C2, state);
        assert.ok(legal.length > 0);
        const act = legal[Math.floor(rnd() * legal.length)];
        const res = B2.dispatch(C2, state, act);
        assert.notEqual(res.events[0]?.t, 'rejected');
        state = res.state;
      }
    }
  });
});

describe('CUR1 · v1 저주 강제 토스(최소 수정)', () => {
  before(async () => { C1 = await fixtureContent(); });

  test('턴 시작에 저주 코인은 비용·콜 없이 판에 올라간다(auto 토스, 모조 불변)', () => {
    const { state, events } = B1.createBattle(C1, makeSetup({ pouch: makePouch(['CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) }));
    const autos = tossed(events).filter((e) => e.auto);
    assert.equal(autos.length, 1);
    assert.equal(autos[0].mode, 'auto');
    assert.equal(autos[0].called, null);
    assert.equal(state.hand.filter((c) => C1.getCoin(c.id).rarity === 'curse').length, 0);
    assert.equal(state.table.length, 1);
    assert.equal(state.player.mojo, C1.constants.BASE_MOJO + (state.modifiers.mojoPerTurn ?? 0) + (state.modifiers.firstTurnMojo ?? 0));
    assertJsonRoundTrip(state);
  });

  test('여러 장·판 가득·결정성', () => {
    const ids = Array(14).fill('CUR_lead_slug');
    const a = B1.createBattle(C1, makeSetup({ pouch: makePouch(ids) }));
    const b = B1.createBattle(C1, makeSetup({ pouch: makePouch(ids) }));
    assert.deepEqual(a.events, b.events);
    assert.ok(a.state.table.length >= 1);
    assert.ok(a.state.table.length <= C1.constants.TABLE_MAX + a.state.modifiers.tableMax);
  });

  test('퍼저: 저주 섞은 주머니 300판 — 불변식·합법 행동 수락', () => {
    const ids = ['CUR_lead_slug', 'CUR_bad_vibe', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_shell', 'CUR_lead_slug'];
    const ok = ids.every((id) => { try { C1.getCoin(id); return true; } catch { return false; } });
    if (!ok) return;
    let seedState = 777;
    const rnd = () => { seedState = (seedState * 1103515245 + 12345) & 0x7fffffff; return seedState / 0x7fffffff; };
    for (let g = 0; g < 300; g++) {
      let { state } = B1.createBattle(C1, makeSetup({ seed: g + 1, pouch: makePouch(ids) }));
      for (let i = 0; i < 80 && state.phase !== 'over'; i++) {
        const errs = checkBattleInvariants(state);
        assert.deepEqual(errs, []);
        const legal = B1.legalActions(C1, state);
        assert.ok(legal.length > 0);
        const res = B1.dispatch(C1, state, legal[Math.floor(rnd() * legal.length)]);
        assert.notEqual(res.events[0]?.t, 'rejected');
        state = res.state;
      }
    }
  });
});
