// FX17 — 시작 손패 공격 코인 보장 · flip 선택 연쇄 소프트락 · pending 합법 행동 불변식.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { assertJsonRoundTrip } from '../../helpers/index.js';
import { readFileSync, readdirSync } from 'node:fs';
import { loadV2, makePouchV2, makeV2Setup, checkV2Invariants, fuzzBattle, replay } from '../../helpers/v2.js';

// 실데이터(data/v2) — 고정 픽스처가 아니라 실제 콘텐츠로 검증한다
const DIR = new URL('../../../data/v2/', import.meta.url);
const v2Raw = () => {
  const raw = {};
  for (const n of readdirSync(DIR)) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(new URL(n, DIR), 'utf8'));
  return raw;
};
let V;
let C;
const hasAttack = (list) => (list ?? []).some((e) => (e.op === 'damage' && (e.target ?? 'enemy') !== 'player')
  || (e.op === 'if' && (hasAttack(e.then) || hasAttack(e.else))) || (e.op === 'repeat' && hasAttack(e.effects)));
const isAttack = (coin) => ['H', 'T'].some((f) => hasAttack(C.coinView(coin, {}).faces[f].instant) || hasAttack(C.coinView(coin, {}).faces[f].payout));
const pouchOf = (ids) => makePouchV2(ids);

describe('FX17 · 시작 손패 공격 코인 보장', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw(), { rules: 2 });
  });

  test('방어 코인 12장 + 공격 1장: 첫 손에 공격 코인이 반드시 들어오고 draw 이벤트가 손과 일치', () => {
    const defense = ['BAS_shell', 'BAS_penny'].find((id) => !isAttack({ id, up: { H: 0, T: 0 }, merged: false }));
    assert.ok(defense, '공격 없는 기본 코인이 있어야 한다');
    for (let seed = 1; seed <= 40; seed++) {
      const ids = [...Array(12).fill(defense), 'BAS_jab'];
      const { state, events } = V.createBattle(C, makeV2Setup({ seed, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] }));
      assert.equal(state.hand.length, 5);
      assert.ok(state.hand.some((c) => c.id === 'BAS_jab'), `seed ${seed}: 손에 공격 코인 없음`);
      const drawn = events.filter((e) => e.t === 'draw').map((e) => e.inst);
      assert.deepEqual(drawn, state.hand.map((c) => c.inst), `seed ${seed}: draw 이벤트와 손 불일치`);
      assert.deepEqual(checkV2Invariants(state, { pouchInsts: ids.map((_, i) => `k${i + 1}`) }), []);
    }
  });

  test('더미에 공격 코인이 없으면 그대로(교체 없음)', () => {
    const ids = Array(8).fill('BAS_shell');
    if (isAttack({ id: 'BAS_shell', up: { H: 0, T: 0 }, merged: false })) return;
    const a = V.createBattle(C, makeV2Setup({ seed: 3, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] }));
    const off = V.createContent({ ...v2Raw(), constants: { ...(v2Raw().constants ?? {}), ATTACK_HAND_GUARANTEE: false } });
    const b = V.createBattle(off, makeV2Setup({ seed: 3, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] }));
    assert.deepEqual(a.state.hand, b.state.hand);
  });

  test('결정성·JSON 왕복: 같은 입력 → 같은 손, 직렬화 왕복 뒤 재생도 동일', () => {
    const ids = [...Array(10).fill('BAS_shell'), 'BAS_jab', 'BAS_jab'];
    const mk = () => V.createBattle(C, makeV2Setup({ seed: 77, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] }));
    assert.deepEqual(mk().state, mk().state);
    const s = mk().state;
    assertJsonRoundTrip(s);
    const rt = JSON.parse(JSON.stringify(s));
    const acts = [{ type: 'cashout' }, { type: 'cashout' }];
    assert.deepEqual(replay(V, C, s, acts).state, replay(V, C, rt, acts).state);
  });

  test('퍼저 1,000판: 매 플레이어 턴 시작에 손이 공격 0장이면 뽑을 더미에도 공격이 없다', () => {
    const species = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
    for (let i = 0; i < 1000; i++) {
      const ids = ['BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_jab', 'BAS_penny', 'BAS_jab', 'BAS_shell'];
      const setup = makeV2Setup({ seed: 1000 + i, speciesId: species[i % 6], pouch: pouchOf(ids), enemies: ['EN_slime_slot'] });
      const check = (st, evs) => {
        if (evs && !evs.some((e) => e.t === 'turnStart' && e.side === 'player')) return;
        if (st.phase === 'over' || st.hand.length === 0 || st.pending) return;
        if (st.hand.some((c) => isAttack(c))) return;
        assert.ok(!st.drawPile.some((c) => isAttack(c)), `i=${i}: 손에 공격 없는데 더미에 공격이 있다`);
      };
      fuzzBattle(V, C, setup, i, { maxActions: 40, onStep: (st, _a, evs) => check(st, evs) });
    }
  });
});

describe('FX17 · 저주 자동 토스가 있는 런의 저장/복원 왕복', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw(), { rules: 2 });
  });

  test('도즈 8(시작 저주) 런을 진행하며 매 단계 JSON 왕복 = 원본, 복원본에서 이어도 결과 동일', () => {
    for (const [seed, species] of [[11, 'SP_glim'], [12, 'SP_moog'], [13, 'SP_null']]) {
      let { run } = V.createRun(C, { seed, speciesId: species, dose: 8 });
      assert.ok(run.pouch.cards.some((c) => c.id.startsWith('CUR_')), '시작 저주 코인');
      let autoTosses = 0;
      for (let i = 0; i < 400 && run.screen !== 'over'; i++) {
        const legal = V.legalRunActions(C, run);
        assert.ok(legal.length >= 1, `legalRunActions 비어 있음 screen=${run.screen} pending=${run.pending?.kind}`);
        const battleLegal = legal.filter((a) => a.type === 'battle');
        const tosses = battleLegal.filter((a) => a.action.type === 'toss');
        const action = tosses.length > 0 && i % 3 !== 0 ? tosses[0] : (legal.find((a) => a.type === 'battle' && a.action.type === 'cashout') ?? legal[0]);
        const rt = V.restoreRun(C, V.serializeRun(run));
        assert.deepEqual(JSON.parse(JSON.stringify(rt)), JSON.parse(JSON.stringify(run)), `왕복 불일치 step ${i}`);
        const a = V.dispatchRun(C, run, action);
        const b = V.dispatchRun(C, rt, action);
        assert.deepEqual(JSON.parse(JSON.stringify(b.run)), JSON.parse(JSON.stringify(a.run)), `복원본 이어하기 불일치 step ${i}`);
        autoTosses += (a.battleEvents ?? []).filter((e) => e.t === 'toss' && e.auto).length;
        run = a.run;
      }
      assert.ok(autoTosses > 0, `seed ${seed}: 저주 자동 토스가 한 번도 일어나지 않음`);
    }
  });
});

describe('FX17 · 소프트락: flip 선택 연쇄', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw(), { rules: 2 });
  });

  test('UNC_blink 2장이 서로를 뒤집는 연쇄는 MAX_TRIGGER_DEPTH 에서 끊긴다', () => {
    const ids = ['UNC_blink', 'UNC_blink', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'];
    let { state } = V.createBattle(C, makeV2Setup({ seed: 1, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] }));
    state = structuredClone(state);
    const all = [...state.hand, ...state.drawPile];
    state.hand = [...all.filter((c) => c.id === 'UNC_blink'), ...all.filter((c) => c.id === 'BAS_jab').slice(0, 3)];
    state.drawPile = all.filter((c) => !state.hand.includes(c));
    for (const b of state.hand.filter((c) => c.id === 'UNC_blink')) {
      state = V.dispatch(C, state, { type: 'toss', inst: b.inst }).state;
      let n = 0;
      while (state.pending && n < 100) {
        const legal = V.legalActions(C, state);
        assert.ok(legal.length >= 1, 'pending 인데 합법 행동이 없다');
        state = V.dispatch(C, state, { type: 'choose', index: 0 }).state;
        n++;
      }
      assert.equal(state.pending, null, `blink ${b.inst}: 선택 연쇄가 끝나지 않음`);
      assert.ok(n <= C.constants.MAX_TRIGGER_DEPTH + 1);
    }
  });

  test('모든 battle pending 에서 합법 행동 ≥ 1 (퍼저)', () => {
    for (let i = 0; i < 300; i++) {
      const ids = ['UNC_blink', 'UNC_blink', 'RAR_dealer_glove', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_jab'];
      const setup = makeV2Setup({ seed: 50 + i, pouch: pouchOf(ids), enemies: ['EN_slime_slot'] });
      fuzzBattle(V, C, setup, i, {
        maxActions: 80,
        onStep: (st) => { if (st.pending) assert.ok(V.legalActions(C, st).length >= 1); },
      });
    }
  });
});
