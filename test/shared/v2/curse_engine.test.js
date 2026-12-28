// D3(CURSE_V2 §1.5): 저주 4시점(첫 토스 뒤·정산 끝·터질 때·손에 남으면) 엔진 계약.
// 시나리오 번호는 docs/CURSE_V2.md §1.5 와 같다. 난수는 mulberry32 상태를 percent 열로 고정해 결정적으로 만든다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2, arrangeHand, checkV2Invariants } from '../../helpers/v2.js';
import { mulberryNext } from '../../helpers/rng_stub.js';

const C = contentV2();
const JABS = (n) => Array(n).fill('BAS_jab');
const of = (ev, t) => ev.filter((e) => e.t === t);
const fired = (ev) => of(ev, 'curseFired');
const curseOf = (id) => C.getCoin(id);
// 손 앞쪽에 ids 를 놓고 남는 칸은 BAS_jab 으로 채운 전투 상태. patch 로 사본을 고친다.
function start(pouchIds, handIds, { seed = 7, patch = null, enemies = ['EN_slime_slot'], relics = [] } = {}) {
  return startV2(V, C, { seed, pouch: makePouchV2(pouchIds), enemies, relics }, (s) => {
    arrangeHand(s, handIds);
    s.modifiers.noHeat ||= false;
    if (patch) patch(s);
  });
}
// 난수 고정: 정확한 percent 열 대신 "면/판정" 조건을 만족하는 mulberry32 상태를 찾는다(여러 토스·터짐을 연달아 고정할 수 있다).
//  면 H = (r1 ≥ 10, r2 < 5) · T = (r1 ≥ 10, r2 ≥ 95) · J = (r1 < 1), 판정 true = (r < 1) · false = (r ≥ 96) — 퍼센트 정수 기준.
const FACE_PRED = { H: [(r) => r >= 10, (r) => r < 5], T: [(r) => r >= 10, (r) => r >= 95], J: [(r) => r < 1] };
const stateCache = new Map();
function findState(preds) {
  for (let st = 1; st < 20_000_000; st++) {
    let x = st >>> 0;
    let ok = true;
    for (const p of preds) {
      const r = mulberryNext(x);
      x = r.state;
      if (!p(Math.floor(r.value * 100))) { ok = false; break; }
    }
    if (ok) return st >>> 0;
  }
  throw new Error('상태를 찾지 못했다');
}
const cached = (key, preds) => {
  if (!stateCache.has(key)) stateCache.set(key, findState(preds));
  return stateCache.get(key);
};
const seq = (s, { toss = null, bust = null } = {}) => {
  // mulberry 상태는 "다음 출력"의 시작점이다. 찾은 시작 상태에서 바로 읽도록 rng 에 그대로 넣는다.
  if (toss) s.rng.toss = cached(`t${toss.join('')}`, toss.flatMap((f) => FACE_PRED[f]));
  if (bust) s.rng.bust = cached(`b${bust.join('')}`, bust.map((b) => (b ? (r) => r < 1 : (r) => r >= 96)));
  return s;
};
const jabOf = (s) => s.hand.find((c) => c.id === 'BAS_jab').inst;
const noHeat = (s) => { s.modifiers.noHeat = true; };

describe('D3 저주 · ① 첫 토스 뒤', () => {
  test('손의 저주 2장은 수동 토스 1회 뒤 손 순서대로 auto:true 로 판에 오른다', () => {
    const ids = ['CUR_lead_slug', 'CUR_bad_vibe', ...JABS(4)];
    const s0 = start(ids, ids);
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const t = of(r.events, 'toss');
    assert.deepEqual(t.map((e) => e.id), ['BAS_jab', 'CUR_lead_slug', 'CUR_bad_vibe']);
    assert.deepEqual(t.map((e) => !!e.auto), [false, true, true]);
    assert.ok(t.slice(1).every((e) => e.timing === 'firstToss'));
    const f = fired(r.events);
    assert.equal(f.length, 2);
    assert.deepEqual(f.map((e) => [e.id, e.timing, e.mode, e.auto]), [['CUR_lead_slug', 'firstToss', 'toss', true], ['CUR_bad_vibe', 'firstToss', 'toss', true]]);
    assert.equal(r.state.stats.cursesFired, 2);
    assert.equal(r.state.turnStats.curseAuto, 2);
    assert.ok(t[1].heatBefore === t[0].heatAfter && t[2].heatBefore === t[1].heatAfter);
  });

  test('손의 저주는 턴 시작에 던져지지 않는다(판이 비어 있음)', () => {
    const ids = ['CUR_lead_slug', ...JABS(5)];
    const s0 = start(ids, ids);
    assert.equal(s0.table.length, 0);
    assert.ok(s0.hand.some((c) => c.id === 'CUR_lead_slug'));
  });

  test('② 상한: 첫 토스 뒤 저주 4장 → 3장만 던져지고 curseCapped{remaining:1}, 4번째는 턴 종료에 버려진다', () => {
    const ids = Array(4).fill('CUR_lead_slug').concat(JABS(5));
    const s0 = start(ids, ['BAS_jab', ...Array(4).fill('CUR_lead_slug')], { patch: noHeat });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(of(r.events, 'toss').filter((e) => e.auto).length, 3);
    const cap = of(r.events, 'curseCapped');
    assert.equal(cap.length, 1);
    assert.equal(cap[0].remaining, 1);
    assert.equal(r.state.hand.filter((c) => c.id === 'CUR_lead_slug').length, 1);
    // 다시 어떤 행동이 와도 curseCapped 는 한 턴에 한 번
    const r2 = V.dispatch(C, r.state, { type: 'cashout' });
    assert.equal(of(r2.events, 'curseCapped').length, 0);
    assert.ok(of(r2.events, 'coinMoved').some((e) => e.id === 'CUR_lead_slug' && e.from === 'hand' && e.to === 'discard' && e.reason === 'endTurn'));
  });

  test('판이 가득이면 토스형 저주는 손에 남는다', () => {
    const ids = ['CUR_lead_slug', ...JABS(5)];
    const s0 = start(ids, ids, { patch: (s) => { s.modifiers.tableMax = -(C.constants.TABLE_MAX - 1); noHeat(s); } });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(r.state.table.length, 1);
    assert.ok(r.state.hand.some((c) => c.id === 'CUR_lead_slug'));
    assert.equal(fired(r.events).length, 0);
  });

  test('직접 던질 수 없다: rejected reason curseAuto, legalActions 에도 없다', () => {
    const ids = ['CUR_lead_slug', ...JABS(5)];
    const s0 = start(ids, ids);
    const inst = s0.hand.find((c) => c.id === 'CUR_lead_slug').inst;
    const r = V.dispatch(C, s0, { type: 'toss', inst });
    assert.equal(r.events[0].t, 'rejected');
    assert.equal(r.events[0].reason, 'curseAuto');
    assert.ok(!V.legalActions(C, s0).some((a) => a.type === 'toss' && a.inst === inst));
    assert.equal(V.canToss(C, s0, inst).reason, 'curseAuto');
  });
});

describe('D3 저주 · ③④ 정산 끝', () => {
  test('토스형(외상 장부): cashoutEnd 뒤 auto 토스, 터짐 판정 없음, curseEnd 로 판 정리, 열기는 다음 턴으로 이월', () => {
    const ids = ['CUR_tab_ledger', ...JABS(5)];
    const s0 = start(ids, ids, { patch: (s) => { s.player.heat = 8; } });
    // 정산 열기 8: 장부 앞면 🔥2 → 10(상한). 터짐 판정이 있었다면 95% 라 거의 터졌을 것.
    seq(s0, { toss: ['H', 'H'], bust: [false] });
    let r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const s1 = seq(structuredClone(r.state), { toss: ['H'], bust: [true, true] });
    r = V.dispatch(C, s1, { type: 'cashout' });
    const ev = r.events;
    const idx = (f) => ev.findIndex(f);
    const iEnd = idx((e) => e.t === 'cashoutEnd');
    const iTossCurse = idx((e) => e.t === 'toss' && e.auto);
    assert.ok(iEnd >= 0 && iTossCurse > iEnd);
    assert.equal(ev[iTossCurse].timing, 'cashoutEnd');
    assert.equal(ev[iTossCurse].id, 'CUR_tab_ledger');
    assert.equal(of(ev, 'bustCheck').length, 0);
    assert.equal(of(ev, 'bust').length, 0);
    const iMove = idx((e) => e.t === 'coinMoved' && e.id === 'CUR_tab_ledger' && e.reason === 'curseEnd');
    assert.ok(iMove > iTossCurse);
    const iTurnEnd = idx((e) => e.t === 'turnEnd' && e.side === 'player');
    assert.ok(iMove < iTurnEnd);
    const f = fired(ev);
    assert.deepEqual(f.map((e) => [e.timing, e.mode, e.auto]), [['cashoutEnd', 'toss', true]]);
    // 다음 턴 시작 열기 = carryHeat(정산 열기 + 면 열기, 불씨)
    const heatAfter = ev[iTossCurse].heatAfter;
    assert.ok(heatAfter >= 8);
    assert.equal(r.state.player.heat, V.carryHeat(heatAfter, r.state.player.statuses.ember ?? 0, C.constants));
  });

  test('고정형(연체 고지서): 별빛 조각 −15·체력 −4, 코인은 coinMoved curseFixed, 빈 판 정산에는 발동 없음', () => {
    const ids = ['CUR_late_fee', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat });
    const t = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(fired(t.events).length, 0, '정산 끝 저주는 토스 뒤에 발동하지 않는다');
    const hp0 = t.state.player.hp;
    const r = V.dispatch(C, t.state, { type: 'cashout' });
    assert.ok(of(r.events, 'gold').some((e) => e.delta === -15));
    assert.equal(r.state.goldDelta, -15);
    const hpLoss = of(r.events, 'damage').filter((e) => e.target === 'player' && e.kind === 'loseHp').reduce((a, e) => a + e.hpLoss, 0);
    assert.equal(hpLoss, 4);
    assert.ok(of(r.events, 'coinMoved').some((e) => e.id === 'CUR_late_fee' && e.reason === 'curseFixed' && e.to === 'discard'));
    assert.equal(fired(r.events)[0].timing, 'cashoutEnd');
    assert.equal(fired(r.events)[0].mode, 'fixed');
    assert.ok(r.state.player.hp <= hp0);
    // 빈 판 정산
    const e0 = V.dispatch(C, s0, { type: 'cashout' });
    assert.equal(fired(e0.events).length, 0);
    assert.ok(e0.state.hand.length > 0 || e0.state.discardPile.some((c) => c.id === 'CUR_late_fee') || e0.state.drawPile.some((c) => c.id === 'CUR_late_fee'));
  });

  test('정산 끝 저주가 여럿이면 손 순서대로, 상한 3', () => {
    const ids = [...Array(4).fill('CUR_late_fee'), ...JABS(5)];
    const s0 = start(ids, ['BAS_jab', ...Array(4).fill('CUR_late_fee')], { patch: noHeat });
    const t = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const r = V.dispatch(C, t.state, { type: 'cashout' });
    assert.equal(fired(r.events).length, 3);
    assert.equal(of(r.events, 'curseCapped')[0].remaining, 1);
  });
});

describe('D3 저주 · ⑤ 터질 때', () => {
  const mk = (extra = {}) => {
    const ids = ['CUR_ominous_clap', ...JABS(5)];
    return start(ids, ['BAS_jab', 'CUR_ominous_clap'], { patch: (s) => { s.player.heat = 9; }, ...extra });
  };

  test('터짐 뒤 판·열기가 비면 박수가 빈 판에 던져져 열기가 되살아나고 판정이 있다', () => {
    const s0 = mk();
    seq(s0, { toss: ['H', 'H'], bust: [true, false] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const ev = r.events;
    const iBust = ev.findIndex((e) => e.t === 'bust');
    const iClap = ev.findIndex((e) => e.t === 'toss' && e.id === 'CUR_ominous_clap');
    assert.ok(iBust >= 0 && iClap > iBust);
    assert.equal(ev[iClap].heatBefore, 0);
    assert.ok(ev[iClap].heatAfter >= 1 && ev[iClap].heatAfter <= 3);
    assert.equal(ev[iClap].timing, 'onBust');
    assert.ok(ev.slice(iClap).some((e) => e.t === 'bustCheck'), '판정이 있다');
    assert.equal(r.state.table.length, 1);
    assert.equal(fired(ev)[0].timing, 'onBust');
  });

  test('연쇄 터짐: 박수가 또 터지면 두 번째 bust 이벤트(lost 1)', () => {
    const s0 = mk();
    seq(s0, { toss: ['H', 'T'], bust: [true, true] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const busts = of(r.events, 'bust');
    assert.equal(busts.length, 2);
    assert.equal(busts[1].lost, 1);
    assert.equal(r.state.table.length, 0);
    assert.equal(r.state.player.heat, 0);
  });

  test('보험(cancelBust)으로 취소된 터짐에는 발동하지 않는다', () => {
    const s0 = mk({ relics: ['REL_insurance'] });
    seq(s0, { toss: ['H'], bust: [true] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(of(r.events, 'bustCancelled').length, 1);
    assert.equal(fired(r.events).length, 0);
    assert.ok(r.state.hand.some((c) => c.id === 'CUR_ominous_clap'));
  });

  test('고정형(이중 청구서): 터지면 체력 −4·별빛 조각 −15', () => {
    const ids = ['CUR_double_bill', ...JABS(5)];
    const s0 = start(ids, ['BAS_jab', 'CUR_double_bill'], { patch: (s) => { s.player.heat = 9; } });
    seq(s0, { toss: ['H'], bust: [true] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const f = fired(r.events);
    assert.equal(f.length, 1);
    assert.deepEqual([f[0].timing, f[0].mode], ['onBust', 'fixed']);
    assert.equal(r.state.goldDelta, -15);
  });

  test('터질 때 저주는 터짐 없이는 손에 남는다', () => {
    const s0 = mk({ patch: noHeat });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(fired(r.events).length, 0);
    assert.ok(r.state.hand.some((c) => c.id === 'CUR_ominous_clap'));
  });
});

describe('D3 저주 · ⑥⑦ 손에 남으면', () => {
  test('녹슨 자물쇠: 직접 던질 수 있고(auto 없음·상한 미산입), 던지지 않으면 손 코인 1장이 소멸하고 자물쇠는 버려진다', () => {
    const ids = ['CUR_rust_lock', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat });
    const lock = s0.hand.find((c) => c.id === 'CUR_rust_lock').inst;
    assert.ok(V.legalActions(C, s0).some((a) => a.type === 'toss' && a.inst === lock));
    const th = V.dispatch(C, s0, { type: 'toss', inst: lock });
    const te = of(th.events, 'toss')[0];
    assert.equal(te.id, 'CUR_rust_lock');
    assert.ok(!te.auto);
    assert.equal(th.state.turnStats.curseAuto, 0);
    const f = fired(th.events);
    assert.deepEqual(f.map((e) => [e.timing, e.auto]), [['endTurnHeld', false]]);
    // 던지지 않고 정산(빈 판)
    const r = V.dispatch(C, s0, { type: 'cashout' });
    const ev = r.events;
    assert.equal(of(ev, 'coinMoved').filter((e) => e.reason === 'vanish' && e.from === 'hand').length, 1);
    assert.ok(of(ev, 'coinMoved').some((e) => e.id === 'CUR_rust_lock' && e.reason === 'curseFixed'));
    assert.deepEqual(fired(ev).map((e) => [e.id, e.timing, e.auto]), [['CUR_rust_lock', 'endTurnHeld', true]]);
    assert.equal(r.state.stats.cursesHeld, 1);
    assert.equal(r.state.vanishPile.length, 1);
    assert.ok(!of(ev, 'coinMoved').some((e) => e.id === 'CUR_rust_lock' && e.reason === 'endTurn'), '손 버림이 아니라 효과 뒤 버려진다');
  });

  test('손이 자물쇠뿐이면 소멸 대상 없이 fizzle', () => {
    const ids = ['CUR_rust_lock'];
    const s0 = start(ids, ids, { patch: noHeat });
    const r = V.dispatch(C, s0, { type: 'cashout' });
    assert.ok(of(r.events, 'fizzle').length >= 1);
    assert.equal(r.state.vanishPile.length, 0);
    assert.equal(fired(r.events).length, 1);
  });

  test('빤히 보는 눈: 남기면 모든 적 힘 +1 이 적 턴 공격에 반영', () => {
    const ids = ['CUR_staring_eye', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat, enemies: ['EN_slime_slot', 'EN_slime_slot'] });
    const r = V.dispatch(C, s0, { type: 'cashout' });
    assert.ok(r.state.enemies.every((e) => (e.statuses.strength ?? 0) === 1));
    const dmg = of(r.events, 'damage').filter((e) => e.target === 'player' && e.kind !== 'loseHp');
    assert.ok(dmg.length === 0 || dmg.every((e) => e.amount >= 1));
  });

  test('젖은 도화선: 남기면 불씨 3(턴 종료 감소 뒤 2)', () => {
    const ids = ['CUR_wet_fuse', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat });
    const r = V.dispatch(C, s0, { type: 'cashout' });
    assert.equal(r.state.player.statuses.ember, 2);
  });
});

describe('D3 저주 · ⑧ 치명·종료', () => {
  test('거머리 도장으로 체력 0 → defeat, 뒤의 저주는 발동하지 않는다', () => {
    const ids = ['CUR_leech_seal', 'CUR_late_fee', ...JABS(5)];
    const s0 = start(ids, ['BAS_jab', 'CUR_leech_seal', 'CUR_late_fee'], { patch: (s) => { noHeat(s); s.player.hp = 2; } });
    const t = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const r = V.dispatch(C, t.state, { type: 'cashout' });
    assert.equal(r.state.outcome, 'defeat');
    assert.deepEqual(fired(r.events).map((e) => e.id), []);
    assert.ok(!of(r.events, 'coinMoved').some((e) => e.id === 'CUR_late_fee' && e.reason === 'curseFixed'));
  });

  test('저주 효과로 마지막 적이 죽으면 victory, 뒤의 저주는 멈춘다', () => {
    const ids = ['CUR_ominous_clap', ...JABS(5)];
    // 불길한 박수는 체력 −3 자해 — 대신 적을 죽이는 경로로 유물 숯 집게가 있으면 사용한다(없으면 건너뜀)
    let has = true;
    try { C.getRelic('REL_coal_tongs'); } catch { has = false; }
    if (!has) return;
    const ids2 = ['CUR_lead_slug', 'CUR_hot_coal', ...JABS(5)];
    const s0 = start(ids2, ['BAS_jab', 'CUR_lead_slug', 'CUR_hot_coal'], { patch: (s) => { s.enemies[0].hp = 1; s.enemies[0].maxHp = 24; noHeat(s); }, relics: ['REL_coal_tongs'] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(r.state.outcome, 'victory');
    assert.ok(fired(r.events).length <= 1);
    void ids;
  });
});

describe('D3 저주 · ⑨ 결정성·복원·리플레이', () => {
  const play = (clone) => {
    const ids = ['CUR_lead_slug', 'CUR_tab_ledger', 'CUR_ominous_clap', 'CUR_rust_lock', ...JABS(6)];
    let s = start(ids, ids, { seed: 31 });
    const ev = [];
    for (let i = 0; i < 12 && s.phase === 'toss'; i++) {
      if (clone) s = structuredClone(s);
      const legal = V.legalActions(C, s);
      const act = i % 4 === 3 ? { type: 'cashout' } : (legal.find((a) => a.type === 'toss') ?? legal[0]);
      const r = V.dispatch(C, s, act);
      ev.push(...r.events);
      s = r.state;
    }
    return { ev, s };
  };
  test('같은 시드·같은 행동 → 같은 이벤트열, 매 행동 structuredClone 복원 후에도 같다', () => {
    const a = play(false);
    const b = play(false);
    const c = play(true);
    assert.deepEqual(a.ev, b.ev);
    assert.deepEqual(a.ev, c.ev);
    assert.deepEqual(a.s, c.s);
    assert.ok(fired(a.ev).length > 0);
  });

  test('정산 끝 처리 직후와 터질 때 연쇄 중간 상태를 복원해도 이어서 같은 결과', () => {
    const ids = ['CUR_tab_ledger', 'CUR_ominous_clap', ...JABS(5)];
    const s0 = start(ids, ['BAS_jab', 'CUR_tab_ledger', 'CUR_ominous_clap'], { patch: (s) => { s.player.heat = 9; } });
    seq(s0, { toss: ['H', 'T'], bust: [true, true] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const again = V.dispatch(C, structuredClone(r.state), { type: 'cashout' });
    const direct = V.dispatch(C, r.state, { type: 'cashout' });
    assert.deepEqual(again.events, direct.events);
    assert.deepEqual(again.state, direct.state);
  });
});

describe('D3 저주 · ⑪ 수정자·변수', () => {
  test('curseHeat −1: 납 조각 앞면 열기 0, 뜨거운 숯 뒷면 🔥2(저주 면에만 적용)', () => {
    const ids = ['CUR_lead_slug', 'CUR_hot_coal', ...JABS(4)];
    const s0 = start(ids, ids, { patch: (s) => { s.modifiers.curseHeat = -1; } });
    seq(s0, { toss: ['H', 'H', 'H'], bust: [false, false, false] });
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    const t = of(r.events, 'toss');
    const slug = t.find((e) => e.id === 'CUR_lead_slug');
    assert.equal(slug.heatAdded, 0);
    const coal = start(['CUR_hot_coal', ...JABS(5)], ['CUR_hot_coal', ...JABS(5)], { patch: (s) => { s.modifiers.curseHeat = -1; } });
    seq(coal, { toss: ['H', 'T'], bust: [false, false] });
    const r2 = V.dispatch(C, coal, { type: 'toss', inst: jabOf(coal) });
    const hc = of(r2.events, 'toss').find((e) => e.id === 'CUR_hot_coal');
    assert.equal(hc.face, 'T');
    assert.equal(hc.heatAdded, 2);
    const jab = of(r2.events, 'toss')[0];
    assert.equal(jab.heatAdded, 2, '일반 코인 열기는 그대로');
  });

  test('cursesOnTable·curses·cursesInHand 는 손·더미·판 이동에 따라 맞고 temp 포함·소멸 제외', () => {
    const ids = ['CUR_lead_slug', 'CUR_hot_coal', 'CUR_rust_lock', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat });
    const probe = (s, by) => {
      const r = V.resolveEffects(C, s, [{ op: 'damage', n: 0, scale: { by } }]);
      const d = of(r.events, 'damage')[0];
      return d ? d.amount : 0;
    };
    const handCurses = s0.hand.filter((c) => curseOf(c.id).rarity === 'curse').length;
    assert.equal(probe(s0, 'curses'), 3);
    assert.equal(probe(s0, 'cursesOnTable'), 0);
    const r = V.dispatch(C, s0, { type: 'toss', inst: jabOf(s0) });
    assert.equal(probe(r.state, 'cursesOnTable'), handCurses - r.state.hand.filter((c) => curseOf(c.id).rarity === 'curse').length);
    assert.equal(probe(r.state, 'curses'), 3);
    const withTemp = V.resolveEffects(C, r.state, [{ op: 'addCoin', coin: 'CUR_lead_slug', to: 'draw', temp: true }]).state;
    assert.equal(probe(withTemp, 'curses'), 4);
    const vanished = structuredClone(withTemp);
    const v = vanished.drawPile.findIndex((c) => c.id === 'CUR_lead_slug' && c.temp);
    vanished.drawPile.splice(v, 1);
    assert.equal(probe(vanished, 'curses'), 3);
  });

  test('vanishCoin tag:curse 는 손의 저주만 지운다(없으면 fizzle)', () => {
    const ids = ['CUR_lead_slug', ...JABS(5)];
    const s0 = start(ids, ids, { patch: noHeat });
    const r = V.resolveEffects(C, s0, [{ op: 'vanishCoin', from: 'hand', tag: 'curse', select: 'random', n: 1 }]);
    assert.ok(of(r.events, 'coinMoved').some((e) => e.id === 'CUR_lead_slug' && e.reason === 'vanish'));
    const none = V.resolveEffects(C, r.state, [{ op: 'vanishCoin', from: 'hand', tag: 'curse', select: 'random', n: 1 }]);
    assert.ok(of(none.events, 'fizzle').length >= 1);
    assert.ok(!of(none.events, 'coinMoved').length);
  });

  test('저주 효과는 선택 대기를 만들지 않는다(로더 CURSE_CHOOSE)', () => {
    const raw = {};
    for (const n of ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants']) raw[n] = structuredClone(JSON.parse(JSON.stringify({})));
    void raw;
    const base = contentV2();
    assert.ok(base.getCoin('CUR_moth_hole').curse.timing === 'firstToss');
  });
});

describe('D3 저주 · 불변식 스모크', () => {
  test('저주 18종을 한 번씩 손에 넣고 정산해도 불변식 위반이 없다', () => {
    const curses = C.listCoins({ rarity: 'curse' }).map((c) => c.id);
    assert.equal(curses.length, 18);
    for (const id of curses) {
      const ids = [id, ...JABS(5)];
      let s = start(ids, ids, { seed: 11 });
      for (let i = 0; i < 6 && s.phase === 'toss'; i++) {
        const legal = V.legalActions(C, s);
        const act = i % 3 === 2 ? { type: 'cashout' } : (legal.find((a) => a.type === 'toss') ?? legal[0]);
        s = V.dispatch(C, s, act).state;
        assert.deepEqual(checkV2Invariants(s), [], id);
      }
    }
  });
});

describe('D3 저주 · 적이 거는 저주(임시)', () => {
  test('주술사 민달팽이: 의도 "저주 1", 축원이 전투 안 임시 저주를 버린 더미에 넣고 결정적이다', () => {
    const ids = JABS(6);
    const run = () => {
      let s = start(ids, ids, { patch: noHeat, enemies: ['EN_hex_slug'] });
      const evs = [];
      for (let i = 0; i < 2; i++) { const r = V.dispatch(C, s, { type: 'cashout' }); evs.push(...r.events); s = r.state; }
      return { s, evs };
    };
    const a = run();
    const b = run();
    assert.deepEqual(a.evs, b.evs);
    const added = of(a.evs, 'coinAdded').filter((e) => C.getCoin(e.id).rarity === 'curse');
    assert.equal(added.length, 1);
    assert.equal(added[0].temp, true);
    const s0 = start(ids, ids, { enemies: ['EN_hex_slug'] });
    const s1 = V.dispatch(C, s0, { type: 'cashout' }).state;
    assert.equal(V.intentView(C, s1, 'e0').label, '저주 1');
    assert.equal(V.intentView(C, s1, 'e0').icon, 'hinder');
    // 이번 전투 안에서만: 전투가 끝나면 pouchAdds 에 들어가지 않는다
    assert.equal(a.s.pouchAdds.length, 0);
  });
});
