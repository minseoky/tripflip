// RULES §15 경계 사례 E1~E74 를 1:1 로 옮긴 시험(계약 §19.2). 테스트 이름에 사례 번호를 넣는다.
// 기본 전제(RULES §15): 행운 0, 축복·징크스·글리치 없음, tripSafe 4, 코인 heads 50·edge 2·trip 1, 모조 3, 손 5.
// 전투 수준 사례는 createBattle 결과를 structuredClone 한 뒤 계약 필드(player·enemies·hand·table·rng·counters)만 고쳐 dispatch 한다.
// 정확한 난수 결과는 rngStateFor(실제 mulberry32 상태)로만 고정한다(계약 §19.1-2).
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureContent, makeSetup, makePouch, makeRunOptions, rngStateFor, mulberryNext, hashState,
  assertNotMutated, assertJsonRoundTrip, assertRejected, eventsOf, firstEvent, checkBattleInvariants, scriptedRng,
} from '../helpers/index.js';
import { createBattle, dispatch, foresightPreview, battleResult } from '../../src/shared/battle.js';
import { matchPattern } from '../../src/shared/toss.js';
import { createStreams, deriveSeed } from '../../src/shared/rng.js';
import { chooseMove } from '../../src/shared/enemyai.js';
import { upgradableFaces, upgradeFace, mergeCoins, removeCost } from '../../src/shared/pouch.js';
import { computeScore } from '../../src/shared/score.js';
import { createRun, dispatchRun } from '../../src/shared/run.js';

// ---------------------------------------------------------------- 테스트 전용 콘텐츠(픽스처 + 시험 코인·적·유물·소모품)
const dmg = (n, extra = {}) => ({ op: 'damage', n, ...extra });
const face = (o, text = '시험') => ({ ...o, text });
const testCoin = (id, faces, extra = {}) => ({
  id, name: id, rarity: 'common', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['strike'], faces, art: `coin_${id.toLowerCase()}`, ...extra,
});
const plain = { H: face({ payout: [dmg(6)] }), T: face({ payout: [dmg(3)] }) };

function addTestContent(raw) {
  raw.coins.coins.push(
    testCoin('COM_test_cost2', plain, { cost: 2 }),
    testCoin('COM_test_h40', plain, { heads: 40 }),
    testCoin('COM_test_e48', plain, { edge: 48 }),
    testCoin('COM_test_trip0', { H: face({ instant: [{ op: 'trip', n: 3 }] }), T: face({ instant: [{ op: 'trip', n: 3 }] }) }, { trip: 0, tags: ['trip'] }),
    testCoin('COM_test_both', {
      H: face({ instant: [{ op: 'luck', n: 5 }], payout: [dmg(6)] }),
      T: face({ instant: [{ op: 'luck', n: 3 }], payout: [dmg(4)] }),
    }),
    testCoin('COM_test_flipself', {
      H: face({ instant: [{ op: 'luck', n: 7 }] }),
      T: face({ instant: [{ op: 'luck', n: 3 }, { op: 'flip', target: 'last' }] }),
    }, { tags: ['trick'] }),
    testCoin('COM_test_cloner', { H: face({ instant: [{ op: 'clone', target: 'last' }], payout: [dmg(6)] }), T: face({ payout: [dmg(3)] }) }),
    testCoin('COM_test_hp3', { H: face({ instant: [{ op: 'loseHp', n: 3 }] }), T: face({ instant: [{ op: 'loseHp', n: 3 }] }) }),
    testCoin('COM_test_retoss', {
      H: face({ payout: [dmg(6)] }), T: face({ instant: [{ op: 'retoss', target: 'last' }] }), E: face({ payout: [dmg(6)] }),
    }, { tags: ['trick'] }),
    testCoin('COM_test_stun', { H: face({ instant: [{ op: 'apply', status: 'stun', n: 1 }] }), T: face({ instant: [{ op: 'apply', status: 'stun', n: 1 }] }) }),
    testCoin('COM_test_retain', plain, { retain: true }),
    testCoin('COM_test_heal4', { H: face({ payout: [{ op: 'heal', n: 4 }] }), T: face({ payout: [{ op: 'heal', n: 4 }] }) }, { tags: ['guard'] }),
    testCoin('COM_test_tripscale', {
      H: face({ payout: [dmg(0, { scale: { by: 'trip', mul: 2 } })] }), T: face({ payout: [dmg(0, { scale: { by: 'trip', mul: 2 } })] }),
    }),
    testCoin('COM_test_d10', { H: face({ payout: [dmg(10)] }), T: face({ payout: [dmg(10)] }) }),
  );
  const enemy = (id, moves, ai, extra = {}) => ({ id, name: id, kind: 'normal', act: 1, hp: 24, size: 'normal', moves, ai, art: `alien_${id.slice(3).toLowerCase()}`, ...extra });
  raw.enemies.enemies.push(
    enemy('EN_test_triple', { triple: { name: '삼연타', effects: [dmg(5, { times: 3, target: 'player' })] } }, { type: 'sequence', moves: ['triple'], loop: true }),
    enemy('EN_test_immune', { chip: { name: '칩', effects: [dmg(7, { target: 'player' })] } }, { type: 'sequence', moves: ['chip'], loop: true }, { immune: ['stun'] }),
    enemy('EN_test_summoner', {
      call: { name: '부르기', effects: [{ op: 'summon', enemy: 'EN_slime_slot' }, { op: 'block', n: 5, target: 'self' }] },
    }, { type: 'sequence', moves: ['call'], loop: true }),
  );
  raw.relics.relics.push(
    { id: 'REL_test_keep', name: '판돈 지킴이', kind: 'common', text: '시험', art: 'relic_test_keep', triggers: [{ on: 'beforeBust', effects: [{ op: 'keepTable' }] }] },
    { id: 'REL_test_rewind', name: '시간 고리', kind: 'common', text: '시험', art: 'relic_test_rewind', manual: { label: '되감기', perCombat: 1, effects: [{ op: 'rewindTurn' }] } },
  );
  raw.items.items.push({ id: 'ITM_test_draw', name: '드로우 2', text: '시험', art: 'item_test_draw', price: 40, target: 'none', effects: [{ op: 'draw', n: 2 }] });
}

let C;
before(async () => {
  C = await fixtureContent(addTestContent);
});

// ---------------------------------------------------------------- 난수 상태(실제 mulberry32) — 캐시
const stateCache = new Map();
function st(percents) {
  const k = percents.join(',');
  if (!stateCache.has(k)) stateCache.set(k, rngStateFor(percents));
  return stateCache.get(k);
}
const FACE_RNG = { H: [50, 10], T: [50, 90], E: [0] }; // heads 50·edge 2 코인 기준
const faceState = (f) => st(FACE_RNG[f]);
const advance = (s, n) => {
  let x = s;
  for (let i = 0; i < n; i++) x = mulberryNext(x).state;
  return x;
};

// ---------------------------------------------------------------- 전투 상태 조작(계약 필드만)
const PILES = ['hand', 'drawPile', 'discardPile', 'vanishPile', 'table'];

function start(over = {}) {
  const { state } = createBattle(C, makeSetup(over));
  return structuredClone(state);
}

function takeCoin(s, inst) {
  for (const p of PILES) {
    const i = s[p].findIndex((c) => c.inst === inst);
    if (i >= 0) return s[p].splice(i, 1)[0];
  }
  throw new Error(`시험 준비 오류: ${inst} 가 어느 더미에도 없다`);
}

function pileCoin(c) {
  const o = { inst: c.inst, id: c.id, up: c.up, merged: c.merged, temp: c.temp };
  if (c.swapped) o.swapped = true;
  if (c.faceFrom) o.faceFrom = c.faceFrom;
  return o;
}

// RULES §9.1 (시험 쪽 독립 계산: E 는 와일드, 인접 쌍 비교)
function streakAtLocal(faces, i) {
  let n = 1;
  for (let j = i; j >= 1; j--) {
    const a = faces[j - 1];
    const b = faces[j];
    if (a === b || a === 'E' || b === 'E') n++;
    else break;
  }
  return n;
}

function toPile(s, inst, pile) {
  s[pile].push(pileCoin(takeCoin(s, inst)));
}
const toHand = (s, inst) => toPile(s, inst, 'hand');

// 테이블에 이미 던져진 코인을 놓는다(계약 §8.3 table[] 필드 전부).
function toTable(s, inst, f, extra = {}) {
  const c = pileCoin(takeCoin(s, inst));
  s.counters.order += 1;
  const faces = s.table.map((t) => t.face).concat(f);
  s.table.push({
    ...c, face: f, called: null, hit: null, miss: false, pushed: false, bonus: 0,
    order: s.counters.order, streakAt: streakAtLocal(faces, faces.length - 1), target: 'e0', ...extra,
  });
}

function act(s, action) {
  const res = dispatch(C, s, action);
  if (res.events[0]?.t !== 'rejected') {
    assert.deepEqual(checkBattleInvariants(res.state), [], `불변 조건 위반: ${JSON.stringify(action)}`);
  }
  return res;
}
const tossOf = (res) => firstEvent(res.events, 'toss');
const handIds = (s) => s.hand.map((c) => c.inst);
const jabs = (n) => makePouch(Array(n).fill('BAS_jab'));

// =====================================================================================
describe('RULES §6.3 면 결정(E1~E4)', () => {
  test('E1: r1=0.01 → 가장자리, r2 미소비(난수 1개)', () => {
    const s = start();
    s.rng.toss = st([1]);
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    const ev = tossOf(res);
    assert.equal(ev.face, 'E');
    assert.equal(ev.r1, 1);
    assert.equal(ev.r2, null);
    assert.equal(res.state.table[0].face, 'E');
    assert.equal(res.state.rng.toss, advance(s.rng.toss, 1));
  });

  test('E2: r1=0.02(=2%) → E 아님(2<2 거짓), r2 소비', () => {
    const s = start();
    s.rng.toss = st([2, 10]);
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    const ev = tossOf(res);
    assert.notEqual(ev.face, 'E');
    assert.equal(ev.r1, 2);
    assert.equal(ev.r2, 10);
    assert.equal(res.state.rng.toss, advance(s.rng.toss, 2));
  });

  test('E3: r1=0.5, r2=0.49 → H (49 < 50)', () => {
    const s = start();
    s.rng.toss = st([50, 49]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.face, 'H');
    assert.equal(ev.r2, 49);
  });

  test('E4: r1=0.5, r2=0.50 → T (50 < 50 거짓)', () => {
    const s = start();
    s.rng.toss = st([50, 50]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.face, 'T');
    assert.equal(ev.r2, 50);
  });
});

describe('RULES §6.1·§6.2 확률(E5~E12)', () => {
  test('E5: 행운 +10, heads 50, r2=0.59 → H (pH 60)', () => {
    const s = start();
    s.player.luck = 10;
    s.rng.toss = st([50, 59]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 60);
    assert.equal(ev.face, 'H');
  });

  test('E6: 행운 +60, heads 50 → pH 95(상한), r2=94 → H', () => {
    const s = start();
    s.player.luck = 60;
    s.rng.toss = st([50, 94]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 95);
    assert.equal(ev.face, 'H');
  });

  test('E7: 행운 −60, heads 50 → pH 5(하한), r2=5 → T', () => {
    const s = start();
    s.player.luck = -60;
    s.rng.toss = st([50, 5]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 5);
    assert.equal(ev.face, 'T');
  });

  test('E8: 축복 2, 징크스 1, 행운 0, heads 50 → pH 55', () => {
    const s = start();
    s.player.statuses = { blessed: 2, jinx: 1 };
    s.rng.toss = st([50, 54]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 55);
    assert.equal(ev.face, 'H');
  });

  test('E9: 글리치 1, 행운 +40, heads 40 → pH 40(행운 무시)', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_h40')) });
    s.player.luck = 40;
    s.player.statuses = { glitch: 1 };
    s.rng.toss = st([50, 40]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 40);
    assert.equal(ev.face, 'T');
  });

  test('E10: 저주(hex) 1 토스 → T, rng.toss 미소비, hex 0(키 삭제), 가장자리 불가', () => {
    const s = start();
    s.player.statuses = { hex: 1 };
    s.rng.toss = st([1]); // 굴렸다면 E 였을 상태
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    const ev = tossOf(res);
    assert.equal(ev.face, 'T');
    assert.equal(ev.hexUsed, true);
    assert.equal(ev.r1, null);
    assert.equal(res.state.rng.toss, s.rng.toss);
    assert.equal('hex' in res.state.player.statuses, false);
  });

  test('E11: 합성 코인 heads 50, edge 2 → pH 55, pE 5', () => {
    const s = start({ pouch: makePouch(Array(5).fill('BAS_jab'), { merged: [0, 1, 2, 3, 4] }) });
    s.rng.toss = st([5, 54]); // r1 5 <5 거짓 → 면 판정, r2 54 <55 → H
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pH, 55);
    assert.equal(ev.pE, 5);
    assert.equal(ev.face, 'H');
  });

  test('E12: edge 48 + edgeBonus 10 → pE 50(상한)', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_e48')), extraModifiers: [{ edgeBonus: 10 }] });
    s.rng.toss = st([49]);
    const ev = tossOf(act(s, { type: 'toss', inst: s.hand[0].inst }));
    assert.equal(ev.pE, 50);
    assert.equal(ev.face, 'E');
  });
});

describe('RULES §3.3·§3.4 모조·푸시(E13~E16)', () => {
  test('E13: 모조 3, cost 1 토스 → 모조 2, trip 1, 버스트 판정 없음(rng.bust 미소비)', () => {
    const s = start();
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).mode, 'mojo');
    assert.equal(res.state.player.mojo, 2);
    assert.equal(res.state.player.trip, 1);
    assert.equal(eventsOf(res.events, 'bustCheck').length, 0);
    assert.equal(res.state.rng.bust, s.rng.bust);
  });

  test('E14: 모조 0, 손에 cost 1 코인만 → 푸시 허용, 모조 0 유지, trip +2', () => {
    const s = start();
    s.player.mojo = 0;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).mode, 'push');
    assert.equal(res.state.player.mojo, 0);
    assert.equal(res.state.player.trip, 2);
    assert.equal(res.state.table[0].pushed, true);
  });

  test('E15: 모조 0, 손에 cost 0 + cost 1 → cost 1 토스 거부(noPush), 상태 불변', () => {
    const s = start({ pouch: makePouch(['BAS_penny', 'BAS_jab']) });
    s.player.mojo = 0;
    assertNotMutated(s, (x) => assertRejected(dispatch(C, x, { type: 'toss', inst: 'k2' }), x, 'noPush'));
  });

  test('E16: 모조 1, 손 전부 cost 2 → 푸시 허용, 모조 1 유지', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_cost2')) });
    s.player.mojo = 1;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).mode, 'push');
    assert.equal(res.state.player.mojo, 1);
    assert.equal(res.state.player.trip, 2);
  });
});

describe('RULES §8 트립·배드 트립(E17~E27, E72, E73)', () => {
  // 테이블 2장 + 손 코인 토스 → 테이블 3장, trip 4 → 5
  function bustSetup(rbust) {
    const s = start();
    const [a, b, c] = handIds(s);
    toTable(s, a, 'H');
    toTable(s, b, 'T');
    s.player.trip = 4;
    s.rng.toss = faceState('H');
    s.rng.bust = st([rbust]);
    return { s, inst: c, tableInsts: [a, b, c] };
  }

  test('E17: trip 4 → toss(trip 5) rbust=0.19 → 버스트, 테이블 전부 버림, 자해 = 테이블 코인 수(3), trip 0', () => {
    const { s, inst, tableInsts } = bustSetup(19);
    const res = act(s, { type: 'toss', inst });
    const chk = firstEvent(res.events, 'bustCheck');
    assert.equal(chk.pBust, 20);
    assert.equal(chk.r, 19);
    assert.equal(chk.bust, true);
    assert.equal(firstEvent(res.events, 'bust').lost, 3);
    assert.deepEqual(res.state.table, []);
    assert.equal(res.state.player.hp, 67);
    assert.equal(res.state.player.trip, 0);
    for (const i of tableInsts) assert.ok(res.state.discardPile.some((c) => c.inst === i), `${i} 가 버림 더미에 없다`);
  });

  test('E18: trip 4 → toss(trip 5) rbust=0.20 → 버스트 아님', () => {
    const { s, inst } = bustSetup(20);
    const res = act(s, { type: 'toss', inst });
    const chk = firstEvent(res.events, 'bustCheck');
    assert.equal(chk.r, 20);
    assert.equal(chk.bust, false);
    assert.equal(res.state.table.length, 3);
    assert.equal(res.state.player.trip, 5);
    assert.equal(res.state.player.hp, 70);
  });

  test('E19: trip 3 → toss(trip 4) → pBust 0, rng.bust 미소비', () => {
    const s = start();
    s.player.trip = 3;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(res.state.player.trip, 4);
    assert.equal(eventsOf(res.events, 'bustCheck').length, 0);
    assert.equal(res.state.rng.bust, s.rng.bust);
  });

  test('E20: 틸트 2, tripSafe 4 → 유효 safe 2, trip 3 도달 시 pBust 20% 판정', () => {
    const s = start();
    s.player.statuses = { tilt: 2 };
    s.player.trip = 2;
    s.rng.toss = faceState('H');
    s.rng.bust = st([50]);
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).safe, 2);
    const chk = firstEvent(res.events, 'bustCheck');
    assert.equal(chk.trip, 3);
    assert.equal(chk.safe, 2);
    assert.equal(chk.pBust, 20);
    assert.equal(chk.bust, false);
    assert.equal(res.state.player.tripSafe, 4, 'tripSafe 는 틸트 미반영 원값');
  });

  test('E21: 냉정 1, 코인 trip 1 토스 → trip +0, 버스트 판정 없음', () => {
    const s = start();
    s.player.statuses = { chill: 1 };
    s.player.trip = 4;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(res.state.player.trip, 4);
    assert.equal(eventsOf(res.events, 'bustCheck').length, 0);
    assert.equal(res.state.rng.bust, s.rng.bust);
    assert.equal(res.state.player.statuses.chill, 1, 'chill 은 토스마다 줄지 않는다');
  });

  test('E22: 냉정 1, 푸시 토스 → trip +1 (2−1)', () => {
    const s = start();
    s.player.statuses = { chill: 1 };
    s.player.mojo = 0;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).mode, 'push');
    assert.equal(res.state.player.trip, 1);
  });

  test('E23: trip op +3 으로 trip 7 → 버스트 판정 없음(op 는 판정하지 않음)', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_trip0')) });
    s.player.trip = 4;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(res.state.player.trip, 7);
    assert.equal(eventsOf(res.events, 'bustCheck').length, 0);
    assert.equal(res.state.rng.bust, s.rng.bust);
    assert.equal(res.state.table.length, 1);
  });

  test('E24: trip 12 에서 toss → trip 12 유지(상한), 증가 없음이므로 미판정', () => {
    const s = start();
    s.player.trip = 12;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(res.state.player.trip, 12);
    assert.equal(eventsOf(res.events, 'bustCheck').length, 0);
    assert.equal(res.state.rng.bust, s.rng.bust);
    assert.equal(res.state.table.length, 1);
  });

  test('E25: 테이블 5장(payout 피해 6) trip 5 버스트 → 적 체력 불변, 플레이어 −5(방어 10 있어도)', () => {
    const s = start();
    const ids = handIds(s);
    for (const [k, inst] of ids.slice(0, 4).entries()) toTable(s, inst, k % 2 ? 'T' : 'H');
    s.player.trip = 4;
    s.player.block = 10;
    s.rng.toss = faceState('H');
    s.rng.bust = st([19]);
    const res = act(s, { type: 'toss', inst: ids[4] });
    assert.equal(firstEvent(res.events, 'bust').lost, 5);
    assert.equal(res.state.player.hp, 65);
    assert.equal(res.state.player.block, 10);
    assert.equal(res.state.enemies[0].hp, 24);
    assert.equal(eventsOf(res.events, 'payout').length, 0);
  });

  test('E26: 보험 유물, 첫 버스트 → 취소·trip = safe(4)·테이블 유지; 두 번째 버스트는 발생', () => {
    const s = start({ relics: ['REL_insurance'] });
    const [a, b, c] = handIds(s);
    toTable(s, a, 'H');
    s.player.trip = 4;
    s.rng.toss = faceState('T');
    s.rng.bust = st([0]);
    const r1 = act(s, { type: 'toss', inst: b });
    assert.ok(firstEvent(r1.events, 'bustCancelled'));
    assert.equal(eventsOf(r1.events, 'bust').length, 0);
    assert.equal(r1.state.player.trip, 4);
    assert.equal(r1.state.table.length, 2);
    assert.equal(r1.state.player.hp, 70);

    const s2 = structuredClone(r1.state);
    s2.rng.toss = faceState('H');
    s2.rng.bust = st([0]);
    const r2 = act(s2, { type: 'toss', inst: c });
    assert.equal(eventsOf(r2.events, 'bustCancelled').length, 0);
    assert.equal(firstEvent(r2.events, 'bust').lost, 3);
    assert.deepEqual(r2.state.table, []);
    assert.equal(r2.state.player.hp, 67);
  });

  test('E27: 무그(bustDamagePct 0·dazedOnBust 1·tripSafe +1) 버스트 → 자해 0, 혼미 1', () => {
    const s = start({ extraModifiers: [{ tripSafe: 1, bustDamagePct: 0, dazedOnBust: 1 }] });
    assert.equal(s.player.tripSafe, 5);
    s.player.trip = 5;
    s.rng.toss = faceState('H');
    s.rng.bust = st([0]);
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    const bust = firstEvent(res.events, 'bust');
    assert.equal(bust.selfDamage, 0);
    assert.equal(res.state.player.hp, 70);
    assert.equal(res.state.player.statuses.dazed, 1);
  });

  test('E72: keepTable 유물, 테이블 피해 6·방어 6, trip 5 버스트 → 피해 floor(3×15/10)=4, 방어 3 지급 후 상실, 자해 2', () => {
    // RAR_golden_edge: H 피해 6, T 방어 6(edge 20). H 다음 T 라 스트릭 보너스 없음.
    const s = start({ pouch: makePouch(Array(5).fill('RAR_golden_edge')), relics: ['REL_test_keep'] });
    const [a, b] = handIds(s);
    toTable(s, a, 'H');
    s.player.trip = 4;
    s.rng.toss = st([50, 90]);
    s.rng.bust = st([0]);
    const res = act(s, { type: 'toss', inst: b });
    const bust = firstEvent(res.events, 'bust');
    assert.equal(bust.kept, true);
    assert.equal(bust.lost, 2);
    assert.equal(bust.selfDamage, 2);
    assert.equal(res.state.enemies[0].hp, 20);
    assert.equal(res.state.player.block, 3);
    assert.equal(res.state.player.hp, 68);
    assert.deepEqual(res.state.table, []);
    assert.equal(res.state.player.trip, 0);
  });

  test('E73: noTrip 유물(수도승의 고요), 모조 토스 3회 → trip 0 유지, 버스트 없음, 배수 10/10, 푸시 불가(HW-05)', () => {
    let s = start({ relics: ['REL_monks_calm'] });
    const bust0 = s.rng.bust;
    const insts = handIds(s);
    const faces = ['H', 'T', 'H', 'T', 'H'];
    let all = [];
    for (let i = 0; i < 3; i++) {
      s = structuredClone(s);
      s.rng.toss = faceState(faces[i]);
      const res = act(s, { type: 'toss', inst: insts[i] });
      assert.notEqual(res.events[0].t, 'rejected', `${i + 1}번째 토스 거부`);
      assert.equal(res.state.player.trip, 0);
      all = all.concat(res.events);
      s = res.state;
    }
    // 모조가 바닥난 뒤 4번째 토스(푸시)는 noTrip 유물 때문에 거부된다
    const pushTry = act(structuredClone(s), { type: 'toss', inst: insts[3] });
    assert.equal(pushTry.events[0].t, 'rejected');
    assert.equal(eventsOf(all, 'bustCheck').length, 0);
    assert.equal(s.rng.bust, bust0);
    const res = act(s, { type: 'cashout' });
    assert.equal(firstEvent(res.events, 'cashoutStart').mult, 10);
    for (const p of eventsOf(res.events, 'payout')) assert.equal(p.mult, 10);
  });
});

describe('RULES §3.5·§7.1 정산 수식(E28~E33, E69, E70)', () => {
  function cashoutWith(id, f, { trip = 0, extra = {}, prep = () => {} } = {}) {
    const s = start({ pouch: makePouch([id, 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    toTable(s, 'k1', f, extra);
    s.player.trip = trip;
    prep(s);
    return act(s, { type: 'cashout' });
  }
  const playerHit = (res) => eventsOf(res.events, 'damage').find((e) => e.source === 'player' && e.target === 'e0');

  test('E28: 피해 6 코인, trip 3 → floor(6×13/10)=7', () => {
    const res = cashoutWith('BAS_jab', 'H', { trip: 3 });
    assert.equal(playerHit(res).amount, 7);
    assert.equal(res.state.enemies[0].hp, 17);
  });

  test('E29: 피해 6, trip 3, 콜 적중 → floor(6×3/2)=9 → floor(9×13/10)=11', () => {
    const res = cashoutWith('BAS_jab', 'H', { trip: 3, extra: { called: 'H', hit: true } });
    assert.equal(playerHit(res).amount, 11);
    assert.equal(res.state.enemies[0].hp, 13);
  });

  test('E30: 방어 6, trip 5, 콜 적중 → 방어 9(트립 배수 없음)', () => {
    const res = cashoutWith('BAS_shell', 'H', { trip: 5, extra: { called: 'H', hit: true } });
    const blk = eventsOf(res.events, 'block').find((e) => e.target === 'player');
    assert.equal(blk.delta, 9);
  });

  test('E31: 피해 6, trip 3, 약화, 적 취약 → 7 → floor(7×3/4)=5 → floor(5×3/2)=7', () => {
    const res = cashoutWith('BAS_jab', 'H', {
      trip: 3,
      prep: (s) => {
        s.player.statuses = { weak: 1 };
        s.enemies[0].statuses = { vulnerable: 1 };
      },
    });
    assert.equal(playerHit(res).amount, 7);
    assert.equal(res.state.enemies[0].hp, 17);
  });

  test('E32: 피해 6, bonus 2(스트릭), 힘 1, trip 0 → (6+2+1)=9', () => {
    const res = cashoutWith('BAS_jab', 'H', { extra: { bonus: 2 }, prep: (s) => { s.player.statuses = { strength: 1 }; } });
    assert.equal(playerHit(res).amount, 9);
    assert.equal(res.state.enemies[0].hp, 15);
  });

  test('E33: 과열(hype) 2, trip 3, 피해 10 → floor(10×15/10)=15', () => {
    const res = cashoutWith('COM_test_d10', 'H', { trip: 3, prep: (s) => { s.player.statuses = { hype: 2 }; } });
    assert.equal(firstEvent(res.events, 'cashoutStart').mult, 15);
    assert.equal(playerHit(res).amount, 15);
    assert.equal(res.state.enemies[0].hp, 9);
  });

  test('E69: 콜 적중 코인의 heal 4 → 6', () => {
    const res = cashoutWith('COM_test_heal4', 'H', { extra: { called: 'H', hit: true }, prep: (s) => { s.player.hp = 50; } });
    const heal = eventsOf(res.events, 'heal').find((e) => e.target === 'player');
    assert.equal(heal.amount, 6);
  });

  test('E70: damage n=0 scale by trip mul 2, trip 5 payout → base 10 → floor(10×15/10)=15', () => {
    const res = cashoutWith('COM_test_tripscale', 'H', { trip: 5 });
    assert.equal(playerHit(res).amount, 15);
    assert.equal(res.state.enemies[0].hp, 9);
  });
});

describe('RULES §12 콜(E34~E36)', () => {
  test('E34: 콜 H, 착지 T → miss: instant·payout 없음, 행운 −5, callsLeft 0', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_both')) });
    s.rng.toss = faceState('T');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst, call: 'H' });
    const ev = tossOf(res);
    assert.equal(ev.hit, false);
    assert.equal(ev.miss, true);
    assert.equal(res.state.player.luck, -5, 'T instant 행운 +3 은 발동하지 않는다');
    assert.equal(res.state.player.callsLeft, 0);
    assert.equal(res.state.table[0].miss, true);
    const res2 = act(res.state, { type: 'cashout' });
    assert.equal(res2.state.enemies[0].hp, 24);
    assert.equal(eventsOf(res2.events, 'damage').filter((e) => e.source === 'player').length, 0);
  });

  test('E35: 콜 H, 착지 E → 적중, 행운 +5, 양면 발동 ×1.5', () => {
    // E: 기본 가장자리 = H.instant(+5) 후 T.instant(+3), 콜 +5 → 행운 13.
    // 정산(trip 1, mult 11): H 피해 6 → 9 → floor(9×11/10)=9, T 피해 4 → 6 → floor(6×11/10)=6, 합 15.
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_both')) });
    s.rng.toss = faceState('E');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst, call: 'H' });
    const ev = tossOf(res);
    assert.equal(ev.face, 'E');
    assert.equal(ev.hit, true);
    assert.equal(res.state.player.luck, 13);
    const res2 = act(res.state, { type: 'cashout' });
    const hits = eventsOf(res2.events, 'damage').filter((e) => e.source === 'player').map((e) => e.amount);
    assert.deepEqual(hits, [9, 6]);
    assert.equal(res2.state.enemies[0].hp, 9);
  });

  test('E36: callsLeft 0 에서 call 포함 toss → 거부(noCalls), 상태 불변', () => {
    const s = start();
    s.player.callsLeft = 0;
    assertNotMutated(s, (x) => assertRejected(dispatch(C, x, { type: 'toss', inst: x.hand[0].inst, call: 'H' }), x, 'noCalls'));
  });
});

describe('RULES §9 스트릭(E37~E40)', () => {
  function streakSetup(tableFaces, n = 8) {
    const s = start({ pouch: jabs(n) });
    const ids = handIds(s);
    tableFaces.forEach((f, i) => toTable(s, ids[i], f));
    s.rng.toss = faceState(tableFaces.length === 2 && tableFaces[1] === 'E' ? 'T' : 'H');
    return { s, inst: ids[tableFaces.length] };
  }

  test('E37: 테이블 H H 뒤 H 착지 → streak 3: bonus 2, 드로우 1', () => {
    const { s, inst } = streakSetup(['H', 'H']);
    const hand0 = s.hand.length;
    const res = act(s, { type: 'toss', inst });
    const t = res.state.table[2];
    assert.equal(t.streakAt, 3);
    assert.equal(t.bonus, 2);
    assert.equal(res.state.hand.length, hand0 - 1 + 1);
    const ev = firstEvent(res.events, 'streak');
    assert.equal(ev.draw, 1);
    assert.equal(ev.mojo, 0);
  });

  test('E38: 테이블 H E 뒤 T 착지 → streak 3(E 와일드): bonus 2, 드로우 1', () => {
    const { s, inst } = streakSetup(['H', 'E']);
    const hand0 = s.hand.length;
    const res = act(s, { type: 'toss', inst });
    const t = res.state.table[2];
    assert.equal(t.face, 'T');
    assert.equal(t.streakAt, 3);
    assert.equal(t.bonus, 2);
    assert.equal(res.state.hand.length, hand0);
  });

  test('E39: 테이블 T 뒤 H 착지 → streak 1, 보너스 없음', () => {
    const s = start({ pouch: jabs(8) });
    const ids = handIds(s);
    toTable(s, ids[0], 'T');
    s.rng.toss = faceState('H');
    const hand0 = s.hand.length;
    const res = act(s, { type: 'toss', inst: ids[1] });
    assert.equal(res.state.table[1].streakAt, 1);
    assert.equal(res.state.table[1].bonus, 0);
    assert.equal(eventsOf(res.events, 'streak').length, 0);
    assert.equal(res.state.hand.length, hand0 - 1);
  });

  test('E40: 테이블 H H H H 뒤 H 착지 → streak 5: bonus 2, 드로우 1, 모조 +1, calls +1', () => {
    const { s, inst } = streakSetup(['H', 'H', 'H', 'H']);
    const res = act(s, { type: 'toss', inst });
    const t = res.state.table[4];
    assert.equal(t.streakAt, 5);
    assert.equal(t.bonus, 2);
    assert.equal(res.state.hand.length, 1); // 손 5 − 테이블 4 − 토스 1 + 드로우 1
    assert.equal(res.state.player.mojo, 3); // 3 − 1 + 1
    assert.equal(res.state.player.callsLeft, 2);
    assert.equal(res.state.stats.maxStreak, 5);
  });
});

describe('RULES §7.5·§7.6 플립·복제(E41~E45, E71)', () => {
  test('E41: 테이블 H T 에서 마지막 플립 → 면 H, streak 2 → bonus 2, T instant 유지·H instant 발동', () => {
    // COM_test_flipself: T = [행운 +3, flip last], H = [행운 +7] → 행운 10
    const s = start({ pouch: makePouch(['BAS_jab', 'COM_test_flipself', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    toTable(s, 'k1', 'H');
    s.rng.toss = faceState('T');
    const res = act(s, { type: 'toss', inst: 'k2' });
    const fl = firstEvent(res.events, 'flip');
    assert.equal(fl.inst, 'k2');
    assert.equal(fl.from, 'T');
    assert.equal(fl.to, 'H');
    const t = res.state.table[1];
    assert.equal(t.face, 'H');
    assert.equal(t.streakAt, 2);
    assert.equal(t.bonus, 2);
    assert.equal(res.state.player.luck, 10);
  });

  test('E42: miss 코인은 flip choose 후보에서 제외', () => {
    const s = start({ items: ['ITM_mirror_candy', null, null] });
    const [a, b] = handIds(s);
    toTable(s, a, 'T', { called: 'H', hit: false, miss: true });
    toTable(s, b, 'T');
    const res = act(s, { type: 'useItem', slot: 0 });
    assert.equal(res.state.pending.kind, 'flip');
    assert.deepEqual(res.state.pending.options, [b]);
  });

  test('E43: flip prev 를 테이블 첫 코인이 사용 → 아무 일도 없음(로그만)', () => {
    const s = start({ pouch: makePouch(['UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: 'k1' });
    const fz = firstEvent(res.events, 'fizzle');
    assert.equal(fz.op, 'flip');
    assert.equal(fz.reason, 'noTarget');
    assert.equal(eventsOf(res.events, 'flip').length, 0);
    assert.equal(res.state.table.length, 1);
    assert.equal(res.state.table[0].face, 'H');
  });

  test('E44: clone last 피해 6 H 코인 → 테이블 +1 temp H, trip 불변, instant 미발동, streak 2 → bonus 2', () => {
    const s = start({ pouch: makePouch(['COM_test_cloner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: 'k1' });
    const tb = res.state.table;
    assert.equal(tb.length, 2, '복제 코인의 instant(clone)는 발동하지 않는다');
    assert.equal(tb[1].id, 'COM_test_cloner');
    assert.equal(tb[1].inst, 't1');
    assert.equal(tb[1].temp, true);
    assert.equal(tb[1].face, 'H');
    assert.equal(tb[1].called, null);
    assert.equal(tb[1].pushed, false);
    assert.equal(tb[1].streakAt, 2);
    assert.equal(tb[1].bonus, 2);
    assert.equal(res.state.player.trip, 1);
    assert.equal(firstEvent(res.events, 'clone').from, 'k1');
  });

  test('E45: clone, 테이블 10장 → 무시(fizzle tableFull)', () => {
    const ids = [...Array(9).fill('BAS_jab'), 'COM_test_cloner'];
    const s = start({ pouch: makePouch(ids) });
    for (let i = 1; i <= 9; i++) toTable(s, `k${i}`, i % 2 ? 'T' : 'H');
    toHand(s, 'k10');
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: 'k10' });
    assert.equal(res.state.table.length, 10);
    const fz = firstEvent(res.events, 'fizzle');
    assert.equal(fz.op, 'clone');
    assert.equal(fz.reason, 'tableFull');
    assert.equal(eventsOf(res.events, 'clone').length, 0);
  });

  test('E71: 테이블 T T T H(4번째 = 방금 착지)에서 3번째를 H 로 플립 → 3번째 streakAt 1·보너스 없음, 4번째 재평가 없음', () => {
    const s = start({ pouch: makePouch(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'UNC_mirror']) });
    toTable(s, 'k1', 'T');
    toTable(s, 'k2', 'T');
    toTable(s, 'k3', 'T');
    toHand(s, 'k5');
    s.rng.toss = faceState('H'); // 거울 H = flip prev
    const res = act(s, { type: 'toss', inst: 'k5' });
    assert.deepEqual(res.state.table.map((t) => t.face), ['T', 'T', 'H', 'H']);
    const fl = firstEvent(res.events, 'flip');
    assert.equal(fl.inst, 'k3');
    assert.equal(res.state.table[2].streakAt, 1);
    assert.equal(res.state.table[2].bonus, 0);
    assert.equal(res.state.table[3].streakAt, 1);
    assert.equal(res.state.table[3].bonus, 0);
  });
});

describe('RULES §3·§4·§13 테이블·드로우·정산·승패(E46~E51)', () => {
  test('E46: TABLE_MAX 10 에서 toss → 거부(tableFull)', () => {
    const s = start({ pouch: jabs(11) });
    for (let i = 1; i <= 10; i++) toTable(s, `k${i}`, 'H');
    toHand(s, 'k11');
    assertNotMutated(s, (x) => assertRejected(dispatch(C, x, { type: 'toss', inst: 'k11' }), x, 'tableFull'));
  });

  test('E47: 손 10장에서 드로우 2 → 드로우 0', () => {
    const s = start({ pouch: jabs(12), items: ['ITM_test_draw', null, null] });
    for (let i = 1; i <= 10; i++) toHand(s, `k${i}`);
    for (const k of ['k11', 'k12']) toPile(s, k, 'drawPile');
    assert.equal(s.hand.length, 10);
    const res = act(s, { type: 'useItem', slot: 0 });
    assert.equal(res.state.hand.length, 10);
    assert.equal(eventsOf(res.events, 'draw').length, 0);
    assert.equal(res.state.drawPile.length, 2);
  });

  test('E48: 혼미 2, 드로우 5 → 3장 드로우, dazed 0', () => {
    const s = start({ pouch: jabs(10) });
    s.player.statuses = { dazed: 2 };
    const res = act(s, { type: 'cashout' });
    assert.equal(res.state.turn, 2);
    assert.equal(res.state.hand.length, 3);
    assert.equal('dazed' in res.state.player.statuses, false);
  });

  test('E49: 손 0장 모조 3 → cashout 허용, 정산 없음, 턴 종료', () => {
    const s = start({ pouch: [] });
    assert.equal(s.hand.length, 0);
    const res = act(s, { type: 'cashout' });
    assert.notEqual(res.events[0].t, 'rejected');
    assert.equal(eventsOf(res.events, 'payout').length, 0);
    assert.ok(eventsOf(res.events, 'turnEnd').length >= 1);
    assert.equal(res.state.turn, 2);
    assert.equal(res.state.phase, 'toss');
  });

  test('E50: 정산 중 2번째 코인 피해로 모든 적 사망 → 승리, 3번째 코인 payout 미실행', () => {
    const s = start();
    const ids = handIds(s);
    for (const i of ids.slice(0, 3)) toTable(s, i, 'H');
    s.enemies[0].hp = 10;
    const res = act(s, { type: 'cashout' });
    assert.equal(res.state.outcome, 'victory');
    assert.equal(res.state.phase, 'over');
    assert.equal(eventsOf(res.events, 'payout').length, 2);
    assert.equal(eventsOf(res.events, 'damage').filter((e) => e.source === 'player').length, 2);
    assert.equal(eventsOf(res.events, 'enemyMove').length, 0);
  });

  test('E51: instant loseHp 3 코인을 hp 3 에서 → 패배 즉시, 정산 없음', () => {
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_hp3')) });
    s.player.hp = 3;
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(res.state.outcome, 'defeat');
    assert.equal(res.state.phase, 'over');
    assert.equal(res.state.player.hp, 0);
    assert.equal(eventsOf(res.events, 'cashoutStart').length, 0);
    assert.ok(firstEvent(res.events, 'defeat'));
  });
});

describe('RULES §3.7·§5 적 턴(E52, E53, E56, E57)', () => {
  test('E52a: 용해 4 적, 적 턴 시작 → 체력 −4(방어 무시) 후 용해 3', () => {
    const s = start();
    s.enemies[0].statuses = { melt: 4 };
    s.enemies[0].block = 5;
    const res = act(s, { type: 'cashout' });
    const melt = eventsOf(res.events, 'damage').find((e) => e.kind === 'melt');
    assert.equal(melt.target, 'e0');
    assert.equal(melt.hpLoss, 4);
    assert.equal(res.state.enemies[0].hp, 20);
    assert.equal(res.state.enemies[0].statuses.melt, 3);
  });

  test('E52b: 용해로 체력 0 → 행동 생략(승리)', () => {
    const s = start();
    s.enemies[0].statuses = { melt: 4 };
    s.enemies[0].hp = 4;
    const res = act(s, { type: 'cashout' });
    assert.equal(res.state.outcome, 'victory');
    assert.equal(eventsOf(res.events, 'enemyMove').length, 0);
    assert.equal(res.state.player.hp, 70);
  });

  test('E53a: 가시 2 플레이어, 적 3타 공격 → 적에게 2×3 비공격 피해', () => {
    const s = start({ enemies: ['EN_test_triple'] });
    s.player.statuses = { spikes: 2 };
    const res = act(s, { type: 'cashout' });
    const spikes = eventsOf(res.events, 'damage').filter((e) => e.kind === 'spikes');
    assert.equal(spikes.length, 3);
    for (const e of spikes) {
      assert.equal(e.target, 'e0');
      assert.equal(e.amount, 2);
    }
    assert.equal(res.state.enemies[0].hp, 18);
    assert.equal(res.state.player.hp, 55);
  });

  test('E53b: 플레이어 hp 0 이 되는 타 이후 가시 없음(남은 타 생략)', () => {
    const s = start({ enemies: ['EN_test_triple'] });
    s.player.statuses = { spikes: 2 };
    s.player.hp = 8; // 1타 → 3, 2타 → 0
    const res = act(s, { type: 'cashout' });
    assert.equal(res.state.outcome, 'defeat');
    const attacks = eventsOf(res.events, 'damage').filter((e) => e.source === 'e0' && e.kind === 'attack');
    assert.equal(attacks.length, 2);
    const spikes = eventsOf(res.events, 'damage').filter((e) => e.kind === 'spikes');
    assert.ok(spikes.length >= 1 && spikes.length <= 2, `가시 ${spikes.length}회`);
  });

  test('E56: 적 immune:["stun"] 에 기절 → 미부여', () => {
    const s = start({ enemies: ['EN_test_immune'], pouch: makePouch(Array(5).fill('COM_test_stun')) });
    s.rng.toss = faceState('H');
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    const blk = firstEvent(res.events, 'statusBlocked');
    assert.equal(blk.target, 'e0');
    assert.equal(blk.status, 'stun');
    assert.equal(blk.reason, 'immune');
    assert.equal('stun' in res.state.enemies[0].statuses, false);
  });

  test('E57: 적 3명에서 summon → 무시, 같은 행동의 다른 효과(방어 5)는 적용', () => {
    const s = start({ enemies: ['EN_test_summoner', 'EN_slime_slot', 'EN_slime_slot'] });
    const res = act(s, { type: 'cashout' });
    const sf = firstEvent(res.events, 'summonFailed');
    assert.equal(sf.id, 'EN_slime_slot');
    assert.equal(sf.reason, 'full');
    assert.equal(res.state.enemies.length, 3);
    assert.equal(eventsOf(res.events, 'summon').length, 0);
    assert.ok(eventsOf(res.events, 'block').some((e) => e.target === 'e0' && e.delta === 5));
    assert.equal(res.state.enemies[0].block, 5);
  });
});

describe('RULES §6.3 리토스·예지(E54, E55)', () => {
  test('E54: retoss last, hex 보유 → §6.3 정상 굴림(hex 미소비, 가장자리 가능)', () => {
    // hex 2: 토스가 1 소비해 T, 남은 hex 1 은 리토스가 소비하지 않음. 리토스 r1=1 → E.
    const s = start({ pouch: makePouch(Array(5).fill('COM_test_retoss')) });
    s.player.statuses = { hex: 2 };
    s.rng.toss = st([1]);
    const res = act(s, { type: 'toss', inst: s.hand[0].inst });
    assert.equal(tossOf(res).face, 'T');
    const rt = firstEvent(res.events, 'retoss');
    assert.equal(rt.from, 'T');
    assert.equal(rt.face, 'E');
    assert.equal(rt.r1, 1);
    assert.equal(res.state.table[0].face, 'E');
    assert.equal(res.state.player.statuses.hex, 1);
    assert.equal(res.state.rng.toss, advance(s.rng.toss, 1));
  });

  test('E55: foresight 1, 미리보기 2회 → 같은 값·스트림 불변; 토스 후 foresight 0', () => {
    const s = start();
    s.player.foresight = 1;
    s.rng.toss = st([50, 10]);
    const inst = s.hand[0].inst;
    const p1 = assertNotMutated(s, (x) => foresightPreview(C, x, inst));
    const p2 = foresightPreview(C, s, inst);
    assert.deepEqual(p1, p2);
    assert.equal(p1.length, 1);
    assert.equal(p1[0].face, 'H');
    assert.equal(p1[0].r1, 50);
    assert.equal(p1[0].r2, 10);
    const res = act(s, { type: 'toss', inst });
    assert.equal(tossOf(res).face, 'H');
    assert.equal(res.state.player.foresight, 0);
  });
});

describe('RULES §3.6·§13.2·§14 턴 종료·전투 종료·스냅샷(E58~E60)', () => {
  test('E58: 정산 후 턴 종료, retain 코인 → 손에 남음', () => {
    const s = start({ pouch: makePouch(['COM_test_retain', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    assert.ok(s.hand.some((c) => c.inst === 'k1'));
    const res = act(s, { type: 'cashout' });
    assert.equal(res.state.turn, 2);
    assert.ok(res.state.hand.some((c) => c.inst === 'k1'));
    assert.equal(eventsOf(res.events, 'coinMoved').some((e) => e.inst === 'k1' && e.reason === 'endTurn'), false);
  });

  test('E59: 전투 종료 시 temp 코인 → 주머니(pouchAdds)에 없음', () => {
    const s = start({ pouch: makePouch(['COM_test_cloner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']) });
    s.enemies[0].hp = 1;
    s.rng.toss = faceState('H');
    const r1 = act(s, { type: 'toss', inst: 'k1' });
    assert.ok(r1.state.table.some((t) => t.temp));
    const r2 = act(r1.state, { type: 'cashout' });
    assert.equal(r2.state.outcome, 'victory');
    const result = battleResult(r2.state);
    assert.equal(result.outcome, 'victory');
    assert.deepEqual(result.pouchAdds, []);
    assert.deepEqual(r2.state.pouchAdds, []);
  });

  test('E60: 스냅샷 저장→복원→동일 입력 → 상태 해시 동일', () => {
    const { state: s0 } = createBattle(C, makeSetup({ pouch: jabs(8) }));
    const actions = [
      { type: 'toss', inst: s0.hand[0].inst },
      { type: 'toss', inst: s0.hand[1].inst, call: 'T' },
      { type: 'cashout' },
    ];
    const run = (s) => {
      let cur = s;
      const evs = [];
      for (const a of actions) {
        const res = dispatch(C, cur, a);
        evs.push(res.events);
        cur = res.state;
      }
      return { cur, evs };
    };
    const a = run(s0);
    const b = run(assertJsonRoundTrip(s0));
    assert.equal(hashState(b.cur), hashState(a.cur));
    assert.deepEqual(b.evs, a.evs);
    // 중간 스냅샷에서 이어도 같다
    const mid = dispatch(C, s0, actions[0]).state;
    let cur = JSON.parse(JSON.stringify(mid));
    for (const x of actions.slice(1)) cur = dispatch(C, cur, x).state;
    assert.equal(hashState(cur), hashState(a.cur));
  });
});

describe('RULES §6.5·§10.2 스트림·AI(E61, E62)', () => {
  test('E61: 시드 12345 createStreams → toss·bust 스트림이 combat 과 다름(fnv1a 파생)', () => {
    const s = createStreams(12345);
    assert.notEqual(s.toss, s.combat);
    assert.notEqual(s.bust, s.combat);
    assert.notEqual(s.toss, s.bust);
    assert.equal(s.toss, deriveSeed(12345, 'toss'));
    assert.equal(s.bust, deriveSeed(12345, 'bust'));
  });

  test('E62: 적 reactive 규칙 playerTrip ≥ 5 참 → 그 move 선택, rng.combat 미소비', () => {
    const ai = {
      type: 'reactive',
      rules: [{ when: { var: 'playerTrip', op: '>=', value: 5 }, move: 'punish' }],
      fallback: { type: 'weighted', moves: [{ id: 'peck', w: 1 }, { id: 'guard', w: 1 }] },
    };
    const rng = scriptedRng([]); // 소비하면 RNG_EXHAUSTED
    const aiState = { sub: { hist: ['peck'] } };
    const pred = (c) => c.var === 'playerTrip' && 5 >= c.value;
    const out = chooseMove(ai, aiState, rng, pred);
    assert.equal(out.move, 'punish');
    assert.equal(out.rule, 0);
    assert.deepEqual(out.aiState, aiState);
    assert.equal(rng.getState(), 0);
  });
});

describe('RULES §13.3·§13.4·§13.5 런 수치(E63~E67)', () => {
  test('E63: 보상 코인 3택1, 주머니에 동일 ID 3장 이상 → 그 ID 는 후보 제외', async () => {
    // 픽스처 SP_glim 시작 주머니에 GLM_star_chart 4장 → 풀 common = [COM_streak_hammer] 만 남음.
    // 서로 다른 3개가 필요하므로 선택지는 정확히 {streak_hammer, mirror, third_eye}(golden_edge 는 잠김).
    const F = await fixtureContent();
    for (const seed of [1, 2, 3, 12345]) {
      let { run } = createRun(F, makeRunOptions({ seed }));
      run = dispatchRun(F, run, { type: 'selectNode', node: run.map.start[0] }).run;
      assert.equal(run.screen, 'battle');
      const r = structuredClone(run);
      const b = r.battle;
      const jabInsts = PILES.flatMap((p) => b[p]).filter((c) => c.id === 'BAS_jab').map((c) => c.inst);
      b.enemies.filter((e) => e.alive).forEach((e, i) => {
        e.hp = 1;
        toTable(b, jabInsts[i], 'H', { target: e.instId });
      });
      const res = dispatchRun(F, r, { type: 'battle', action: { type: 'cashout' } });
      assert.equal(res.run.screen, 'reward', `seed ${seed}`);
      assert.ok(!res.run.reward.coins.includes('GLM_star_chart'));
      assert.deepEqual([...res.run.reward.coins].sort(), ['COM_streak_hammer', 'RAR_third_eye', 'UNC_mirror']);
    }
  });

  test('E64: 휴식 강화 — 양면 강화된 코인은 선택 불가', async () => {
    const F = await fixtureContent();
    const pouch = { cards: makePouch(['BAS_jab', 'BAS_shell'], { up: { 0: { H: 1, T: 1 }, 1: { H: 1 } } }), nextInst: 3 };
    const opts = upgradableFaces(F, pouch);
    assert.deepEqual(opts, [{ inst: 'k2', face: 'T' }]);
    assert.throws(() => upgradeFace(F, pouch, 'k1', 'H'), { code: 'ALREADY_UPGRADED' });
  });

  test('E65: 합성 — 같은 ID 2장(한쪽 H 강화) → 1장 남고 merged, up {H:1,T:1}', async () => {
    const F = await fixtureContent();
    const pouch = { cards: makePouch(['BAS_jab', 'BAS_shell', 'BAS_jab'], { up: { 2: { H: 1 } } }), nextInst: 4 };
    const out = mergeCoins(F, pouch, 'k1', 'k3');
    assert.equal(out.cards.length, 2);
    const jab = out.cards.filter((c) => c.id === 'BAS_jab');
    assert.equal(jab.length, 1);
    assert.equal(jab[0].merged, true);
    assert.deepEqual(jab[0].up, { H: 1, T: 1 });
  });

  test('E66: 제거 가격 2회째 → 80', () => {
    assert.equal(removeCost(1), 80);
  });

  test('E67: 점수 kills 10·hp 50·gold 100·victory·timeSec 1800·dose 2 → 408', () => {
    const sc = computeScore({ kills: 10, elites: 0, bosses: 0, floors: 0, hp: 50, gold: 100, edges: 0, maxStreak: 0, victory: true, timeSec: 1800, dose: 2 });
    // parts 100+0+0+0+100+50+0+0+90 = 340 → floor(340×12/10) = 408
    assert.equal(sc.base, 340);
    assert.equal(sc.mult, 12);
    assert.equal(sc.total, 408);
  });
});

describe('RULES §9.3 패턴(E68)', () => {
  test('E68: pattern "HHT" — 테이블 T H H T 참, H H T H 거짓', () => {
    assert.equal(matchPattern('THHT', 'HHT'), true);
    assert.equal(matchPattern('HHTH', 'HHT'), false);
  });
});

describe('RULES §7 rewindTurn(E74)', () => {
  test('E74: rewindTurn 사용 후 같은 코인 토스 → 손·모조·테이블은 턴 시작 상태, rng.toss 는 진행된 상태', () => {
    const s0 = start({ relics: ['REL_test_rewind'] });
    const inst = s0.hand[0].inst;
    s0.rng.toss = faceState('H');
    const r1 = act(s0, { type: 'toss', inst });
    assert.equal(r1.state.table.length, 1);
    const r2 = act(r1.state, { type: 'useRelic', relicId: 'REL_test_rewind' });
    assert.ok(firstEvent(r2.events, 'rewind'));
    assert.deepEqual(r2.state.hand, s0.hand);
    assert.equal(r2.state.player.mojo, 3);
    assert.deepEqual(r2.state.table, []);
    assert.equal(r2.state.rng.toss, r1.state.rng.toss, '난수 상태는 되돌리지 않는다');
    assert.deepEqual(r2.state.relicUses, { REL_test_rewind: 1 });
    const r3 = act(r2.state, { type: 'toss', inst });
    assert.equal(tossOf(r3).r1, Math.floor(mulberryNext(r1.state.rng.toss).value * 100));
  });
});
