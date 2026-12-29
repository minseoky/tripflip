// Rules v2 — 정산: 순서(cashoutStart → beforeCashout → payout×판 → afterCashout → cashoutEnd → 턴 종료 → 적 턴),
// payout 해결(첫 수치 보너스), 배수 MULT_PCT[heat] 는 피해에만, 정산 후 열기 유지, 빈 판 정산 = 턴 종료,
// cashoutPreview 가 실제 정산과 일치(속성 테스트: 무작위 판 100개).
// 근거: REDESIGN_V2 §4.4 정산·턴 종료·적 턴, 부록 B V11·V12·V13·V21. 계약: API_CONTRACT_V2 §5.3·§5.4·§7.8·§9.2, 결정 D8·D16·D20.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent, assertNotMutated, assertRejected } from '../../helpers/index.js';
import { loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, seededPicker, checkV2Invariants } from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · cashout(정산·미리보기)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  const playerHits = (events, target = 'e0') => eventsOf(events, 'damage').filter((e) => e.source === 'player' && e.target === target && e.kind === 'attack');

  describe('§5.3 attackDamage · blockGain(순수)', () => {
    test('V11: attackDamage(6, {mult:220}) = 13', () => assert.equal(V.attackDamage(6, { mult: 220 }), 13));
    test('V13: attackDamage(6, {mult:140, weak, vulnerable}) = floor(6×1.4)=8 → 6 → 9', () => {
      assert.equal(V.attackDamage(6, { mult: 140, weak: 1, vulnerable: 1 }), 9);
    });
    test('힘은 배수 전에 더한다: (6+2)×220 = 17', () => assert.equal(V.attackDamage(6, { strength: 2, mult: 220 }), 17));
    test('mult 없으면 배수 없음, 플레이어 대상 flat(최소 1)', () => {
      assert.equal(V.attackDamage(6), 6);
      assert.equal(V.attackDamage(3, { flat: 5, toPlayer: true }), 1);
      assert.equal(V.attackDamage(0, { flat: 5, toPlayer: true }), 0);
    });
    test('V12: blockGain 은 mult 없으면 그대로, mult 는 버림(FX51), 약화 ×3/4(배수 뒤)', () => {
      assert.equal(V.blockGain(6), 6);
      assert.equal(V.blockGain(6, { mult: 220 }), 13);
      assert.equal(V.blockGain(6, { mult: 140, weak: 1 }), 6);
      assert.equal(V.blockGain(6, { weak: 1 }), 4);
    });
  });

  describe('§7.8 정산(전투)', () => {
    test('V11: 피해 6, 열기 7 → floor(6×220/100) = 13', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 5; });
      const t = tossAs(V, C, s, handInst(s), 'H').state; // 열기 7
      assert.equal(t.player.heat, 7);
      const res = V.dispatch(C, t, { type: 'cashout' });
      assert.equal(firstEvent(res.events, 'payout').mult, 220);
      assert.deepEqual(playerHits(res.events).map((e) => e.amount), [13]);
    });

    test('V12: 방어 6, 열기 7 → 방어 13(FX51: 정산 방어도 열기 배수)', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) }, (x) => { x.player.heat = 7; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      const res = V.dispatch(C, t, { type: 'cashout' });
      const b = eventsOf(res.events, 'block').find((e) => e.target === 'player' && e.delta > 0);
      assert.equal(b.delta, 13);
    });

    test('V13: 피해 6, 열기 3, 약화, 적 취약 → 9', () => {
      const s = startV2(V, C, {}, (x) => {
        x.player.heat = 1;
        x.player.statuses.weak = 1;
        x.enemies[0].statuses.vulnerable = 1;
      });
      const t = tossAs(V, C, s, handInst(s), 'H').state; // 열기 3
      const res = V.dispatch(C, t, { type: 'cashout' });
      assert.deepEqual(playerHits(res.events).map((e) => e.amount), [9]);
    });

    test('payout 은 판 순서(order)대로, 첫 payout 의 mult 가 실제 배수', () => {
      let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
      const insts = [s.hand[0].inst, s.hand[1].inst, s.hand[2].inst];
      for (const i of insts) s = tossAs(V, C, s, i, 'H').state;
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.deepEqual(eventsOf(res.events, 'payout').map((e) => e.inst), insts);
    });

    test('cashoutStart{heat,mult} 은 트리거 전 값, beforeCashout 의 열기 +1 이 실제 배수에 반영', () => {
      let s = startV2(V, C, { relics: ['REL_pre_heat'] });
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state; // 열기 4
      const res = V.dispatch(C, s, { type: 'cashout' });
      const cs = firstEvent(res.events, 'cashoutStart');
      assert.equal(cs.heat, 4);
      assert.equal(cs.mult, 160);
      assert.equal(firstEvent(res.events, 'payout').mult, 180);
      const iStart = res.events.indexOf(cs);
      const iTrig = res.events.findIndex((e) => e.t === 'trigger' && e.on === 'beforeCashout');
      const iPay = res.events.findIndex((e) => e.t === 'payout');
      assert.ok(iStart < iTrig && iTrig < iPay);
      assert.equal(res.state.stats.maxHeat, 5, 'maxHeat 는 트리거 반영 후 정산 열기');
    });

    test('multBonus(+10): 열기 3 → 배수 150', () => {
      const s = startV2(V, C, { relics: ['REL_hot_sauce'] }, (x) => { x.player.heat = 1; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(firstEvent(V.dispatch(C, t, { type: 'cashout' }).events, 'payout').mult, 150);
    });

    test('첫 수치 보너스: payoutBonus 는 첫 damage|block|heal 에만, tailsBonus 는 뒷면만', () => {
      const pb = startV2(V, C, { extraModifiers: [{ payoutBonus: 2 }] });
      const t1 = tossAs(V, C, pb, handInst(pb), 'H').state; // 열기 2 → 120
      assert.deepEqual(playerHits(V.dispatch(C, t1, { type: 'cashout' }).events).map((e) => e.amount), [9]); // floor(8×1.2)
      const tb = startV2(V, C, { extraModifiers: [{ tailsBonus: 2 }] });
      const t2 = tossAs(V, C, tb, handInst(tb), 'T').state; // 열기 1 → 110
      assert.deepEqual(playerHits(V.dispatch(C, t2, { type: 'cashout' }).events).map((e) => e.amount), [5]); // floor(5×1.1)
      const t3 = tossAs(V, C, tb, handInst(tb), 'H').state; // 앞면엔 tailsBonus 없음
      assert.deepEqual(playerHits(V.dispatch(C, t3, { type: 'cashout' }).events).map((e) => e.amount), [7]); // floor(6×1.2)
    });

    test('잭팟 면 payout = H.payout 다음 T.payout, payoutBonus 는 첫 수치(피해)에만', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('RAR_wild')), extraModifiers: [{ payoutBonus: 1 }] });
      const t = tossAs(V, C, s, handInst(s), 'J').state; // 열기 0 → 100
      const res = V.dispatch(C, t, { type: 'cashout' });
      assert.deepEqual(playerHits(res.events).map((e) => e.amount), [7]);
      assert.equal(eventsOf(res.events, 'block').find((e) => e.target === 'player' && e.delta > 0).delta, 6);
    });

    test('V21: 빈 판 정산 → 정산 이벤트·통계 없이 턴 종료 → 적 턴 → 다음 턴 (D20)', () => {
      const s = startV2(V, C);
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(eventsOf(res.events, 'cashoutStart').length, 0);
      assert.equal(eventsOf(res.events, 'payout').length, 0);
      assert.ok(res.events.some((e) => e.t === 'turnEnd' && e.side === 'player'));
      assert.ok(res.events.some((e) => e.t === 'turnStart' && e.side === 'player'));
      assert.equal(res.state.turn, 2);
      assert.equal(res.state.stats.cashouts, 0);
    });

    test('V21: 손 0장이어도 cashout 은 거부되지 않는다', () => {
      const s = startV2(V, C, {}, (x) => {
        x.discardPile.push(...x.hand);
        x.hand = [];
      });
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.notEqual(res.events[0].t, 'rejected');
      assert.equal(res.state.turn, 2);
    });

    test('정산 → 턴 종료 → 적 턴 연결: 방어 6 이 칩 7 을 막고 1 새어 들어옴, 손 전부 버림 후 다시 5장', () => {
      const s = startV2(V, C, { enemies: ['EN_slime_slot'], pouch: makePouchV2(Array(10).fill('BAS_shell')) });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      const res = V.dispatch(C, t, { type: 'cashout' });
      const ev = res.events;
      const iEnd = ev.findIndex((e) => e.t === 'cashoutEnd');
      const iTurnEnd = ev.findIndex((e) => e.t === 'turnEnd' && e.side === 'player');
      const iMove = ev.findIndex((e) => e.t === 'enemyMove');
      const iNext = ev.findIndex((e) => e.t === 'turnStart' && e.side === 'player');
      assert.ok(iEnd < iTurnEnd && iTurnEnd < iMove && iMove < iNext, ev.map((e) => e.t).join(','));
      assert.equal(ev[iMove].move, 'chip');
      assert.equal(res.state.player.hp, 69);
      assert.equal(res.state.hand.length, 5);
      assert.equal(res.state.table.length, 0);
      assert.ok(eventsOf(ev, 'coinMoved').filter((e) => e.reason === 'endTurn').length === 4);
    });

    test('통계: cashouts +1, 판 5장 전부 앞면 → allHeads5 +1', () => {
      let s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) });
      for (let i = 0; i < 5; i++) s = tossAs(V, C, s, handInst(s), 'H').state;
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.stats.cashouts, 1);
      assert.equal(res.state.stats.allHeads5, 1);
      assert.equal(res.state.stats.allTails5, 0);
    });

    test('정산 중 적이 죽으면 승리로 즉시 끝난다(남은 payout 생략)', () => {
      let s = startV2(V, C, { enemies: ['EN_slime_slot'] }, (x) => { x.player.heat = 6; });
      for (let i = 0; i < 3; i++) s = tossAs(V, C, s, handInst(s), 'H').state; // 열기 10 → ×3.0, 18씩
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.phase, 'over');
      assert.equal(res.state.outcome, 'victory');
      assert.ok(firstEvent(res.events, 'victory'));
      assert.equal(eventsOf(res.events, 'payout').length, 2, '두 번째 payout 에서 끝');
      assert.deepEqual(checkV2Invariants(res.state), []);
      assertRejected(V.dispatch(C, res.state, { type: 'toss', inst: res.state.hand[0]?.inst ?? 'k1' }), res.state, 'wrongPhase');
    });
  });

  describe('§9.2 cashoutPreview — 실제 정산과 일치', () => {
    test('빈 판 → 0', () => {
      const s = startV2(V, C);
      const p = V.cashoutPreview(C, s);
      assert.deepEqual(p.coins, []);
      assert.deepEqual(p.total, { damage: 0, block: 0, heal: 0 });
      assert.equal(p.lethal, false);
    });

    test('REDESIGN §4.5 예시 턴: 열기 7 · 판 [잽 H, 잽 T, 껍질 H, 포자 H] → 피해 13+6+19=38, 방어 floor(6×2.2)=13, ×2.2', () => {
      const s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'BAS_shell', 'COM_bomb', 'COM_calm']) }, (x) => {
        x.player.heat = 7;
        const mk = (inst, id, f, order) => ({ inst, id, up: { H: 0, T: 0 }, merged: false, temp: false, face: f, heatAdded: 0, bonus: 0, order, target: 'e0' });
        const take = (id) => x.hand.splice(x.hand.findIndex((c) => c.id === id), 1)[0];
        const a = take('BAS_shell'); const b = take('BAS_jab'); const c = take('BAS_jab'); const d = take('COM_bomb');
        x.table = [mk(a.inst, a.id, 'H', 1), mk(b.inst, b.id, 'H', 2), mk(c.inst, c.id, 'T', 3), mk(d.inst, d.id, 'H', 4)];
        x.counters.order = 4;
      });
      const p = assertNotMutated(s, (x) => V.cashoutPreview(C, x));
      assert.equal(p.mult, 220);
      assert.equal(p.heat, 7);
      assert.deepEqual(p.coins.map((c) => c.damage), [0, 13, 6, 19]);
      assert.deepEqual(p.total, { damage: 38, block: 13, heal: 0 });
      assert.equal(p.lethal, false);
    });

    test('속성: 무작위 판 100개에서 미리보기 = 실제 정산(코인별 피해·방어·회복, 배수, 처치 여부)', () => {
      const pool = ['BAS_jab', 'BAS_shell', 'COM_bomb', 'COM_multi', 'COM_weakener', 'RAR_wild', 'COM_hammer', 'COM_aoe', 'COM_heatscale', 'COM_healer', 'COM_ifheat'];
      const pick = seededPicker(20261227);
      for (let n = 0; n < 100; n++) {
        const ids = Array.from({ length: 10 }, () => pick.pick(pool));
        const relics = pick.int(3) === 0 ? ['REL_pre_heat'] : [];
        let s = startV2(V, C, { pouch: makePouchV2(ids), enemies: ['EN_dummy', 'EN_idle'], relics, seed: 1000 + n }, (x) => {
          x.player.heat = pick.int(11);
          x.player.hp = 30 + pick.int(41);
          if (pick.int(2)) x.player.statuses.weak = 1;
          if (pick.int(2)) x.player.statuses.strength = pick.int(3) + 1;
          if (pick.int(2)) x.enemies[0].statuses.vulnerable = 1;
          x.enemies[0].block = pick.int(11);
        });
        const k = pick.int(6);
        for (let i = 0; i < k && s.hand.length; i++) {
          const c = s.hand[pick.int(s.hand.length)];
          const view = C.coinView(c);
          const faces = view.jackpot > 0 ? ['H', 'T', 'J'] : ['H', 'T'];
          const target = pick.int(2) ? 'e0' : 'e1';
          s = tossAs(V, C, s, c.inst, pick.pick(faces), { target }).state;
        }
        const preview = V.cashoutPreview(C, s);
        const res = V.dispatch(C, s, { type: 'cashout' });
        const ev = res.events;
        const iStart = ev.findIndex((e) => e.t === 'cashoutStart');
        if (s.table.length === 0) {
          assert.equal(iStart, -1);
          assert.deepEqual(preview.coins, []);
          continue;
        }
        const iEnd = ev.findIndex((e) => e.t === 'cashoutEnd' || e.t === 'victory');
        const seg = ev.slice(iStart, iEnd < 0 ? undefined : iEnd);
        const actual = s.table.map((c) => ({
          inst: c.inst,
          face: c.face,
          damage: seg.filter((e) => e.t === 'damage' && e.source === 'player' && e.inst === c.inst).reduce((a, e) => a + e.amount, 0),
          block: seg.filter((e) => e.t === 'block' && e.target === 'player' && e.inst === c.inst).reduce((a, e) => a + e.delta, 0),
          heal: seg.filter((e) => e.t === 'heal' && e.inst === c.inst).reduce((a, e) => a + e.amount, 0),
        }));
        assert.deepEqual(preview.coins.map(({ inst, face, damage, block, heal }) => ({ inst, face, damage, block, heal })), actual, `판 #${n}`);
        assert.equal(preview.mult, firstEvent(seg, 'payout').mult, `판 #${n} mult`);
        assert.deepEqual(preview.total, {
          damage: actual.reduce((a, c) => a + c.damage, 0), block: actual.reduce((a, c) => a + c.block, 0), heal: actual.reduce((a, c) => a + c.heal, 0),
        });
        assert.equal(preview.lethal, res.state.outcome === 'victory');
      }
    });
  });
});
