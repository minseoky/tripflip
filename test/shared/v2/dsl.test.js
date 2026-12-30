// Rules v2 — 효과 DSL v2: op 표(추가 heat·cool, 삭제 luck·trip·calls·retoss·foresee·vision·mojo·doubleStatus·discard),
// 대상, scale(heat·streak), 조건 분기(heat·pattern), 뒤집기(V17)·복제(V18), 트리거 순서·깊이.
// 근거: REDESIGN_V2 §4.6(op 표·조건/스케일 변수)·§4.4 토스 5·6단계, 부록 B V4·V5·V17·V18.
// 계약: API_CONTRACT_V2 §5·§7.9, 결정 D9·D12.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent, assertRejected, assertNotMutated } from '../../helpers/index.js';
import {
  loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, arrangeHand, dmg, blk, heal, heatOp, cool, draw, checkV2Invariants,
} from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · dsl(효과 DSL)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  const where = { file: 'coins', id: 'COM_x', path: 'faces.H.instant[0]' };
  const R = (s, effects, ctx) => V.resolveEffects(C, s, effects, ctx);

  describe('§5.1 op 표', () => {
    test('v2 op 존재, 삭제 op 부재', () => {
      for (const op of ['damage', 'block', 'heal', 'loseHp', 'maxHp', 'apply', 'cleanse', 'draw', 'heat', 'cool', 'flip', 'clone', 'vanishCoin', 'addCoin', 'summon', 'if', 'repeat', 'gold', 'relic', 'item', 'coinChoice', 'upgradeFace', 'removeCoin', 'mergeCoin', 'transformCoin', 'combat', 'setFlag', 'swapFaces', 'modifier', 'loseRelic', 'nextCombat', 'shop']) {
        assert.ok(op in V.OPS, `OPS.${op} 없음`);
      }
      assert.deepEqual([...V.REMOVED_OPS].sort(), ['calls', 'cancelBust', 'discard', 'doubleStatus', 'foresee', 'keepTable', 'luck', 'mojo', 'retoss', 'rewindTurn', 'trip', 'vision']);
      for (const op of V.REMOVED_OPS) assert.ok(!(op in V.OPS), `삭제 op ${op} 가 OPS 에 남아 있다`);
    });
    test('단계: heat·cool·draw·flip·clone = IT, damage·block = PBT', () => {
      for (const op of ['cool', 'draw', 'flip', 'clone']) assert.equal([...V.OPS[op]].sort().join(''), 'IT', op);
      assert.equal([...V.OPS.heat].sort().join(''), 'BIT', 'heat — DIFF1: 적 행동(B)에서 달아오름');
      assert.equal([...V.OPS.damage].sort().join(''), 'BPT');
      assert.equal([...V.OPS.block].sort().join(''), 'BPT');
    });
  });

  describe('§5.6 검증', () => {
    test('삭제 op → REMOVED_OP', () => {
      for (const op of ['luck', 'trip', 'calls', 'retoss', 'foresee', 'mojo']) {
        const errs = V.validateEffect({ op, n: 1, target: 'prev' }, { stage: 'I', ...where });
        assert.ok(errs.some((e) => e.code === 'REMOVED_OP'), `${op}: ${JSON.stringify(errs)}`);
      }
    });
    test('heat 는 payout(P) 단계 불가 → OP_STAGE / instant 는 허용', () => {
      assert.ok(V.validateEffect(heatOp(1), { stage: 'P', ...where }).some((e) => e.code === 'OP_STAGE'));
      assert.deepEqual(V.validateEffect(heatOp(1), { stage: 'I', ...where }), []);
      assert.deepEqual(V.validateEffect(cool(2), { stage: 'T', ...where }), []);
    });
    test('조건 var: heat 허용, trip·luck·called 금지 / pattern 은 H·T·J', () => {
      assert.deepEqual(V.validateCond({ var: 'heat', op: '>=', value: 5 }, where), []);
      assert.deepEqual(V.validateCond({ var: 'jackpotsOnTable', op: '>=', value: 1 }, where), []);
      for (const v of ['trip', 'luck', 'called', 'hit', 'pushed', 'calls', 'foresight', 'lastFace', 'edgesOnTable']) {
        assert.ok(V.validateCond({ var: v, op: '>=', value: 1 }, where).some((e) => e.code === 'UNKNOWN_COND_VAR'), v);
      }
      assert.deepEqual(V.validateCond({ pattern: 'HJT' }, where), []);
      assert.ok(V.validateCond({ pattern: 'HE' }, where).some((e) => e.code === 'BAD_PATTERN'));
    });
    test('AI 조건: playerHeat·playerBlessed·lastTurnJackpots 허용, playerLuck·playerTrip 금지', () => {
      for (const v of ['playerHeat', 'playerBlessed', 'lastTurnJackpots', 'lastTurnBusts']) assert.deepEqual(V.validateCond({ var: v, op: '>=', value: 1 }, { ...where, ai: true }), [], v);
      for (const v of ['playerLuck', 'playerTrip', 'lastTurnEdges']) assert.ok(V.validateCond({ var: v, op: '>=', value: 1 }, { ...where, ai: true }).length > 0, v);
    });
    test('스케일 소스: heat·streak 허용, trip·luck·mojo·callsLeft 금지', () => {
      assert.deepEqual(V.validateEffect(dmg(1, { scale: { by: 'heat' } }), { stage: 'P', ...where }), []);
      assert.deepEqual(V.validateEffect(dmg(1, { scale: { by: 'streak', mul: 2 } }), { stage: 'P', ...where }), []);
      for (const by of ['trip', 'luck', 'mojo', 'callsLeft']) {
        assert.ok(V.validateEffect(dmg(1, { scale: { by } }), { stage: 'P', ...where }).some((e) => e.code === 'UNKNOWN_SCALE_SRC'), by);
      }
    });
    test('트리거: jackpot·playerJackpot 허용, call·edge·playerEdge 금지, filter 의 called·hit·pushed 금지', () => {
      assert.deepEqual(V.validateTrigger({ on: 'jackpot', effects: [blk(1)] }, { owner: 'r', ...where }), []);
      assert.deepEqual(V.validateTrigger({ on: 'playerJackpot', effects: [dmg(1, { target: 'player' })] }, { owner: 'e', ...where }), []);
      for (const on of ['call', 'edge']) assert.ok(V.validateTrigger({ on, effects: [blk(1)] }, { owner: 'r', ...where }).some((e) => e.code === 'UNKNOWN_TRIGGER'), on);
      assert.ok(V.validateTrigger({ on: 'playerEdge', effects: [] }, { owner: 'e', ...where }).some((e) => e.code === 'UNKNOWN_TRIGGER'));
      assert.ok(V.validateTrigger({ on: 'tossed', filter: { called: true }, effects: [blk(1)] }, { owner: 'r', ...where }).length > 0);
      assert.deepEqual(V.validateTrigger({ on: 'tossed', filter: { face: 'J' }, effects: [blk(1)] }, { owner: 'r', ...where }), []);
    });
  });

  describe('§5.3 computeAmount · evalCond', () => {
    test('scale heat: n 1 + heat 3 × 2 = 7', () => {
      assert.equal(V.computeAmount({ op: 'damage', n: 1, scale: { by: 'heat', mul: 2 } }, (v) => (v === 'heat' ? 3 : 0)).n, 7);
    });
    test('scale streak ÷2, max', () => {
      assert.equal(V.computeAmount({ op: 'block', n: 2, scale: { by: 'streak', div: 2, max: 3 } }, (v) => (v === 'streak' ? 5 : 0)).n, 3);
    });
    test('evalCond pattern: J 는 문자 그대로(와일드 아님)', () => {
      assert.equal(V.evalCond({ pattern: 'HH' }, () => 0, () => 'THH'), true);
      assert.equal(V.evalCond({ pattern: 'HH' }, () => 0, () => 'HJ'), false);
      assert.equal(V.evalCond({ var: 'heat', op: '>=', value: 5 }, (v) => (v === 'heat' ? 5 : 0)), true);
    });
  });

  describe('op 동작(resolveEffects)', () => {
    test('heat +n clamp 10 · cool −n clamp 0 · heat 이벤트 cause op · 판정 없음', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 8; });
      const r = assertNotMutated(s, (x) => R(x, [heatOp(5)]));
      assert.equal(r.state.player.heat, 10);
      assert.equal(firstEvent(r.events, 'heat').cause, 'op');
      assert.equal(eventsOf(r.events, 'bustCheck').length, 0);
      assert.equal(R(s, [cool(20)]).state.player.heat, 0);
    });
    test('draw n: 손 +n', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(8).fill('BAS_jab')) });
      const r = R(s, [draw(2)]);
      assert.equal(r.state.hand.length, 7);
      assert.equal(eventsOf(r.events, 'draw').length, 2);
    });
    test('트리거·소모품 문맥 damage 에는 열기 배수가 없다(코인 payout 만)', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 7; });
      const r = R(s, [dmg(6)]);
      assert.equal(firstEvent(r.events, 'damage').amount, 6);
      assert.equal(r.state.enemies[0].hp, 294);
    });
    test('block·heal(최대 체력까지)·loseHp(방어 무시)', () => {
      const s = startV2(V, C, {}, (x) => { x.player.hp = 60; x.player.block = 5; });
      const r = R(s, [blk(4), heal(20), { op: 'loseHp', n: 3 }]);
      assert.equal(r.state.player.block, 9);
      assert.equal(r.state.player.hp, 67);
    });
    test('cleanse debuffs: 약화·취약·징크스·불씨·용해 제거, 힘·축복·가시 유지', () => {
      const s = startV2(V, C, {}, (x) => { Object.assign(x.player.statuses, { weak: 1, vulnerable: 1, jinx: 2, ember: 1, melt: 2, strength: 1, blessed: 1, spikes: 1 }); });
      const r = R(s, [{ op: 'cleanse', status: 'debuffs' }]);
      assert.deepEqual(Object.keys(r.state.player.statuses).sort(), ['blessed', 'spikes', 'strength']);
    });
    test('대상 allEnemies: 생존 적 index 순 전부', () => {
      const s = startV2(V, C, { enemies: ['EN_dummy', 'EN_idle'] });
      const r = R(s, [dmg(5, { target: 'allEnemies' })]);
      assert.deepEqual(eventsOf(r.events, 'damage').map((e) => e.target), ['e0', 'e1']);
    });
    test('addCoin to hand(temp, t 계열 inst)', () => {
      const s = startV2(V, C);
      const r = R(s, [{ op: 'addCoin', coin: 'BAS_shell', to: 'hand' }]);
      const added = r.state.hand.at(-1);
      assert.equal(added.id, 'BAS_shell');
      assert.match(added.inst, /^t\d+$/);
      assert.equal(added.temp, true);
    });
  });

  describe('즉시 효과와 판정(V4·V5)', () => {
    test('V4: 열기 4, 면 instant cool 2 → 열기 2 로 판정 5%', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_cooler2')) }, (x) => { x.player.heat = 4; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.player.heat, 2);
      assert.equal(firstEvent(events, 'bustCheck').pBust, 5);
    });
    test('V5: 열기 4, 면 instant heat 2 → 열기 6 으로 판정 35%', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_heater')) }, (x) => { x.player.heat = 4; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.player.heat, 6);
      assert.equal(firstEvent(events, 'bustCheck').pBust, 35);
      const order = events.map((e) => e.t);
      assert.ok(order.indexOf('heat') < order.indexOf('bustCheck'));
    });
    test('유물 tossed 트리거(뒷면 → 열기 +1)도 판정 전에 반영', () => {
      const s = startV2(V, C, { relics: ['REL_ember_core'] });
      const { state, events } = tossAs(V, C, s, handInst(s), 'T'); // 🔥1 + 1
      assert.equal(state.player.heat, 2);
      assert.equal(firstEvent(events, 'bustCheck').pBust, 5);
      const iTrig = events.findIndex((e) => e.t === 'trigger' && e.on === 'tossed');
      assert.ok(iTrig >= 0 && iTrig < events.findIndex((e) => e.t === 'bustCheck'));
    });
    test('잭팟: instant 는 H 다음 T (GLM_star H 축복1·뽑기1, T 뽑기1)', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(9).fill('GLM_star')) });
      const { state, events } = tossAs(V, C, s, handInst(s), 'J');
      assert.equal(state.player.statuses.blessed, 1);
      assert.equal(eventsOf(events, 'draw').length, 2);
      const iStatus = events.findIndex((e) => e.t === 'status');
      const draws = events.map((e, i) => (e.t === 'draw' ? i : -1)).filter((i) => i >= 0);
      assert.ok(iStatus < draws[0], 'H.instant(축복→뽑기) 다음 T.instant(뽑기)');
    });
  });

  describe('뒤집기 flip(V17)', () => {
    test('V17: flip prev — T(🔥1) → H(🔥2): 면 H, 열기 불변, H instant 발동, 뒤집힌 코인 판정 없음', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['COM_flipme', 'UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) },
        (x) => arrangeHand(x, ['COM_flipme', 'UNC_mirror']));
      const target = s.hand.find((c) => c.id === 'COM_flipme').inst;
      s = tossAs(V, C, s, target, 'T').state; // 열기 1
      assert.equal(s.player.heat, 1);
      const mirror = s.hand.find((c) => c.id === 'UNC_mirror').inst;
      const handBefore = s.hand.length;
      const { state, events } = tossAs(V, C, s, mirror, 'H');
      const fl = firstEvent(events, 'flip');
      assert.deepEqual({ inst: fl.inst, from: fl.from, to: fl.to }, { inst: target, from: 'T', to: 'H' });
      assert.equal(state.table.find((c) => c.inst === target).face, 'H');
      assert.equal(state.table.find((c) => c.inst === target).heatAdded, 1, 'heatAdded 재계산 없음');
      assert.equal(state.player.heat, 1, '열기 불변');
      assert.equal(state.hand.length, handBefore - 1 + 1, '새 면(H) instant 뽑기 1 발동');
      const checks = eventsOf(events, 'bustCheck');
      assert.equal(checks.length, 1, '판정은 거울 코인의 토스 1회뿐');
      assert.equal(checks[0].inst, mirror);
    });
    test('flip: J 는 뒤집히지 않는다(FX77 면 잠금)', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['RAR_wild', 'UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
      s = tossAs(V, C, s, s.hand.find((c) => c.id === 'RAR_wild').inst, 'J').state;
      const { state, events } = tossAs(V, C, s, s.hand.find((c) => c.id === 'UNC_mirror').inst, 'H');
      assert.equal(state.table[0].face, 'J');
      assert.equal(events.filter((e) => e.t === 'flip').length, 0);
    });
    test('flip prev 대상 없음 → fizzle noTarget', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('UNC_mirror')) });
      const f = firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'fizzle');
      assert.equal(f.reason, 'noTarget');
    });
    test('flip choose → pending, 다른 행동 pendingChoice, choose 후 판정이 이어진다', () => {
      // E1-NOTE: 셔플 결과에 기대지 않도록 손을 고정(arrangeHand) — 원래는 시드 12345 의 손 순서가 [잽, 잽, 거울, …] 이라고 가정했다.
      let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'UNC_mirror', 'BAS_jab', 'BAS_jab']) },
        (x) => arrangeHand(x, ['BAS_jab', 'BAS_jab', 'UNC_mirror']));
      s = tossAs(V, C, s, s.hand[0].inst, 'H').state;
      s = tossAs(V, C, s, s.hand[0].inst, 'T').state; // 열기 3
      const mirror = s.hand.find((c) => c.id === 'UNC_mirror').inst;
      const res = tossAs(V, C, s, mirror, 'T');
      const p = res.state.pending;
      assert.equal(p.kind, 'flip');
      assert.equal(p.options.length, 3);
      assert.ok(firstEvent(res.events, 'choiceRequest'));
      assert.equal(eventsOf(res.events, 'bustCheck').length, 0, '선택 전에는 판정하지 않는다');
      const legal = V.legalActions(C, res.state);
      assert.deepEqual(legal.at(-1), { type: 'choose', skip: true });
      assert.equal(legal.filter((a) => a.type === 'choose').length, 4);
      assertRejected(V.dispatch(C, res.state, { type: 'cashout' }), res.state, 'pendingChoice');
      assertRejected(V.dispatch(C, res.state, { type: 'choose', index: 9 }), res.state, 'badChoice');
      const done = V.dispatch(C, res.state, { type: 'choose', index: 1 });
      assert.equal(done.state.pending, null);
      assert.equal(done.state.table[1].face, 'H');
      const iMade = done.events.findIndex((e) => e.t === 'choiceMade');
      const iCheck = done.events.findIndex((e) => e.t === 'bustCheck');
      assert.ok(iMade >= 0 && iCheck > iMade);
      assert.deepEqual(checkV2Invariants(done.state), []);
    });
    test('pending 없이 choose → noPending', () => {
      const s = startV2(V, C);
      assertRejected(V.dispatch(C, s, { type: 'choose', index: 0 }), s, 'noPending');
    });
  });

  describe('복제 clone(V18)', () => {
    test('V18: clone last — temp 코인, 열기 불변, 복제 판정 없음, 연속 재계산(streak 이벤트)', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_cloner')) });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H'); // 🔥1
      assert.equal(state.table.length, 2);
      const clone = state.table[1];
      assert.match(clone.inst, /^t\d+$/);
      assert.equal(clone.temp, true);
      assert.equal(clone.face, 'H');
      assert.equal(clone.heatAdded, 0);
      assert.equal(state.player.heat, 1);
      assert.equal(eventsOf(events, 'bustCheck').length, 1);
      const st = eventsOf(events, 'streak').find((e) => e.inst === clone.inst);
      assert.equal(st.streakAt, 2);
      assert.equal(V.streakOf(state.table.map((c) => c.face)), 2);
    });
    test('판 가득이면 fizzle tableFull', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_cloner')) }, (x) => {
        for (let i = 1; i <= 9; i++) x.table.push({ inst: `t${i}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: true, face: 'T', heatAdded: 0, bonus: 0, order: i, target: 'e0' });
        x.counters.temp = 9;
        x.counters.order = 9;
      });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.table.length, 10);
      assert.equal(firstEvent(events, 'fizzle').reason, 'tableFull');
    });
  });

  describe('scale · 조건 분기(정산)', () => {
    test('scale heat: 피해 0 + 열기×2, 열기 4 → 8 × 1.6 = 12', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_heatscale')) }, (x) => { x.player.heat = 4; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      const res = V.dispatch(C, t, { type: 'cashout' });
      assert.equal(eventsOf(res.events, 'damage').find((e) => e.source === 'player').amount, 12);
    });
    test('scale streak: 연타 망치 H·H → 각 4+2×2=8 × 1.2 = 9', () => {
      let s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_hammer')) });
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state; // 열기 2
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.deepEqual(eventsOf(res.events, 'damage').filter((e) => e.source === 'player').map((e) => e.amount), [9, 9]);
    });
    test('if heat ≥ 5: 열기 5 → 피해 10×1.8=18 / 열기 2 → 피해 1×1.2=1', () => {
      const hi = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_ifheat')) }, (x) => { x.player.heat = 5; });
      const th = tossAs(V, C, hi, handInst(hi), 'H').state;
      assert.equal(eventsOf(V.dispatch(C, th, { type: 'cashout' }).events, 'damage').find((e) => e.source === 'player').amount, 18);
      const lo = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_ifheat')) }, (x) => { x.player.heat = 2; });
      const tl = tossAs(V, C, lo, handInst(lo), 'H').state;
      assert.equal(eventsOf(V.dispatch(C, tl, { type: 'cashout' }).events, 'damage').find((e) => e.source === 'player').amount, 1);
    });
    test('pattern HH(instant): 앞이 H 면 뽑기, 앞이 J 면 안 뽑음', () => {
      const mk = () => startV2(V, C, { pouch: makePouchV2(['RAR_wild', 'COM_pattern', 'COM_pattern', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) },
        (x) => arrangeHand(x, ['RAR_wild', 'COM_pattern', 'COM_pattern']));
      let a = mk();
      a = tossAs(V, C, a, a.hand.find((c) => c.id === 'COM_pattern').inst, 'H').state;
      const ra = tossAs(V, C, a, a.hand.find((c) => c.id === 'COM_pattern').inst, 'H');
      assert.equal(eventsOf(ra.events, 'draw').length, 1);
      let b = mk();
      b = tossAs(V, C, b, b.hand.find((c) => c.id === 'RAR_wild').inst, 'J').state;
      const rb = tossAs(V, C, b, b.hand.find((c) => c.id === 'COM_pattern').inst, 'H');
      assert.equal(eventsOf(rb.events, 'draw').length, 0);
    });
  });

  describe('§5.7 트리거 순서·깊이', () => {
    test('tossed 트리거(앞면 → 피해 1)는 배수 없이, 유물 → 종족 순', () => {
      const s = startV2(V, C, { relics: ['REL_laser'] }, (x) => { x.player.heat = 6; });
      const { events } = tossAs(V, C, s, handInst(s), 'H');
      const tr = firstEvent(events, 'trigger');
      assert.deepEqual({ source: tr.source, id: tr.id, on: tr.on }, { source: 'relic', id: 'REL_laser', on: 'tossed' });
      assert.equal(eventsOf(events, 'damage').find((e) => e.source === 'player').amount, 1);
    });
    test('jackpot 트리거(잭팟 → 방어 3)', () => {
      const s = startV2(V, C, { relics: ['REL_jackpot_drum'], pouch: makePouchV2(Array(5).fill('RAR_wild')) });
      const { state, events } = tossAs(V, C, s, handInst(s), 'J');
      assert.ok(events.some((e) => e.t === 'trigger' && e.on === 'jackpot'));
      assert.equal(state.player.block, 3);
    });
    test('깊이: 복제 → cloned → 복제 … 연쇄는 MAX_TRIGGER_DEPTH(16)회 후 triggerDepth 로 멈춘다(D12)', () => {
      const s = startV2(V, C, { relics: ['REL_clone_on_toss', 'REL_clone_chain'], extraModifiers: [{ tableMax: 30 }] });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(V.V2_CONSTANTS.MAX_TRIGGER_DEPTH, 16);
      assert.equal(eventsOf(events, 'clone').length, 16);
      assert.ok(firstEvent(events, 'triggerDepth'));
      assert.equal(state.table.length, 17);
      assert.deepEqual(checkV2Invariants(state), []);
    });
  });
});
