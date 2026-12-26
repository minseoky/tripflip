// enemyai.js — 적 의도 선택·단계 전환·의도 분류 (계약 §7, RULES §10, §20 #18·#19)
// 대상은 실제 data/enemies.json·bosses.json 의 AI 정의. 기대 행동열은 데이터를 보고 손으로 적었다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initAiState, chooseMove, advancePhase, currentPhase, classifyMove,
} from '../../src/shared/enemyai.js';
import { loadRealRaw, hasRealContent, scriptedRng, assertNotMutated, assertJsonRoundTrip } from '../helpers/index.js';

const HAS = hasRealContent();
const RAW = HAS ? loadRealRaw() : null;
const ALL = HAS ? [...RAW.enemies.enemies, ...RAW.bosses.bosses] : [];
const BY_ID = Object.fromEntries(ALL.map((e) => [e.id, e]));
const skip = HAS ? false : 'data/*.json 없음';

function E(id) {
  const e = BY_ID[id];
  if (!e) throw new Error(`데이터에 없는 적: ${id}`);
  return e;
}

// 테스트용 술어: battle 의 적 문맥 battleVar 를 흉내 낸 고정 변수표로 {var,op,value} 평가.
function pred(vars = {}) {
  const cmp = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b, '>=': (a, b) => a >= b, '>': (a, b) => a > b, '!=': (a, b) => a !== b };
  const ev = (c) => {
    if (c.all) return c.all.every(ev);
    if (c.any) return c.any.some(ev);
    if (c.not) return !ev(c.not);
    return cmp[c.op](vars[c.var] ?? 0, c.value);
  };
  return ev;
}
const never = () => false;

// ai 를 같은 술어로 n 번 선택해 move 열을 돌려준다(sequence/phased 는 rng 를 쓰지 않으므로 빈 scriptedRng).
function runMoves(ai, n, { state = initAiState(ai), predicate = never } = {}) {
  const out = [];
  let s = state;
  for (let k = 0; k < n; k++) {
    const r = chooseMove(ai, s, scriptedRng([]), predicate);
    out.push(r.move);
    s = r.aiState;
  }
  return { moves: out, state: s };
}

// ───────────────────────── initAiState ─────────────────────────
test('계약 §7 initAiState: sequence → {i:null}', { skip }, () => {
  assert.deepEqual(initAiState(E('EN_slime_slot').ai), { i: null });
});
test('계약 §7 initAiState: weighted → {hist:[]}', { skip }, () => {
  assert.deepEqual(initAiState(E('EN_cap_dancer').ai), { hist: [] });
});
test('계약 §7 initAiState: phased → {phase:0, sub: 첫 단계 init}', { skip }, () => {
  assert.deepEqual(initAiState(E('BOSS_slime_croupier').ai), { phase: 0, sub: { i: null } });
});
test('계약 §7 initAiState: reactive(sequence fallback) → {sub:{i:null}}', { skip }, () => {
  assert.deepEqual(initAiState(E('EL_slot_golem').ai), { sub: { i: null } });
});
test('계약 §7 initAiState: reactive(phased fallback, 하우스) → {sub:{phase:0, sub:{i:null}}}', { skip }, () => {
  const s = initAiState(E('BOSS_the_house').ai);
  assert.deepEqual(s, { sub: { phase: 0, sub: { i: null } } });
  assertJsonRoundTrip(s);
});

// ───────────────────────── sequence ─────────────────────────
test('RULES §10.2 sequence: 슬라임 슬롯 pull → set → pull(loop), aiState.i 갱신', { skip }, () => {
  const ai = E('EN_slime_slot').ai;
  const r1 = chooseMove(ai, initAiState(ai), scriptedRng([]), never);
  assert.equal(r1.move, 'pull');
  assert.deepEqual(r1.aiState, { i: 0 });
  const r2 = chooseMove(ai, r1.aiState, scriptedRng([]), never);
  assert.equal(r2.move, 'set');
  assert.deepEqual(r2.aiState, { i: 1 });
  const r3 = chooseMove(ai, r2.aiState, scriptedRng([]), never);
  assert.equal(r3.move, 'pull');
  assert.deepEqual(r3.aiState, { i: 0 });
});

test('RULES §10.2 sequence startIndex: 성가대 지휘자 B 는 chord 부터', { skip }, () => {
  assert.deepEqual(runMoves(E('EL_choir_master_b').ai, 3).moves, ['chord', 'baton', 'chord']);
});

test('RULES §10.2 sequence loop:false → 마지막 행동에 머문다', () => {
  const ai = { type: 'sequence', moves: ['a', 'b'], loop: false };
  const { moves, state } = runMoves(ai, 4);
  assert.deepEqual(moves, ['a', 'b', 'b', 'b']);
  assert.deepEqual(state, { i: 1 });
});

test('계약 §7 chooseMove: aiState 입력을 바꾸지 않는다', { skip }, () => {
  const ai = E('EN_bell_golem').ai;
  assertNotMutated({ i: 2 }, (s) => chooseMove(ai, s, scriptedRng([]), never));
});

// 실제 데이터의 모든 sequence AI(빈 moves 인 다개체 대표 제외): 두 바퀴 = moves[(start+k) % len]
for (const e of ALL.filter((x) => x.ai.type === 'sequence' && x.ai.moves.length > 0)) {
  test(`RULES §10.2 sequence 실데이터 ${e.id}: 두 바퀴 순서·rng 0회·move 존재`, () => {
    const { moves: seq, startIndex = 0 } = e.ai;
    const n = seq.length * 2;
    const want = Array.from({ length: n }, (_, k) => seq[(startIndex + k) % seq.length]);
    const got = runMoves(e.ai, n).moves;
    assert.deepEqual(got, want);
    for (const m of got) assert.ok(e.moves[m], `${m} 이 moves 에 없음`);
  });
}

// ───────────────────────── weighted ─────────────────────────
// 춤추는 버섯갓: tap w3 maxRepeat2, step w2 maxRepeat1. r = next×5, 누적 tap [0,3) step [3,5)
test('RULES §10.2 weighted: 춤추는 갓 next 0.59 → tap(2.95<3), hist [tap], rng 1회', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  const rng = scriptedRng([0.59]);
  const r = chooseMove(ai, initAiState(ai), rng, never);
  assert.equal(r.move, 'tap');
  assert.deepEqual(r.aiState, { hist: ['tap'] });
  assert.equal(rng.getState(), 1);
});

test('RULES §10.2 weighted: next 0.61 → step(3.05 ≥ 3)', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  assert.equal(chooseMove(ai, { hist: [] }, scriptedRng([0.61]), never).move, 'step');
});

test('RULES §10.2 weighted maxRepeat: hist [tap,tap] → tap 제외, 후보 step 뿐(next 0 이어도 step, 1회 소비)', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  const rng = scriptedRng([0]);
  const r = chooseMove(ai, { hist: ['tap', 'tap'] }, rng, never);
  assert.equal(r.move, 'step');
  assert.deepEqual(r.aiState, { hist: ['tap', 'step'] });
  assert.equal(rng.getState(), 1);
});

test('RULES §10.2 weighted maxRepeat 1: hist [step] → step 제외(next 0.99 여도 tap)', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  const r = chooseMove(ai, { hist: ['step'] }, scriptedRng([0.99]), never);
  assert.equal(r.move, 'tap');
  assert.deepEqual(r.aiState, { hist: ['step', 'tap'] });
});

test('RULES §10.2 weighted: hist [tap] 은 1회뿐이라 tap 후보 유지 → hist [tap,tap]', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  const r = chooseMove(ai, { hist: ['tap'] }, scriptedRng([0.5]), never);
  assert.equal(r.move, 'tap');
  assert.deepEqual(r.aiState, { hist: ['tap', 'tap'] });
});

test('RULES §10.2 weighted: hist [step,tap] → 제외 없음, next 0.99 → step', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  assert.equal(chooseMove(ai, { hist: ['step', 'tap'] }, scriptedRng([0.99]), never).move, 'step');
});

test('계약 §7 weighted hist 길이 ≤ max(maxRepeat)=2: [tap,step] + tap → [step,tap]', { skip }, () => {
  const ai = E('EN_cap_dancer').ai;
  const r = chooseMove(ai, { hist: ['tap', 'step'] }, scriptedRng([0.99]), never);
  assert.equal(r.move, 'tap'); // step 제외
  assert.deepEqual(r.aiState, { hist: ['step', 'tap'] });
});

test('RULES §10.2 weighted: 후보가 비면 제외 없이 전체에서', () => {
  const ai = { type: 'weighted', moves: [{ id: 'a', w: 1, maxRepeat: 1 }] };
  const rng = scriptedRng([0.3]);
  assert.equal(chooseMove(ai, { hist: ['a'] }, rng, never).move, 'a');
  assert.equal(rng.getState(), 1);
});

test('RULES §10.2 weighted: maxRepeat 없는 행동은 제외되지 않는다', () => {
  const ai = { type: 'weighted', moves: [{ id: 'a', w: 1 }, { id: 'b', w: 1, maxRepeat: 1 }] };
  const r = chooseMove(ai, { hist: ['a'] }, scriptedRng([0.2]), never); // r=0.4 < 1 → a
  assert.equal(r.move, 'a');
  assert.deepEqual(r.aiState, { hist: ['a'] }); // 길이 ≤ max(1,1)=1
});

// 신기루 여우: bite 3(mr2) steal 2(mr1) mirage 1(mr1), total 6
const FOX = [
  [[], 0.49, 'bite'],          // 2.94
  [[], 0.51, 'steal'],         // 3.06
  [[], 0.82, 'steal'],         // 4.92
  [[], 0.84, 'mirage'],        // 5.04
  [['bite', 'bite'], 0.6, 'steal'],   // 후보 steal2 mirage1, 1.8
  [['bite', 'bite'], 0.7, 'mirage'],  // 2.1
  [['mirage'], 0.99, 'steal'],        // bite3 steal2, 4.95
];
for (const [hist, v, want] of FOX) {
  test(`RULES §10.2 weighted 신기루 여우 hist [${hist}] next ${v} → ${want}`, { skip }, () => {
    assert.equal(chooseMove(E('EN_mirage_fox').ai, { hist }, scriptedRng([v]), never).move, want);
  });
}

test('RULES §10.2 weighted 글리치 케루빔 hist [tilt] → arrow3·jinx2, next 0.7(3.5) → jinx', { skip }, () => {
  assert.equal(chooseMove(E('EN_glitch_cherub').ai, { hist: ['tilt'] }, scriptedRng([0.7]), never).move, 'jinx');
});

test('계약 §0.4 weighted: 같은 난수 → 같은 선택·상태', { skip }, () => {
  const ai = E('EN_mirage_fox').ai;
  const a = chooseMove(ai, { hist: ['bite'] }, scriptedRng([0.42]), never);
  const b = chooseMove(ai, { hist: ['bite'] }, scriptedRng([0.42]), never);
  assert.deepEqual(a, b);
});

// ───────────────────────── reactive ─────────────────────────
test('RULES §15 E62: reactive playerTrip ≥ 5 참 → 그 move, rng 미소비(fallback weighted 라도)', () => {
  const ai = {
    type: 'reactive',
    rules: [{ when: { var: 'playerTrip', op: '>=', value: 5 }, move: 'punish' }],
    fallback: { type: 'weighted', moves: [{ id: 'poke', w: 1 }] },
  };
  const s = initAiState(ai);
  const rng = scriptedRng([]);
  const r = chooseMove(ai, s, rng, pred({ playerTrip: 5 }));
  assert.equal(r.move, 'punish');
  assert.equal(r.rule, 0);
  assert.deepEqual(r.aiState, s);
  assert.equal(rng.getState(), 0);
});

test('RULES §10.2 reactive 실데이터 슬롯 골렘: 지난 턴 버스트 → jackpot(rule 0)', { skip }, () => {
  const ai = E('EL_slot_golem').ai;
  const r = chooseMove(ai, { sub: { i: 0 } }, scriptedRng([]), pred({ lastTurnBusts: 1 }));
  assert.equal(r.move, 'jackpot');
  assert.equal(r.rule, 0);
  assert.deepEqual(r.aiState, { sub: { i: 0 } });
});

test('RULES §10.2 reactive: 규칙 없으면 fallback 진행, rule null', { skip }, () => {
  const ai = E('EL_slot_golem').ai;
  const r = chooseMove(ai, initAiState(ai), scriptedRng([]), pred({ lastTurnBusts: 0 }));
  assert.equal(r.move, 'spin');
  assert.equal(r.rule, null);
  assert.deepEqual(r.aiState, { sub: { i: 0 } });
});

test('계약 §20 #18: 규칙이 고른 행동은 fallback 을 진행하지 않는다(다음 fallback = slam)', { skip }, () => {
  const ai = E('EL_slot_golem').ai;
  let s = chooseMove(ai, initAiState(ai), scriptedRng([]), never).aiState;      // spin, i 0
  s = chooseMove(ai, s, scriptedRng([]), pred({ lastTurnBusts: 2 })).aiState;  // jackpot, i 0 유지
  assert.deepEqual(s, { sub: { i: 0 } });
  assert.equal(chooseMove(ai, s, scriptedRng([]), never).move, 'slam');
});

test('RULES §10.2 reactive 규칙 순서: 하우스 버스트·행운 둘 다 참 → punish(rule 0)', { skip }, () => {
  const r = chooseMove(E('BOSS_the_house').ai, initAiState(E('BOSS_the_house').ai), scriptedRng([]), pred({ lastTurnBusts: 1, playerLuck: 30 }));
  assert.equal(r.move, 'punish');
  assert.equal(r.rule, 0);
});

test('RULES §10.2 reactive: 하우스 행운 20 만 참 → rules(rule 1)', { skip }, () => {
  const r = chooseMove(E('BOSS_the_house').ai, initAiState(E('BOSS_the_house').ai), scriptedRng([]), pred({ playerLuck: 20 }));
  assert.equal(r.move, 'rules');
  assert.equal(r.rule, 1);
});

test('RULES §10.2 reactive: 하우스 행운 19 → fallback 1단계 첫 행동 rig', { skip }, () => {
  const ai = E('BOSS_the_house').ai;
  const r = chooseMove(ai, initAiState(ai), scriptedRng([]), pred({ playerLuck: 19 }));
  assert.equal(r.move, 'rig');
  assert.equal(r.rule, null);
  assert.deepEqual(r.aiState, { sub: { phase: 0, sub: { i: 0 } } });
});

const REACTIVE_REAL = [
  ['EN_corrupted_jelly', { enemyCount: 2 }, 'slam'],
  ['EL_sand_sphinx', { playerLuck: 15 }, 'riddle'],
  ['EL_pit_boss', { lastTurnBusts: 1 }, 'collect'],
  ['BOSS_bishop_404', { playerLuck: 25 }, 'doctrine'],
];
for (const [id, vars, want] of REACTIVE_REAL) {
  test(`RULES §10.2 reactive 실데이터 ${id}: ${JSON.stringify(vars)} → ${want}, 상태 불변`, { skip }, () => {
    const ai = E(id).ai;
    const s = initAiState(ai);
    const r = chooseMove(ai, s, scriptedRng([]), pred(vars));
    assert.equal(r.move, want);
    assert.equal(r.rule, 0);
    assert.deepEqual(r.aiState, s);
  });
}

test('계약 §7 reactive: predicate 에 데이터의 when 객체가 그대로 전달된다', { skip }, () => {
  const ai = E('EL_sand_sphinx').ai;
  const seen = [];
  chooseMove(ai, initAiState(ai), scriptedRng([]), (c) => {
    seen.push(c);
    return false;
  });
  assert.deepEqual(seen[0], { var: 'playerLuck', op: '>=', value: 15 });
});

// ───────────────────────── phased·단계 전환 ─────────────────────────
test('계약 §7 currentPhase: phased 0단계 → {index 0, def = phases[0]}', { skip }, () => {
  const ai = E('BOSS_slime_croupier').ai;
  const cp = currentPhase(ai, initAiState(ai));
  assert.equal(cp.index, 0);
  assert.deepEqual(cp.def, ai.phases[0]);
});

test('계약 §7 currentPhase: phased 가 아닌 AI → null', { skip }, () => {
  assert.equal(currentPhase(E('EN_slime_slot').ai, { i: 0 }), null);
});

test('RULES §10.2 advancePhase: until 거짓이면 그대로, entered []', { skip }, () => {
  const ai = E('BOSS_slime_croupier').ai;
  const s = { phase: 0, sub: { i: 1 } };
  const r = advancePhase(ai, s, pred({ hpPct: 51 }));
  assert.deepEqual(r, { aiState: s, entered: [] });
});

test('RULES §10.2 advancePhase: 크루피어 hpPct 50 → 2단계, sub 초기화', { skip }, () => {
  const ai = E('BOSS_slime_croupier').ai;
  const r = advancePhase(ai, { phase: 0, sub: { i: 1 } }, pred({ hpPct: 50 }));
  assert.deepEqual(r.entered, [1]);
  assert.deepEqual(r.aiState, { phase: 1, sub: { i: null } });
  const cp = currentPhase(ai, r.aiState);
  assert.equal(cp.index, 1);
  assert.deepEqual(cp.def.onEnter, [
    { op: 'summon', enemy: 'EN_slime_slot', n: 1 },
    { op: 'apply', status: 'strength', n: 1, target: 'self' },
  ]);
});

test('RULES §10.2 advancePhase: 마지막 단계에서는 술어가 늘 참이어도 멈춘다', { skip }, () => {
  const ai = E('BOSS_slime_croupier').ai;
  const s = { phase: 1, sub: { i: 0 } };
  assert.deepEqual(advancePhase(ai, s, () => true), { aiState: s, entered: [] });
});

test('RULES §10.2 advancePhase: 하우스 hpPct 10 → 연쇄 전환 [1,2]', { skip }, () => {
  const ai = E('BOSS_the_house').ai;
  const r = advancePhase(ai, initAiState(ai), pred({ hpPct: 10 }));
  assert.deepEqual(r.entered, [1, 2]);
  assert.deepEqual(r.aiState, { sub: { phase: 2, sub: { i: null } } });
  assert.deepEqual(runMoves(ai, 3, { state: r.aiState }).moves, ['rake2', 'rules', 'rake2']);
});

test('RULES §10.2 advancePhase: 되돌아가지 않는다(하우스 2단계에서 hpPct 90)', { skip }, () => {
  const ai = E('BOSS_the_house').ai;
  const s = { sub: { phase: 1, sub: { i: 2 } } };
  assert.deepEqual(advancePhase(ai, s, pred({ hpPct: 90 })), { aiState: s, entered: [] });
});

test('계약 §7 currentPhase: reactive(phased fallback) 도 fallback 단계를 돌려준다', { skip }, () => {
  const ai = E('BOSS_the_house').ai;
  const cp = currentPhase(ai, { sub: { phase: 2, sub: { i: 0 } } });
  assert.equal(cp.index, 2);
  assert.equal(cp.def.id, 'p3');
});

test('계약 §7 advancePhase: sequence·reactive(sequence) 는 전환 없음', { skip }, () => {
  assert.deepEqual(advancePhase(E('EN_slime_slot').ai, { i: 0 }, () => true), { aiState: { i: 0 }, entered: [] });
  assert.deepEqual(advancePhase(E('EL_slot_golem').ai, { sub: { i: 0 } }, () => true), { aiState: { sub: { i: 0 } }, entered: [] });
});

test('계약 §7 advancePhase: predicate 에 until 조건이 전달되고 입력 불변', { skip }, () => {
  const ai = E('BOSS_moon_moth').ai;
  const seen = [];
  assertNotMutated({ phase: 0, sub: { i: 2 } }, (s) => advancePhase(ai, s, (c) => {
    seen.push(c);
    return true;
  }));
  assert.deepEqual(seen[0], { var: 'hpPct', op: '<=', value: 50 });
});

// 보스 7종 전체 흐름(단계 전환 포함). 다개체 보스(쌍둥이·성가대)는 party 개체의 시퀀스.
const BOSS_FLOWS = {
  BOSS_slime_croupier: [
    { hp: 100, moves: ['chip', 'board', 'double', 'chip'] },
    { hp: 50, entered: [1], moves: ['chip', 'double', 'board', 'chip'] },
  ],
  BOSS_moon_moth: [
    { hp: 90, moves: ['dust', 'wings', 'lure', 'dust'] },
    { hp: 49, entered: [1], moves: ['wings', 'dust3', 'lure', 'wings'] },
  ],
  BOSS_sand_dealer: [
    { hp: 100, moves: ['deal', 'flip', 'storm', 'deal'] },
    { hp: 50, entered: [1], moves: ['flip', 'charge', 'allin', 'storm', 'flip'] },
  ],
  BOSS_bishop_404: [
    { hp: 100, moves: ['water', 'sermon', 'bell', 'water'] },
    { hp: 40, entered: [1], moves: ['burst', 'doctrine', 'bell', 'water', 'burst'] },
  ],
  BOSS_the_house: [
    { hp: 100, moves: ['rig', 'rake', 'tilt', 'rig'] },
    { hp: 40, entered: [1], moves: ['deal', 'punish', 'rig', 'rake', 'deal'] },
    { hp: 18, entered: [2], moves: ['rake2', 'rules', 'rake2'] },
  ],
};
for (const [id, steps] of Object.entries(BOSS_FLOWS)) {
  test(`RULES §10.2 보스 ${id}: 단계별 행동열과 hpPct 전환`, { skip }, () => {
    const ai = E(id).ai;
    let s = initAiState(ai);
    for (const step of steps) {
      const vars = { hpPct: step.hp, playerLuck: 0, lastTurnBusts: 0 };
      const adv = advancePhase(ai, s, pred(vars));
      assert.deepEqual(adv.entered, step.entered ?? [], `hpPct ${step.hp} 전환`);
      const r = runMoves(ai, step.moves.length, { state: adv.aiState, predicate: pred(vars) });
      assert.deepEqual(r.moves, step.moves, `hpPct ${step.hp} 행동열`);
      s = r.state;
    }
  });
}

const PARTY_FLOWS = {
  BOSS_mirage_twins: {
    BOSS_mirage_twins_l: ['strike', 'guard', 'hex', 'strike'],
    BOSS_mirage_twins_r: ['shimmer', 'twin', 'fade', 'shimmer'],
  },
  BOSS_choir_static: {
    BOSS_choir_static_sop: ['high', 'jinx', 'high'],
    BOSS_choir_static_alto: ['hold', 'mid', 'hold'],
    BOSS_choir_static_bass: ['low', 'drop', 'amp', 'low'],
  },
};
for (const [id, parts] of Object.entries(PARTY_FLOWS)) {
  test(`RULES §10.2 다개체 보스 ${id}: party 개체별 시퀀스`, { skip }, () => {
    assert.deepEqual(E(id).party, Object.keys(parts));
    for (const [pid, want] of Object.entries(parts)) {
      assert.deepEqual(runMoves(E(pid).ai, want.length).moves, want, pid);
    }
  });
}

// ───────────────────────── classifyMove(RULES §10.1, §20 #19) ─────────────────────────
// [적 ID, move, 기대 {icon, secondary}]
const CLASSIFY_REAL = [
  ['EN_slime_slot', 'pull', 'attack', null],
  ['EN_slime_slot', 'set', 'defend', null],
  ['EN_spore_puff', 'puff', 'attack', 'vibe'],          // 음수 luck
  ['EN_mush_knight', 'guard', 'attack', 'defend'],
  ['EN_lantern_jelly', 'shine', 'attack', 'debuff'],    // vulnerable
  ['EN_neon_tadpole', 'grow', 'buff', null],
  ['EN_puddle_mime', 'wall', 'vibe', null],             // hex
  ['EN_cap_dancer', 'step', 'debuff', null],            // weak
  ['EN_drip_bat', 'screech', 'vibe', null],             // jinx
  ['EN_mirage_fox', 'steal', 'vibe', null],             // luck −10
  ['EN_mirage_fox', 'mirage', 'unknown', null],         // hidden
  ['EN_corrupted_jelly', 'spawn', 'summon', null],
  ['EL_gloop_mother', 'birth', 'summon', null],
  ['EN_oasis_frog', 'drink', 'buff', null],             // heal self
  ['EN_sand_scorp', 'sting', 'attack', 'debuff'],       // melt
  ['EN_glass_beetle', 'brace', 'attack', 'defend'],
  ['EN_sand_dealer_jr', 'sand', 'debuff', null],        // dazed 는 vibe 아님
  ['BOSS_the_house', 'rig', 'vibe', null],              // hex + luck−
  ['BOSS_the_house', 'rules', 'vibe', 'defend'],        // 공격 없음: vibe > defend
  ['BOSS_the_house', 'tilt', 'attack', 'vibe'],
  ['BOSS_the_house', 'deal', 'unknown', null],
  ['BOSS_the_house', 'punish', 'attack', null],
  ['BOSS_bishop_404', 'sermon', 'debuff', null],
  ['EL_bishop_shadow', 'judge', 'defend', 'debuff'],    // defend > debuff
  ['EL_glitch_seraph', 'decree', 'vibe', 'debuff'],     // luck−25 + dazed
  ['BOSS_sand_dealer', 'deal', 'attack', 'debuff'],
  ['BOSS_sand_dealer', 'flip', 'vibe', 'defend'],
  ['BOSS_sand_dealer', 'charge', 'unknown', null],
  ['BOSS_choir_static_bass', 'amp', 'buff', null],      // allAllies strength
  ['BOSS_moon_moth', 'lure', 'attack', 'debuff'],
  ['BOSS_slime_croupier', 'board', 'vibe', 'defend'],
];
for (const [id, mv, icon, secondary] of CLASSIFY_REAL) {
  test(`RULES §10.1 classifyMove ${id}.${mv} → ${icon}${secondary ? '+' + secondary : ''}`, { skip }, () => {
    assert.deepEqual(classifyMove(E(id).moves[mv]), { icon, secondary });
  });
}

const P = 'player';
const CLASSIFY_SYN = [
  ['attack 보조 우선순위 defend > vibe > debuff > buff', [
    { op: 'damage', n: 5, target: P }, { op: 'apply', status: 'strength', n: 1, target: 'self' },
    { op: 'apply', status: 'weak', n: 1, target: P }, { op: 'luck', n: -5 }, { op: 'block', n: 3, target: 'self' },
  ], 'attack', 'defend'],
  ['attack + debuff + buff → debuff', [
    { op: 'damage', n: 5, target: P }, { op: 'apply', status: 'strength', n: 1, target: 'self' }, { op: 'apply', status: 'frail', n: 1, target: P },
  ], 'attack', 'debuff'],
  ['attack + buff', [{ op: 'damage', n: 5, target: P }, { op: 'heal', n: 5, target: 'self' }], 'attack', 'buff'],
  ['summon + block → summon, defend', [{ op: 'summon', enemy: 'EN_slime_slot' }, { op: 'block', n: 5, target: 'self' }], 'summon', 'defend'],
  ['summon > vibe(보조 vibe)', [
    { op: 'block', n: 5, target: 'self' }, { op: 'luck', n: -5 }, { op: 'summon', enemy: 'EN_slime_slot' },
  ], 'summon', 'vibe'],
  ['heal + strength → buff 하나', [{ op: 'heal', n: 5, target: 'self' }, { op: 'apply', status: 'strength', n: 1, target: 'self' }], 'buff', null],
  ['debuff + buff → debuff, buff', [{ op: 'apply', status: 'weak', n: 1, target: P }, { op: 'apply', status: 'regen', n: 2, target: 'self' }], 'debuff', 'buff'],
  ['빈 효과 → unknown', [], 'unknown', null],
  ['적 문맥 apply 기본 target 은 player → debuff', [{ op: 'apply', status: 'weak', n: 1 }], 'debuff', null],
  ['block 기본 target self → defend', [{ op: 'block', n: 4 }], 'defend', null],
  ['tilt apply → vibe', [{ op: 'apply', status: 'tilt', n: 1, target: P }], 'vibe', null],
  ['glitch apply → vibe', [{ op: 'apply', status: 'glitch', n: 1, target: P }], 'vibe', null],
];
for (const [name, effects, icon, secondary] of CLASSIFY_SYN) {
  test(`RULES §10.1 classifyMove 합성: ${name}`, () => {
    assert.deepEqual(classifyMove({ name: 'x', effects }), { icon, secondary });
  });
}

test('RULES §10.1 classifyMove: hidden 이면 효과와 무관하게 unknown', () => {
  assert.deepEqual(classifyMove({ name: 'x', hidden: true, effects: [{ op: 'damage', n: 9, target: P }] }), { icon: 'unknown', secondary: null });
});

const ICONS = ['attack', 'defend', 'buff', 'debuff', 'vibe', 'summon', 'unknown'];
for (const e of ALL.filter((x) => Object.keys(x.moves || {}).length > 0)) {
  test(`RULES §10.1 classifyMove 실데이터 ${e.id}: 모든 행동이 유효 아이콘, 공격 포함 → attack`, () => {
    for (const [mid, m] of Object.entries(e.moves)) {
      const c = classifyMove(m);
      assert.ok(ICONS.includes(c.icon), `${mid}: icon ${c.icon}`);
      assert.ok(c.secondary === null || (ICONS.includes(c.secondary) && c.secondary !== c.icon), `${mid}: secondary ${c.secondary}`);
      if (m.hidden) assert.equal(c.icon, 'unknown', mid);
      else if (m.effects.some((x) => x.op === 'damage')) assert.equal(c.icon, 'attack', mid);
    }
  });
}
