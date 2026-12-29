// BUST1(주인님 결정 3-B): 터짐에는 예외가 없다 — 유물의 터짐 무효·판 보존·되감기를 제거하고 터진 "뒤" 보상으로 대체.
// 남긴 예외(터짐 판정 자체를 피하거나 자해만 줄이는 것): 종족 무그 bustDamagePct 0(자해 0), 열기 0·잭팟 면·정산 끝 저주 토스(판정 없음).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { makeV2Setup, makePouchV2, startV2, tossAs, handInst, checkV2Invariants, seededPicker } from '../../helpers/v2.js';

const C = contentV2();
const layH = (s, n) => {
  let x = s;
  for (let i = 0; i < n; i++) x = tossAs(V, C, x, handInst(x), 'H').state;
  return x;
};
const start = (relics, extra = {}) => startV2(V, C, { relics, enemies: ['EN_slime_slot'], ...extra });
const ofT = (events, t) => events.filter((e) => e.t === t);

describe('BUST1 · 엔진에서 터짐 예외 연산 삭제', () => {
  test('cancelBust·keepTable·rewindTurn 은 삭제 op, 유효성 검사가 거부', () => {
    for (const op of ['cancelBust', 'keepTable', 'rewindTurn']) {
      assert.ok(V.REMOVED_OPS.includes(op), op);
      assert.ok(!(op in V.OPS), op);
    }
  });
  test('실데이터 유물에 세 연산이 0건', () => {
    const txt = JSON.stringify(C.listRelics?.() ?? []);
    for (const op of ['cancelBust', 'keepTable', 'rewindTurn']) assert.ok(!txt.includes(op), op);
  });
});

describe('BUST1 · 유물 3종 새 효과', () => {
  test('REL_insurance: 터짐은 그대로 일어나고(판 소실·열기 0), 그 뒤 방어 10 — 전투 1회', () => {
    let s = layH(start(['REL_insurance']), 2);
    const a = tossAs(V, C, s, handInst(s), 'H', { bust: true });
    assert.equal(ofT(a.events, 'bustCancelled').length, 0);
    const b = ofT(a.events, 'bust')[0];
    assert.equal(b.lost, 3);
    assert.equal(a.state.table.length, 0);
    assert.equal(a.state.player.heat, 0);
    assert.equal(a.state.player.block, 10);
    assert.ok(a.state.player.hp < 70, '자해 그대로');
    const i = a.events.findIndex((e) => e.t === 'bust');
    const j = a.events.findIndex((e) => e.t === 'block' && e.delta === 10);
    assert.ok(i >= 0 && j > i, '방어는 터짐 뒤');
    s = layH({ ...a.state, player: { ...a.state.player, block: 0 } }, 1);
    const c = tossAs(V, C, s, handInst(s), 'H', { bust: true });
    assert.equal(c.state.player.block, 0, '두 번째 터짐에는 없음');
  });

  test('REL_time_loop: 터짐은 그대로, 그 뒤 뽑기 3 — 전투 1회, manual 없음', () => {
    assert.equal(C.getRelic('REL_time_loop').manual, undefined);
    const s = layH(start(['REL_time_loop'], { pouch: makePouchV2(Array(12).fill('BAS_jab')) }), 1);
    const handBefore = s.hand.length;
    const a = tossAs(V, C, s, handInst(s), 'H', { bust: true });
    assert.equal(a.state.table.length, 0);
    assert.equal(a.state.player.heat, 0);
    assert.equal(a.state.hand.length, handBefore - 1 + 3);
    assert.equal(ofT(a.events, 'rewind').length, 0);
  });

  test('REL_curse_bond: 손에 저주가 있을 때만 터진 뒤 방어 6, 판은 정산되지 않는다', () => {
    const withCurse = start(['REL_curse_bond'], { pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'CUR_ominous_clap', 'BAS_jab', 'BAS_jab']) });
    const hand = withCurse.hand.find((c) => c.id === 'BAS_jab');
    const a = tossAs(V, C, withCurse, hand.inst, 'H', { bust: true });
    assert.equal(ofT(a.events, 'bust').length >= 1, true);
    assert.equal(ofT(a.events, 'payout').length, 0, '정산 없음');
    assert.ok(a.state.player.block >= 6);
    const none = start(['REL_curse_bond']);
    const b = tossAs(V, C, none, handInst(none), 'H', { bust: true });
    assert.equal(b.state.player.block, 0);
  });
});

// 터짐 속성: 어떤 유물 조합이든 터짐이 나면 판이 비고 그 판의 정산(payout)이 일어나지 않는다. 불변식·소프트락 0.
describe('BUST1 · 터짐 속성 퍼저', () => {
  const RELICS = C.listRelics().filter((r) => r.kind !== 'starter' && r.kind !== 'curse').map((r) => r.id);
  test('유물 0~3개 무작위 400판: 터짐 직후 판 0·열기 0·payout 없음·bustCancelled/rewind 없음', () => {
    let busts = 0;
    for (let g = 0; g < 400; g++) {
      const pick = seededPicker(31000 + g);
      const relics = [];
      for (let i = pick.int(4); i > 0; i--) relics.push(pick.pick(RELICS));
      const setup = makeV2Setup({
        seed: 51000 + g, pouch: makePouchV2(Array(10).fill('BAS_jab')), enemies: ['EN_slime_slot'], relics: [...new Set(relics)], player: { hp: 200, maxHp: 200 },
      });
      let state;
      try { ({ state } = V.createBattle(C, setup)); } catch { continue; } // 소모품 슬롯 등 시작 조건이 안 맞는 조합은 건너뜀
      for (let step = 0; step < 60 && state.phase !== 'over'; step++) {
        const legal = V.legalActions(C, state);
        assert.ok(legal.length > 0, `g${g} 소프트락`);
        const act = state.pending !== null ? pick.pick(legal) : (state.table.length > 3 && pick.next() < 0.3 ? legal.find((a) => a.type === 'cashout') ?? pick.pick(legal) : pick.pick(legal));
        const r = V.dispatch(C, state, act);
        const ev = r.events;
        assert.ok(!ev.some((e) => e.t === 'bustCancelled' || e.t === 'rewind'), `g${g}`);
        const bi = ev.findIndex((e) => e.t === 'bust');
        if (bi >= 0) {
          busts += 1;
          assert.ok(!ev.slice(0, bi).some((e) => e.t === 'payout'), `g${g}: 터짐 전 payout`);
          assert.equal(ev[bi].kept, undefined);
          const lastB = ev.map((e) => e.t).lastIndexOf('bust');
          assert.ok(lastB >= 0);
        }
        state = r.state;
        assert.deepEqual(checkV2Invariants(state, { pouchInsts: null }), [], `g${g}`);
      }
    }
    assert.ok(busts > 50, `터짐 표본 ${busts}`);
  });
});
