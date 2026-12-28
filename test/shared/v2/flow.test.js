// Rules v2 — 한 전투 전체 흐름(손 보충·턴 진행·적 의도·승패·보상 연결) 시나리오 5개 + 퍼저(무작위 행동 1,000판).
// 퍼저 불변식: 열기 0..10, 판 ≤ 10, 체력 ≥ 0, 이벤트 묶음 순서, 합법 행동 ⇒ 수락, 결정성(JSON 왕복 재생).
// 근거: REDESIGN_V2 §4.3(전투 시작)·§4.4(턴 순서·행동 표)·§4.9(적 의도)·§4.11(보상), 부록 B V22·V23.
// 계약: API_CONTRACT_V2 §7·§8.2·§9.5·§11·§12.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent, assertRejected, hashState, assertJsonRoundTrip } from '../../helpers/index.js';
import {
  loadV2, loadRules, v2Raw, V2_IDS, startV2, tossAs, handInst, makePouchV2, makeV2Setup, seededPicker,
  checkV2Invariants, checkEventOrder, fuzzBattle, replay,
} from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · flow(전투 흐름·퍼저)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  describe('§7.2 전투 시작 · §7.5 턴 시작', () => {
    test('createBattle: battleStart 첫 이벤트, 턴 1, 손 HAND_SIZE(5), 열기 0, 의도 init, 상태 v2', () => {
      const { state, events } = V.createBattle(C, makeV2Setup({ pouch: makePouchV2(Array(8).fill('BAS_jab')), enemies: ['EN_slime_slot'] }));
      assert.equal(events[0].t, 'battleStart');
      assert.equal(state.v, 2);
      assert.equal(state.rulesVersion, 2);
      assert.equal(state.turn, 1);
      assert.equal(state.phase, 'toss');
      assert.equal(state.hand.length, 5);
      assert.equal(state.drawPile.length, 3);
      assert.equal(state.player.heat, 0);
      assert.equal(state.enemies[0].intent.move, 'chip');
      assert.ok(events.some((e) => e.t === 'intent' && e.reason === 'init'));
      assert.ok(events.some((e) => e.t === 'shuffle' && e.initial === true));
      assert.deepEqual(checkV2Invariants(state, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8'] }), []);
      assertJsonRoundTrip(state);
    });

    test('drawPerTurn · firstTurnDraw · 손 상한', () => {
      const s1 = startV2(V, C, { pouch: makePouchV2(Array(12).fill('BAS_jab')), extraModifiers: [{ drawPerTurn: 1, firstTurnDraw: 2 }] });
      assert.equal(s1.hand.length, 8);
      const s2 = startV2(V, C, { pouch: makePouchV2(Array(14).fill('BAS_jab')), extraModifiers: [{ drawPerTurn: 8 }] });
      assert.equal(s2.hand.length, 10, 'HAND_MAX 10');
    });

    test('전투 시작 트리거: 유물 combatStart(축복 2) → 첫 토스 pH 70', () => {
      const s = startV2(V, C, { relics: ['REL_lucky_antenna'] });
      assert.equal(s.player.statuses.blessed, 2);
      assert.equal(firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'toss').pH, 70);
    });

    test('적 HP 전역 배율(ENEMY_HP_PCT 80 기본, D22) — 픽스처는 100, constants 로 덮으면 floor(24×0.8)=19', () => {
      assert.equal(startV2(V, C, { enemies: ['EN_slime_slot'] }).enemies[0].maxHp, 24);
      const C80 = V.createContent(v2Raw((r) => { r.constants = {}; }));
      const s = V.createBattle(C80, makeV2Setup({ enemies: ['EN_slime_slot'] })).state;
      assert.equal(s.enemies[0].maxHp, 19);
      assert.equal(V.V2_CONSTANTS.ENEMY_HP_PCT, 80);
      assert.equal(V.V2_CONSTANTS.BOSS_HP_PCT, 85);
    });

    test('setup 오류: 모르는 ID → UNKNOWN_ID, 시드·rng 없음 → BAD_ARG, v1 상태 키 → BAD_ARG', () => {
      assert.throws(() => V.createBattle(C, makeV2Setup({ enemies: ['EN_nope'] })), { code: 'UNKNOWN_ID' });
      assert.throws(() => V.createBattle(C, makeV2Setup({ seed: undefined, rng: null })), { code: 'BAD_ARG' });
      assert.throws(() => V.createBattle(C, makeV2Setup({ playerStatus: { dazed: 1 } })), { code: 'BAD_ARG' });
    });
  });

  describe('§7.4 행동·거부 사유', () => {
    test('legalActions 순서: 손 순서 toss → 소모품 → manual 유물 → cashout 마지막', () => {
      const s = startV2(V, C, { items: ['ITM_cool_candy', null, null], relics: ['REL_flip_glove'] });
      const legal = V.legalActions(C, s);
      assert.deepEqual(legal.slice(0, 5).map((a) => a.inst), s.hand.map((c) => c.inst));
      assert.ok(legal.slice(0, 5).every((a) => a.type === 'toss'));
      assert.deepEqual(legal[5], { type: 'useItem', slot: 0 });
      assert.deepEqual(legal[6], { type: 'useRelic', relicId: 'REL_flip_glove' });
      assert.deepEqual(legal.at(-1), { type: 'cashout' });
    });

    test('생존 적 ≥ 2 면 toss 는 대상 변형', () => {
      const s = startV2(V, C, { enemies: ['EN_dummy', 'EN_idle'] });
      const tosses = V.legalActions(C, s).filter((a) => a.type === 'toss');
      assert.equal(tosses.length, 10);
      assert.deepEqual(tosses.slice(0, 2), [{ type: 'toss', inst: s.hand[0].inst, target: 'e0' }, { type: 'toss', inst: s.hand[0].inst, target: 'e1' }]);
    });

    test('거부: noCoin · badTarget · badArg(v1 call 필드) · unknownAction(push·endTurn) · noItem · noManual', () => {
      const s = startV2(V, C);
      assertRejected(V.dispatch(C, s, { type: 'toss', inst: 'k99' }), s, 'noCoin');
      assertRejected(V.dispatch(C, s, { type: 'toss', inst: handInst(s), target: 'e7' }), s, 'badTarget');
      assertRejected(V.dispatch(C, s, { type: 'toss', inst: handInst(s), call: 'H' }), s, 'badArg');
      assertRejected(V.dispatch(C, s, { type: 'toss' }), s, 'badArg');
      assertRejected(V.dispatch(C, s, { type: 'push', inst: handInst(s) }), s, 'unknownAction');
      assertRejected(V.dispatch(C, s, { type: 'endTurn' }), s, 'unknownAction');
      assertRejected(V.dispatch(C, s, { type: 'useItem', slot: 0 }), s, 'noItem');
      assertRejected(V.dispatch(C, s, { type: 'useRelic', relicId: 'REL_insurance' }), s, 'noManual');
    });

    test('토스에는 비용·횟수 제한이 없다: 손 5장을 모두 던질 수 있다', () => {
      let s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) });
      for (let i = 0; i < 5; i++) {
        const r = tossAs(V, C, s, handInst(s), 'H');
        assert.notEqual(r.events[0].t, 'rejected');
        s = r.state;
      }
      assert.equal(s.table.length, 5);
      assert.equal(s.hand.length, 0);
    });

    test('manual 유물: 1회 사용 후 relicUsedUp, 소모품 사용 후 슬롯 비움', () => {
      let s = startV2(V, C, { relics: ['REL_flip_glove'], items: ['ITM_cool_candy', null, null] }, (x) => { x.player.heat = 5; });
      s = tossAs(V, C, s, handInst(s), 'H').state;
      const u = V.dispatch(C, s, { type: 'useRelic', relicId: 'REL_flip_glove' });
      const after = u.state.pending ? V.dispatch(C, u.state, { type: 'choose', index: 0 }).state : u.state;
      assertRejected(V.dispatch(C, after, { type: 'useRelic', relicId: 'REL_flip_glove' }), after, 'relicUsedUp');
      const it = V.dispatch(C, after, { type: 'useItem', slot: 0 });
      assert.equal(it.state.items[0], null);
      assert.equal(it.state.player.heat, 4, '식힘 사탕: 열기 7 → 4');
    });
  });

  describe('§9.5 intentView', () => {
    test('attack · defend · hinder(징크스·불씨·약화) · buff · unknown', () => {
      const iv = (enemyId) => {
        const s = startV2(V, C, { enemies: [enemyId] });
        return V.intentView(C, s, 'e0');
      };
      const a = iv('EN_slime_slot');
      assert.equal(a.icon, 'attack');
      assert.equal(a.damage, 7);
      assert.equal(a.total, 7);
      assert.equal(iv('EN_jinxer').icon, 'hinder');
      assert.equal(iv('EN_ember_imp').icon, 'hinder');
      assert.equal(iv('EN_weakener').icon, 'hinder');
      assert.equal(iv('EN_spiky').icon, 'buff');
      assert.equal(iv('EN_idle').icon, 'defend');
      const d = iv('EN_double');
      assert.deepEqual([d.damage, d.times, d.total], [3, 2, 6]);
      assert.ok([...d.label].length <= 10);
    });
    test('플레이어 취약이면 공격 예측 ×3/2', () => {
      // FX28: 정산 때 취약이 1 줄어든 뒤에 적이 움직이므로, 취약 2 가 남아야 이번 공격에 ×3/2 가 붙는다.
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.player.statuses.vulnerable = 2; });
      assert.equal(V.intentView(C, s, 'e0').damage, 15);
      const s1 = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.player.statuses.vulnerable = 1; });
      assert.equal(V.intentView(C, s1, 'e0').damage, 10);
    });
  });

  describe('시나리오 5개', () => {
    test('① 기본 승리: 손 보충·리셔플·적 의도 순환·2턴 승리·BattleResult', () => {
      let s = startV2(V, C, { enemies: ['EN_slime_slot'] });
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state; // 열기 4
      const t1 = V.dispatch(C, s, { type: 'cashout' }); // 9+9 = 18 → 슬라임 6 남음, 칩 7 받음
      assert.equal(t1.state.enemies[0].hp, 6);
      assert.equal(t1.state.player.hp, 63);
      assert.equal(t1.state.turn, 2);
      assert.equal(t1.state.player.heat, 1); // RULE1: 열기 4 → 3 감소 → 1 (v8: 절반 2)
      assert.equal(t1.state.hand.length, 5);
      assert.ok(t1.events.some((e) => e.t === 'shuffle' && e.initial === false), '드로우 더미가 비어 버림 더미를 섞는다');
      assert.equal(t1.state.enemies[0].intent.move, 'guard', '의도 순환 chip → guard');
      const t2a = tossAs(V, C, t1.state, handInst(t1.state), 'H').state; // 열기 4
      const end = V.dispatch(C, t2a, { type: 'cashout' });
      assert.equal(end.state.phase, 'over');
      assert.equal(end.state.outcome, 'victory');
      const r = V.battleResult(end.state);
      assert.equal(r.outcome, 'victory');
      assert.equal(r.turns, 2);
      assert.equal(r.hp, 63);
      assert.deepEqual(r.killed, [{ id: 'EN_slime_slot', kind: 'normal' }]);
      assert.deepEqual(r.stats, end.state.stats);
      assert.equal(r.stats.cashouts, 2);
      assert.deepEqual(checkV2Invariants(end.state, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] }), []);
    });

    test('② 패배: 체력 5 에서 강타 10 → defeat, legalActions 비고 모든 행동 wrongPhase', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.player.hp = 5; });
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.outcome, 'defeat');
      assert.equal(res.state.player.hp, 0);
      assert.ok(firstEvent(res.events, 'defeat'));
      assert.equal(V.battleResult(res.state).hp, 0);
      assert.deepEqual(V.legalActions(C, res.state), []);
      assertRejected(V.dispatch(C, res.state, { type: 'cashout' }), res.state, 'wrongPhase');
    });

    test('③ 터진 뒤 계속 던지고 정산: 남은 코인만 지급', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_shell']) });
      s = tossAs(V, C, s, s.hand.find((c) => c.id === 'BAS_jab').inst, 'H').state;
      s = tossAs(V, C, s, s.hand.find((c) => c.id === 'BAS_jab').inst, 'H', { bust: true }).state;
      assert.equal(s.player.heat, 0);
      assert.equal(s.player.hp, 68);
      const after = tossAs(V, C, s, s.hand[0].inst, 'H', { bust: true });
      assert.equal(eventsOf(after.events, 'bustCheck').length, 0, '열기 0 · 🔥0 → 판정 없음');
      const res = V.dispatch(C, after.state, { type: 'cashout' });
      assert.equal(eventsOf(res.events, 'payout').length, 1);
      assert.equal(eventsOf(res.events, 'block').find((e) => e.target === 'player' && e.delta > 0).delta, 6);
    });

    test('④ reactive 보스: 열기 6 으로 턴을 넘기면 의도가 punish 로 바뀐다(intent react)', () => {
      let s = startV2(V, C, { enemies: ['BOSS_test'], kind: 'boss' });
      assert.equal(s.enemies[0].intent.move, 'jab');
      for (let i = 0; i < 3; i++) s = tossAs(V, C, s, handInst(s), 'H').state; // 열기 6
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.ok(res.events.some((e) => e.t === 'intent' && e.reason === 'react' && e.move === 'punish'));
      const mv = firstEvent(res.events, 'enemyMove');
      assert.equal(mv.move, 'punish');
      assert.equal(res.state.player.hp, 70 - 18);
    });

    test('⑤ 보상 연결: v2 런 — 노드 선택 → 전투(v2 상태) → 승리 → 보상 화면 → 코인 획득', async () => {
      const R = await loadRules();
      const rc = { v1: null, v2: C };
      let { run } = R.createRun(rc, { seed: 4242, speciesId: 'SP_glim', dose: 0, daily: null, unlocks: { coins: [], relics: [] }, rulesVersion: 2 });
      assert.equal(run.rulesVersion, 2);
      assert.equal(run.screen, 'map');
      const node = run.map.start[0];
      let res = R.dispatchRun(rc, run, { type: 'selectNode', node });
      run = res.run;
      assert.equal(run.screen, 'battle');
      assert.equal(run.battle.rulesVersion, 2);
      assert.ok('heat' in run.battle.player);
      assert.ok(!('mojo' in run.battle.player));
      let steps = 0;
      while (run.screen === 'battle' && steps < 300) {
        const b = run.battle;
        const canToss = b.hand.length > 0 && b.player.heat < 4 && b.table.length < 10 && !b.pending;
        let action;
        if (b.pending) action = { type: 'choose', index: 0 };
        else if (canToss) action = { type: 'toss', inst: b.hand[0].inst };
        else action = { type: 'cashout' };
        res = R.dispatchRun(rc, run, { type: 'battle', action });
        assert.notEqual(res.events[0]?.t, 'rejected', JSON.stringify(res.events[0]));
        if (action.type === 'toss') assert.ok(res.battleEvents.some((e) => e.t === 'toss' && 'heatAfter' in e));
        run = res.run;
        steps++;
      }
      assert.equal(run.screen, 'reward', `전투가 보상으로 이어져야 한다(screen ${run.screen})`);
      assert.ok(run.reward.coins.length >= 1);
      const before = run.pouch.cards.length;
      res = R.dispatchRun(rc, run, { type: 'takeCoin', index: 0 });
      assert.equal(res.run.pouch.cards.length, before + 1);
      assert.equal(res.run.rulesVersion, 2);
    });
  });

  describe('퍼저 — 무작위 합법 행동 1,000판', () => {
    test('불변식(열기 0..10 · 판 ≤ 10 · 체력 ≥ 0 · 이벤트 순서 · 합법 ⇒ 수락) + 결정성(50판마다 JSON 재생)', () => {
      const coins = V2_IDS.coins;
      const meta = seededPicker(99);
      let over = 0;
      for (let n = 0; n < 1000; n++) {
        const pouchIds = Array.from({ length: 5 + meta.int(8) }, () => meta.pick(coins));
        const enemies = Array.from({ length: 1 + meta.int(3) }, () => meta.pick(V2_IDS.fuzzEnemies));
        const relics = [...new Set(Array.from({ length: meta.int(3) }, () => meta.pick(V2_IDS.fuzzRelics)))];
        const items = [meta.int(2) ? meta.pick(V2_IDS.items) : null, null, null];
        const setup = makeV2Setup({ seed: 5000 + n, pouch: makePouchV2(pouchIds), enemies, relics, items, speciesId: meta.pick([null, 'SP_glim', 'SP_moog']) });
        const init = V.createBattle(C, setup).state;
        const { state, actions } = fuzzBattle(V, C, setup, 7000 + n, {
          maxActions: 150,
          onStep(st, action, events) {
            const errs = checkV2Invariants(st);
            assert.deepEqual(errs, [], `판 ${n} ${JSON.stringify(action)}: ${errs.join('; ')}`);
            assert.ok(st.player.heat >= 0 && st.player.heat <= 10);
            assert.ok(st.table.length <= 10);
            assert.ok(st.player.hp >= 0);
            assert.deepEqual(checkEventOrder(action, events), [], `판 ${n} 이벤트 순서`);
          },
        });
        if (state.phase === 'over') over++;
        if (n % 50 === 0) {
          const again = replay(V, C, JSON.parse(JSON.stringify(init)), actions);
          assert.equal(hashState(again.state), hashState(state), `판 ${n} 재생 결과가 다르다`);
        }
      }
      assert.ok(over >= 500, `1,000판 중 끝난 전투 ${over}`);
    });
  });
});
