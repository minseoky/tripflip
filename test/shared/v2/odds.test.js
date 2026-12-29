// Rules v2 — 던지기 직전 미리보기 tossOdds: 앞/뒤/잭팟 확률, 면별 열기·터질 확률(최종 열기 기준·즉시 효과·유물 트리거
// 드라이런), 합계(bustTotal)·max, 정산 예상. 몬테카를로(N=20,000, 고정 시드)로 실제 토스 분포와 대조.
// 그리고 부록 B 경계 사례 V1~V23 을 하나씩 그대로(V24 는 run_dispatch.test.js).
// 근거: REDESIGN_V2 §4.4·§4.5(예시 턴)·§8(던지기 직전 막대)·부록 B. 계약: API_CONTRACT_V2 §9.1·§9.3·§9.4·§18, 결정 D6.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent, assertNotMutated, assertRejected, hashState } from '../../helpers/index.js';
import {
  loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, stateFor, checkV2Invariants,
} from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · odds(tossOdds·부록 B)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  const pouchOf = (id, n = 5) => makePouchV2(Array(n).fill(id));
  const odds = (s, inst = handInst(s)) => V.tossOdds(C, s, { inst });

  describe('§9.1 tossOdds — 모양과 값', () => {
    test('네온 잽 · 열기 0: 앞 50 · 잭팟 2, 면별 열기 2/1/0, 터짐 5/2/0, 합계 round(3.43)=3, 배수 120/110/100', () => {
      const s = startV2(V, C);
      const o = assertNotMutated(s, (x) => odds(x));
      assert.equal(o.pH, 50);
      assert.equal(o.pJ, 2);
      assert.deepEqual(o.odds, { H: 4900, T: 4900, J: 200 });
      assert.equal(o.heatNow, 0);
      assert.equal(o.safeHeat, 0);
      assert.deepEqual(
        ['H', 'T', 'J'].map((f) => [o.faces[f].heatAdded, o.faces[f].heatFinal, o.faces[f].pBust, o.faces[f].check, o.faces[f].mult]),
        [[2, 2, 5, true, 120], [1, 1, 2, true, 110], [0, 0, 0, false, 100]],
      );
      assert.deepEqual(o.bustByFace, { H: 5, T: 2, J: 0 });
      assert.equal(o.bustMax, 5);
      assert.equal(o.bustMin, 0);
      assert.equal(o.bustTotal, 3);
      assert.equal(o.exact, false);
      assert.equal(o.uncertain, false);
    });

    test('면별 정산 예상(cashout): 잽 H → floor(6×1.2)=7, T → floor(3×1.1)=3, J → 6+3=9', () => {
      const s = startV2(V, C);
      const o = odds(s);
      assert.deepEqual(o.faces.H.cashout, { damage: 7, block: 0, heal: 0 });
      assert.deepEqual(o.faces.T.cashout, { damage: 3, block: 0, heal: 0 });
      assert.deepEqual(o.faces.J.cashout, { damage: 9, block: 0, heal: 0 });
    });

    test('REDESIGN §4.5 토스 4: 포자 폭탄 · 열기 4 → 앞 45% · 뒤 15% · 합계 26%(잭팟 포함, D6)', () => {
      const s = startV2(V, C, { pouch: pouchOf('COM_bomb') }, (x) => { x.player.heat = 4; });
      const o = odds(s);
      assert.equal(o.pH, 40);
      assert.deepEqual(o.odds, { H: 3920, T: 5880, J: 200 });
      assert.equal(o.faces.H.heatFinal, 7);
      assert.equal(o.faces.T.heatFinal, 4);
      assert.deepEqual(o.bustByFace, { H: 45, T: 15, J: 0 });
      assert.equal(o.bustTotal, 26);
      assert.equal(o.bustMax, 45);
    });

    test('잭팟 0 코인: faces.J·bustByFace.J 는 null, 모든 면 같은 값이면 exact', () => {
      const s = startV2(V, C, { pouch: pouchOf('COM_guard0') }, (x) => { x.player.heat = 3; });
      const o = odds(s);
      assert.equal(o.faces.J, null);
      assert.equal(o.bustByFace.J, null);
      assert.equal(o.odds.J, 0);
      assert.deepEqual([o.bustByFace.H, o.bustByFace.T], [10, 10]);
      assert.equal(o.exact, true);
      assert.equal(o.bustTotal, 10);
    });

    test('즉시 효과 포함: 식히기 2 → 최종 열기 2 / 열기 +2 → 6 (V4·V5)', () => {
      const c = startV2(V, C, { pouch: pouchOf('COM_cooler2') }, (x) => { x.player.heat = 4; });
      assert.equal(odds(c).faces.H.heatFinal, 2);
      assert.equal(odds(c).bustByFace.H, 5);
      const h = startV2(V, C, { pouch: pouchOf('COM_heater') }, (x) => { x.player.heat = 4; });
      assert.equal(odds(h).faces.T.heatFinal, 6);
      assert.equal(odds(h).bustByFace.T, 35);
    });

    test('유물 tossed 트리거 포함: 뒷면 → 열기 +1 이면 잽 T 의 최종 열기 2', () => {
      const s = startV2(V, C, { relics: ['REL_ember_core'] });
      const o = odds(s);
      assert.equal(o.faces.T.heatAdded, 1);
      assert.equal(o.faces.T.heatFinal, 2);
      assert.equal(o.bustByFace.T, 5);
      assert.equal(o.faces.H.heatFinal, 2);
    });

    test('safeHeat·noHeat 반영', () => {
      const m = startV2(V, C, { speciesId: 'SP_moog', pouch: pouchOf('BAS_shell') }, (x) => { x.player.heat = 5; });
      assert.equal(odds(m).safeHeat, 1);
      assert.equal(odds(m).bustByFace.H, 15);
      const n = startV2(V, C, { relics: ['REL_monks_calm'], pouch: pouchOf('COM_bomb') });
      const on = odds(n);
      assert.equal(on.bustMax, 0);
      assert.equal(on.faces.H.check, false);
      assert.equal(on.faces.H.mult, 100);
    });

    test('선택 대기가 끼는 면(flip choose)은 uncertain', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
      s = tossAs(V, C, s, s.hand.find((c) => c.id === 'BAS_jab').inst, 'H').state;
      const o = odds(s, s.hand.find((c) => c.id === 'UNC_mirror').inst);
      assert.equal(o.faces.T.uncertain, true);
      assert.equal(o.uncertain, true);
      assert.equal(o.exact, false);
    });

    test('던질 수 없으면 null: 손에 없음 · 판 가득 · 선택 대기 · 전투 종료', () => {
      const s = startV2(V, C);
      assert.equal(V.tossOdds(C, s, { inst: 'k99' }), null);
      const full = startV2(V, C, {}, (x) => {
        for (let i = 1; i <= 10; i++) x.table.push({ inst: `t${i}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: true, face: 'H', heatAdded: 0, bonus: 0, order: i, target: 'e0' });
        x.counters.temp = 10;
        x.counters.order = 10;
      });
      assert.equal(odds(full), null);
    });

    test('미리보기는 상태·rng 를 바꾸지 않는다(결과 JSON 직렬화 가능)', () => {
      const s = startV2(V, C, { relics: ['REL_ember_core', 'REL_laser'] }, (x) => { x.player.heat = 3; });
      const o = assertNotMutated(s, (x) => odds(x));
      assert.deepEqual(JSON.parse(JSON.stringify(o)), o);
    });
  });

  describe('§9.3 heatView · §9.4 bustOutlook', () => {
    test('heatView: 열기 5 · safe 0 → 터짐 25 · ×1.8 · 다음 턴 2(RULE1: 5−3), 칸 11개', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 5; });
      const h = V.heatView(C, s);
      assert.equal(h.heat, 5);
      assert.equal(h.bustNow, 25);
      assert.equal(h.mult, 180);
      assert.equal(h.carryNext, 2);
      assert.equal(h.table.length, 11);
      assert.deepEqual(h.table[7], { heat: 7, bust: 45, mult: 220 });
    });
    test('bustOutlook: 손 코인들의 bustMax 범위', () => {
      const s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_shell', 'COM_bomb', 'BAS_shell', 'BAS_shell']) }, (x) => { x.player.heat = 4; });
      const b = V.bustOutlook(C, s);
      assert.equal(b.n, 5);
      assert.equal(b.min, 15); // 껍질: 열기 4 그대로
      assert.equal(b.max, 45); // 포자 폭탄 H → 7
    });
  });

  describe('몬테카를로 — tossOdds 가 실제 토스 분포와 일치(N = 20,000, 고정 시드)', () => {
    function simulate(baseState, n, toss0, bust0) {
      let curToss = toss0;
      let curBust = bust0;
      const count = { H: 0, T: 0, J: 0 };
      const bustBy = { H: 0, T: 0, J: 0 };
      let busts = 0;
      const inst = baseState.hand[0].inst;
      for (let i = 0; i < n; i++) {
        const x = structuredClone(baseState);
        x.rng.toss = curToss;
        x.rng.bust = curBust;
        const res = V.dispatch(C, x, { type: 'toss', inst });
        const f = firstEvent(res.events, 'toss').face;
        count[f]++;
        const c = firstEvent(res.events, 'bustCheck');
        if (c && c.bust) {
          busts++;
          bustBy[f]++;
        }
        curToss = res.state.rng.toss;
        curBust = res.state.rng.bust;
      }
      return { count, bustBy, busts };
    }

    test('포자 폭탄 · 열기 4: 면 빈도 ±1.5%p(J ±0.5%p), 합계 터짐 ±1.5%p, 면별 터짐 ±3%p', () => {
      const N = 20000;
      const s = startV2(V, C, { pouch: pouchOf('COM_bomb') }, (x) => { x.player.heat = 4; });
      const o = odds(s);
      const { count, bustBy, busts } = simulate(s, N, 20261227, 1234567);
      assert.ok(Math.abs(count.H / N - o.odds.H / 10000) <= 0.015, `H ${count.H / N} vs ${o.odds.H / 10000}`);
      assert.ok(Math.abs(count.T / N - o.odds.T / 10000) <= 0.015, `T ${count.T / N} vs ${o.odds.T / 10000}`);
      assert.ok(Math.abs(count.J / N - o.odds.J / 10000) <= 0.005, `J ${count.J / N} vs ${o.odds.J / 10000}`);
      const expectedTotal = (o.odds.H * o.bustByFace.H + o.odds.T * o.bustByFace.T) / 1e6;
      assert.ok(Math.abs(busts / N - expectedTotal) <= 0.015, `터짐 ${busts / N} vs ${expectedTotal}`);
      assert.ok(Math.abs(busts / N - o.bustTotal / 100) <= 0.02, `bustTotal ${o.bustTotal}`);
      assert.ok(Math.abs(bustBy.H / count.H - o.bustByFace.H / 100) <= 0.03, `H 면 터짐 ${bustBy.H / count.H}`);
      assert.ok(Math.abs(bustBy.T / count.T - o.bustByFace.T / 100) <= 0.03, `T 면 터짐 ${bustBy.T / count.T}`);
      assert.equal(bustBy.J, 0, '잭팟은 터지지 않는다');
    });

    test('와일드 코인(잭팟 50%) · 축복 1: pH 60, 잭팟 빈도 ±1.5%p', () => {
      const N = 20000;
      const s = startV2(V, C, { pouch: pouchOf('RAR_wild') }, (x) => { x.player.statuses.blessed = 1; });
      const o = odds(s);
      assert.equal(o.pH, 60);
      assert.equal(o.pJ, 50);
      const { count } = simulate(s, N, 777, 888);
      assert.ok(Math.abs(count.J / N - 0.5) <= 0.015, `J ${count.J / N}`);
      assert.ok(Math.abs(count.H / N - 0.3) <= 0.015, `H ${count.H / N}`);
    });
  });

  // ---------------------------------------------------------------- 부록 B(REDESIGN_V2) — 표 그대로
  describe('부록 B 경계 사례 V1~V23', () => {
    test('V1: 열기 0, 🔥0 면 착지 → 열기 0, 판정 없음(rng.bust 미소비)', () => {
      const s = startV2(V, C, { pouch: pouchOf('BAS_shell') });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.player.heat, 0);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.rng.bust, x.rng.bust);
    });

    test('V2: 열기 0, 🔥2 면 → 열기 2, 판정 5%(r=0.04 터짐, r=0.05 안전)', () => {
      const s = startV2(V, C);
      for (const [r, bust] of [[4, true], [5, false]]) {
        const x = structuredClone(s);
        x.rng.toss = stateFor([99, 0]);
        x.rng.bust = stateFor([r]);
        const res = V.dispatch(C, x, { type: 'toss', inst: handInst(s) });
        const c = firstEvent(res.events, 'bustCheck');
        assert.equal(c.heat, 2);
        assert.equal(c.pBust, 5);
        assert.equal(c.bust, bust, `r=${r}`);
      }
    });

    test('V3: 열기 3, 🔥0 면(방어 코인) → 열기 3, 판정 10%', () => {
      const s = startV2(V, C, { pouch: pouchOf('BAS_shell') }, (x) => { x.player.heat = 3; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.player.heat, 3);
      assert.equal(firstEvent(events, 'bustCheck').pBust, 10);
    });

    test('V4: 열기 4, 면 instant cool 2 → 열기 2 로 판정(5%)', () => {
      const s = startV2(V, C, { pouch: pouchOf('COM_cooler2') }, (x) => { x.player.heat = 4; });
      const c = firstEvent(tossAs(V, C, s, handInst(s), 'T').events, 'bustCheck');
      assert.deepEqual([c.heat, c.pBust], [2, 5]);
    });

    test('V5: 열기 4, 면 instant heat 2 → 열기 6 으로 판정(35%)', () => {
      const s = startV2(V, C, { pouch: pouchOf('COM_heater') }, (x) => { x.player.heat = 4; });
      const c = firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'bustCheck');
      assert.deepEqual([c.heat, c.pBust], [6, 35]);
    });

    test('V6: 잭팟 면 → 양면 instant·payout, 열기 불변, 판정 없음, stats.jackpots += 1', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(9).fill('GLM_star')) }, (x) => { x.player.heat = 3; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'J', { bust: true });
      assert.equal(state.player.statuses.blessed, 1, 'H.instant');
      assert.equal(eventsOf(events, 'draw').length, 2, 'H.instant 뽑기 + T.instant 뽑기');
      assert.equal(state.player.heat, 3);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.stats.jackpots, 1);
      const w = startV2(V, C, { pouch: pouchOf('RAR_wild') });
      const t = tossAs(V, C, w, handInst(w), 'J').state;
      const res = V.dispatch(C, t, { type: 'cashout' });
      assert.equal(eventsOf(res.events, 'damage').find((e) => e.source === 'player').amount, 6, 'H.payout 피해 6');
      assert.equal(eventsOf(res.events, 'block').find((e) => e.target === 'player' && e.delta > 0).delta, 6, 'T.payout 방어 6');
    });

    test('V7: 터짐 · 판 4장 → 판 소실, 체력 −4(방어 무시), 열기 0, 손의 코인은 계속 던질 수 있음', () => {
      let s = startV2(V, C);
      for (let i = 0; i < 3; i++) s = tossAs(V, C, s, handInst(s), 'H').state;
      s.player.block = 5;
      const { state } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.table.length, 0);
      assert.equal(state.player.hp, 66);
      assert.equal(state.player.block, 5);
      assert.equal(state.player.heat, 0);
      assert.notEqual(V.dispatch(C, state, { type: 'toss', inst: state.hand[0].inst }).events[0].t, 'rejected');
    });

    test('V8: 터짐 · 판 12장(복제 포함) → 자해 10(상한)', () => {
      const s = startV2(V, C, { extraModifiers: [{ tableMax: 5 }] }, (x) => {
        x.player.heat = 4;
        for (let i = 1; i <= 11; i++) x.table.push({ inst: `t${i}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: true, face: 'H', heatAdded: 0, bonus: 0, order: i, target: 'e0' });
        x.counters.temp = 11;
        x.counters.order = 11;
      });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(firstEvent(events, 'bust').selfDamage, 10);
      assert.equal(state.player.hp, 60);
    });

    test('V9: 무그 터짐 → 자해 0', () => {
      const s = startV2(V, C, { speciesId: 'SP_moog' }, (x) => { x.player.heat = 6; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(firstEvent(events, 'bust').selfDamage, 0);
      assert.equal(state.player.hp, 70);
    });

    test('V10: 안전 열기 1(무그), 열기 5 → 판정 BUST_PCT[4] = 15%', () => {
      const s = startV2(V, C, { speciesId: 'SP_moog', pouch: pouchOf('BAS_shell') }, (x) => { x.player.heat = 5; });
      assert.equal(firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'bustCheck').pBust, 15);
      assert.equal(odds(s).bustByFace.H, 15);
    });

    test('V11: 정산 · 피해 6, 열기 7 → floor(6×220/100) = 13', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 5; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(V.cashoutPreview(C, t).coins[0].damage, 13);
      assert.equal(eventsOf(V.dispatch(C, t, { type: 'cashout' }).events, 'damage').find((e) => e.source === 'player').amount, 13);
    });

    test('V12: 정산 · 방어 6, 열기 7 → floor(6×220/100) = 13(FX51: 방어도 배수)', () => {
      const s = startV2(V, C, { pouch: pouchOf('BAS_shell') }, (x) => { x.player.heat = 7; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(V.cashoutPreview(C, t).coins[0].block, 13);
    });

    test('V13: 정산 · 피해 6, 열기 3, 약화, 적 취약 → floor(6×1.4)=8 → 6 → 9', () => {
      const s = startV2(V, C, {}, (x) => {
        x.player.heat = 1;
        x.player.statuses.weak = 1;
        x.enemies[0].statuses.vulnerable = 1;
      });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(V.cashoutPreview(C, t).coins[0].damage, 9);
    });

    test('V14: 턴 종료 열기 7 → 다음 턴 시작 열기 4; 불씨 2 면 6 (RULE1: 3 감소)', () => {
      const a = startV2(V, C, {}, (x) => { x.player.heat = 7; });
      assert.equal(V.dispatch(C, a, { type: 'cashout' }).state.player.heat, 4);
      const b = startV2(V, C, { enemies: ['EN_ember_imp'] }, (x) => { x.player.heat = 7; });
      assert.equal(V.dispatch(C, b, { type: 'cashout' }).state.player.heat, 6);
    });

    test('V15: 턴 시작 열기 3, 첫 토스 🔥0 → 판정 10%', () => {
      const s = startV2(V, C, { pouch: pouchOf('BAS_shell') }, (x) => { x.player.heat = 6; }); // RULE1: 6 → 3
      const next = V.dispatch(C, s, { type: 'cashout' }).state;
      assert.equal(next.player.heat, 3);
      assert.equal(odds(next).bustByFace.H, 10);
      assert.equal(firstEvent(tossAs(V, C, next, handInst(next), 'H').events, 'bustCheck').pBust, 10);
    });

    test('V16: 축복 1, heads 50 → pH 60; 징크스 1 → 50; 글림 headsBonus +10 → 70', () => {
      const b = startV2(V, C, {}, (x) => { x.player.statuses.blessed = 1; });
      assert.equal(odds(b).pH, 60);
      const bj = startV2(V, C, {}, (x) => { x.player.statuses.blessed = 1; x.player.statuses.jinx = 1; });
      assert.equal(odds(bj).pH, 50);
      const g = startV2(V, C, { speciesId: 'SP_glim' }, (x) => { x.player.statuses = { blessed: 1 }; });
      assert.equal(odds(g).pH, 70);
    });

    test('V17: flip prev · T(🔥1) → H(🔥2) → 면 H, 열기 불변, H instant 발동, 판정 없음', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['COM_flipme', 'UNC_mirror', 'BAS_shell', 'BAS_shell', 'BAS_shell']) });
      s = tossAs(V, C, s, s.hand.find((c) => c.id === 'COM_flipme').inst, 'T').state;
      const heat = s.player.heat;
      const mirror = s.hand.find((c) => c.id === 'UNC_mirror').inst;
      const { state, events } = tossAs(V, C, s, mirror, 'H');
      assert.equal(state.table[0].face, 'H');
      assert.equal(state.player.heat, heat);
      assert.ok(firstEvent(events, 'flip'));
      assert.ok(eventsOf(events, 'bustCheck').every((c) => c.inst === mirror), '뒤집힌 코인 자체의 판정은 없다');
    });

    test('V18: clone last → temp 코인, 열기 불변, 판정 없음, 연속 재계산', () => {
      const s = startV2(V, C, { pouch: pouchOf('COM_cloner') });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.table[1].temp, true);
      assert.equal(state.player.heat, 1);
      assert.equal(eventsOf(events, 'bustCheck').length, 1);
      assert.equal(eventsOf(events, 'streak').at(-1).streakAt, 2);
    });

    test('V19: noHeat 유물, 🔥3 면 5회 → 열기 0, 배수 100, 판정 없음', () => {
      let s = startV2(V, C, { relics: ['REL_monks_calm'], pouch: pouchOf('COM_bomb') });
      let checks = 0;
      for (let i = 0; i < 5; i++) {
        const r = tossAs(V, C, s, handInst(s), 'H', { bust: true });
        checks += eventsOf(r.events, 'bustCheck').length;
        s = r.state;
      }
      assert.equal(s.player.heat, 0);
      assert.equal(checks, 0);
      assert.equal(V.cashoutPreview(C, s).mult, 100);
    });

    test('V20: 보험 유물, 첫 터짐 → 취소, 열기·판 유지; 두 번째는 터짐', () => {
      let s = startV2(V, C, { relics: ['REL_insurance'] });
      s = tossAs(V, C, s, handInst(s), 'H').state;
      const a = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.ok(firstEvent(a.events, 'bustCancelled'));
      assert.equal(a.state.player.heat, 4);
      assert.equal(a.state.table.length, 2);
      const b = tossAs(V, C, a.state, handInst(a.state), 'H', { bust: true });
      assert.ok(firstEvent(b.events, 'bust'));
      assert.equal(b.state.table.length, 0);
    });

    test('V21: 손 0장 → cashout 허용, 정산 없음, 턴 종료', () => {
      const s = startV2(V, C, {}, (x) => { x.discardPile.push(...x.hand); x.hand = []; });
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.notEqual(res.events[0].t, 'rejected');
      assert.equal(eventsOf(res.events, 'cashoutStart').length, 0);
      assert.ok(res.events.some((e) => e.t === 'turnEnd' && e.side === 'player'));
    });

    test('V22: 판 10장에서 toss → 거부(tableFull)', () => {
      const s = startV2(V, C, {}, (x) => {
        for (let i = 1; i <= 10; i++) x.table.push({ inst: `t${i}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: true, face: 'H', heatAdded: 0, bonus: 0, order: i, target: 'e0' });
        x.counters.temp = 10;
        x.counters.order = 10;
      });
      assertRejected(V.dispatch(C, s, { type: 'toss', inst: handInst(s) }), s, 'tableFull');
      assert.equal(V.canToss(C, s, handInst(s)).reason, 'tableFull');
      assert.ok(!V.legalActions(C, s).some((a) => a.type === 'toss'));
    });

    test('V23: 스냅샷 저장 → 복원 → 같은 입력(rulesVersion 2) → 상태 해시 동일', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'COM_bomb', 'BAS_shell', 'UNC_mirror', 'COM_cloner', 'BAS_jab', 'BAS_jab']) });
      s = V.dispatch(C, s, { type: 'toss', inst: handInst(s) }).state;
      assert.equal(s.rulesVersion, 2);
      const snap = JSON.stringify(s);
      const run = (st) => {
        let x = st;
        for (let i = 0; i < 12 && x.phase !== 'over'; i++) {
          const legal = V.legalActions(C, x);
          x = V.dispatch(C, x, legal[i % legal.length]).state;
        }
        return x;
      };
      const a = run(s);
      const b = run(JSON.parse(snap));
      assert.equal(hashState(a), hashState(b));
      assert.deepEqual(checkV2Invariants(b), []);
    });
  });
});
