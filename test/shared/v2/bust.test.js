// Rules v2 — 터짐 절차(순서 고정): ① beforeBust(보험 cancelBust / keepTable 절반 지급) ② lost ③ 판 소실
// ④ 자해 min(코인 수,10) × bustDamagePct ⑤ 열기 0·busts+1 ⑥ afterBust ⑦ 토스 계속. 자해 사망.
// 근거: REDESIGN_V2 §4.4-8·부록 B V7·V8·V9·V20. 계약: API_CONTRACT_V2 §3(bustSelfDamage)·§7.7·§8.2, 결정 D5·D17.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent, assertRejected } from '../../helpers/index.js';
import { loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, checkV2Invariants } from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · bust(터짐 절차)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  // 안전하게 n 장 앞면으로 깔아 둔다(BAS_jab 🔥2 → 열기 2n)
  function layH(s, n) {
    let x = s;
    for (let i = 0; i < n; i++) x = tossAs(V, C, x, handInst(x), 'H').state;
    return x;
  }

  describe('§3 bustSelfDamage = floor(min(lost, 10) × pct / 100)', () => {
    test('V7·V8·V9', () => {
      assert.equal(V.bustSelfDamage(4), 4);
      assert.equal(V.bustSelfDamage(12), 10);
      assert.equal(V.bustSelfDamage(4, 0), 0);
    });
    test('배율·최소값 없음(D5)', () => {
      assert.equal(V.bustSelfDamage(4, 50), 2);
      assert.equal(V.bustSelfDamage(1, 50), 0);
      assert.equal(V.bustSelfDamage(4, 200), 8);
      assert.equal(V.bustSelfDamage(12, 200), 20);
      assert.equal(V.bustSelfDamage(0), 0);
    });
  });

  describe('§7.7 터짐 절차', () => {
    test('V7: 판 4장 터짐 → 판 소실, 체력 −4(방어 무시), 열기 0, 손의 코인은 계속 던질 수 있다', () => {
      let s = startV2(V, C);
      s = layH(s, 3); // 열기 6
      s.player.block = 10;
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      const b = firstEvent(events, 'bust');
      assert.equal(b.lost, 4);
      assert.equal(b.selfDamage, 4);
      assert.equal(b.kept, false);
      assert.equal(b.insts.length, 4);
      assert.equal(state.table.length, 0);
      assert.equal(state.player.hp, 66);
      assert.equal(state.player.block, 10, '자해는 방어를 무시한다');
      assert.equal(state.player.heat, 0);
      assert.equal(state.stats.busts, 1);
      assert.equal(state.discardPile.length, 4);
      assert.equal(state.hand.length, 1);
      assert.equal(state.phase, 'toss');
      const next = V.dispatch(C, state, { type: 'toss', inst: state.hand[0].inst });
      assert.notEqual(next.events[0].t, 'rejected', '터진 뒤에도 손의 코인은 던질 수 있다');
      const dmgEv = eventsOf(events, 'damage').find((e) => e.kind === 'bust');
      assert.equal(dmgEv.hpLoss, 4);
      assert.equal(dmgEv.blocked, 0);
      assert.deepEqual(checkV2Invariants(state), []);
    });

    test('V8: 판 12장(복제 포함) 터짐 → 자해 10(상한)', () => {
      const s = startV2(V, C, { extraModifiers: [{ tableMax: 5 }] }, (x) => {
        x.player.heat = 4;
        for (let i = 1; i <= 11; i++) {
          x.table.push({ inst: `t${i}`, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: true, face: 'H', heatAdded: 0, bonus: 0, order: i, target: 'e0' });
        }
        x.counters.temp = 11;
        x.counters.order = 11;
      });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      const b = firstEvent(events, 'bust');
      assert.equal(b.lost, 12);
      assert.equal(b.selfDamage, 10);
      assert.equal(state.player.hp, 60);
      assert.ok(!state.discardPile.some((c) => c.inst.startsWith('t')), 'temp 코인은 버림 더미에 가지 않는다');
    });

    test('V9: 무그(bustDamagePct 0) 터짐 → 자해 0, bust 피해 이벤트 없음', () => {
      let s = startV2(V, C, { speciesId: 'SP_moog' });
      s = layH(s, 2);
      s.player.heat = 6;
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(firstEvent(events, 'bust').selfDamage, 0);
      assert.equal(eventsOf(events, 'damage').filter((e) => e.kind === 'bust').length, 0);
      assert.equal(state.player.hp, s.player.hp);
    });

    test('이벤트 순서: beforeBust 트리거 → bust → coinMoved(bust) → damage(bust) → heat(bust) → afterBust 트리거', () => {
      let s = startV2(V, C, { relics: ['REL_bust_alarm', 'REL_bust_battery'] });
      s = layH(s, 1);
      const { events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      const iBefore = events.findIndex((e) => e.t === 'trigger' && e.on === 'beforeBust');
      const iBust = events.findIndex((e) => e.t === 'bust');
      const iMoved = events.findIndex((e) => e.t === 'coinMoved' && e.reason === 'bust');
      const iDmg = events.findIndex((e) => e.t === 'damage' && e.kind === 'bust');
      const iHeat = events.findIndex((e) => e.t === 'heat' && e.cause === 'bust');
      const iAfter = events.findIndex((e) => e.t === 'trigger' && e.on === 'afterBust');
      const iCheck = events.findIndex((e) => e.t === 'bustCheck');
      for (const [n, i] of Object.entries({ iBefore, iBust, iMoved, iDmg, iHeat, iAfter, iCheck })) assert.ok(i >= 0, `${n} 없음`);
      assert.ok(iCheck < iBefore && iBefore < iBust && iBust < iMoved && iMoved < iDmg && iDmg < iHeat && iHeat < iAfter, `순서: ${events.map((e) => e.t).join(',')}`);
      const he = events[iHeat];
      assert.equal(he.value, 0);
    });

    test('beforeBust 트리거 효과(방어 2)는 판 소실 전에 적용, afterBust(뽑기 1)는 소실 뒤', () => {
      let s = startV2(V, C, { relics: ['REL_bust_alarm', 'REL_bust_battery'], pouch: makePouchV2(Array(8).fill('BAS_jab')) });
      s = layH(s, 1);
      const handBefore = s.hand.length;
      const { state } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.player.block, 2);
      assert.equal(state.hand.length, handBefore - 1 + 1);
    });

    test('V20: 보험(cancelBust, 전투 1회) — 첫 터짐 취소: 열기·판 유지 / 두 번째는 터짐', () => {
      let s = startV2(V, C, { relics: ['REL_insurance'] });
      s = layH(s, 2); // 열기 4
      const first = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.ok(firstEvent(first.events, 'bustCancelled'));
      assert.equal(eventsOf(first.events, 'bust').length, 0);
      assert.equal(first.state.player.heat, 6, '열기 유지');
      assert.equal(first.state.table.length, 3, '판 유지(던진 코인 포함)');
      assert.equal(first.state.stats.busts, 0);
      assert.equal(first.state.player.hp, 70);
      const trig = first.events.findIndex((e) => e.t === 'trigger' && e.on === 'beforeBust');
      assert.ok(trig >= 0 && trig < first.events.findIndex((e) => e.t === 'bustCancelled'));
      const second = tossAs(V, C, first.state, handInst(first.state), 'H', { bust: true });
      assert.equal(firstEvent(second.events, 'bust').lost, 4);
      assert.equal(second.state.player.heat, 0);
    });

    test('keepTable: 절반 지급(기본 수치 floor 1/2 → 그 시점 열기 배수) 후 소실, bust.kept true (D17)', () => {
      let s = startV2(V, C, { relics: ['REL_keep'] });
      s = layH(s, 1); // 열기 2
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true }); // 열기 4 에서 터짐
      const pays = eventsOf(events, 'payout');
      assert.equal(pays.length, 2);
      for (const p of pays) {
        assert.equal(p.half, true);
        assert.equal(p.mult, 160);
      }
      // floor(6/2)=3 → floor(3×160/100)=4, 두 장
      const hits = eventsOf(events, 'damage').filter((e) => e.source === 'player' && e.target === 'e0');
      assert.deepEqual(hits.map((e) => e.amount), [4, 4]);
      assert.equal(state.enemies[0].hp, 300 - 8);
      const b = firstEvent(events, 'bust');
      assert.equal(b.kept, true);
      assert.ok(events.indexOf(pays.at(-1)) < events.indexOf(b), 'payout 이 bust 보다 먼저');
      assert.equal(state.player.hp, 68);
      assert.equal(state.table.length, 0);
    });

    test('복제(temp) 코인은 터지면 제거(coinMoved to gone), 일회용 코인은 소멸 더미', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['COM_cloner', 'COM_once', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
      const cl = s.hand.find((c) => c.id === 'COM_cloner').inst;
      s = tossAs(V, C, s, cl, 'H').state; // 판: cloner + t1
      assert.equal(s.table.length, 2);
      const once = s.hand.find((c) => c.id === 'COM_once').inst;
      const { state, events } = tossAs(V, C, s, once, 'H', { bust: true });
      const gone = eventsOf(events, 'coinMoved').find((e) => e.inst === 't1');
      assert.equal(gone.to, 'gone');
      assert.ok(state.vanishPile.some((c) => c.inst === once));
      assert.ok(state.discardPile.some((c) => c.inst === cl));
      assert.ok(![...state.hand, ...state.drawPile, ...state.discardPile, ...state.vanishPile].some((c) => c.inst === 't1'));
    });

    test('자해로 체력 0 → 패배: phase over, outcome defeat, 이후 행동 wrongPhase', () => {
      let s = startV2(V, C);
      s = layH(s, 3);
      s.player.hp = 3;
      const { state, events } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.player.hp, 0);
      assert.equal(state.phase, 'over');
      assert.equal(state.outcome, 'defeat');
      assert.ok(firstEvent(events, 'defeat'));
      assert.equal(V.battleResult(state).outcome, 'defeat');
      assert.deepEqual(V.legalActions(C, state), []);
      assertRejected(V.dispatch(C, state, { type: 'cashout' }), state, 'wrongPhase');
      assert.deepEqual(checkV2Invariants(state), []);
    });

    test('turnStats.busts → 다음 턴 lastTurn.busts', () => {
      let s = startV2(V, C);
      s = tossAs(V, C, s, handInst(s), 'H', { bust: true }).state;
      assert.equal(s.turnStats.busts, 1);
      const next = V.dispatch(C, s, { type: 'cashout' }).state;
      assert.equal(next.lastTurn.busts, 1);
      assert.equal(next.turnStats.busts, 0);
    });
  });
});
