// pouch.js — 코인 주머니(계약 §9, RULES §13.4, E64~E66). 모든 함수 순수(입력 불변), 상태 JSON 직렬화 가능.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureContent, FIXTURE_IDS, makePouch, assertNotMutated, assertJsonRoundTrip, assertDeterministic } from '../helpers/index.js';
import {
  createStartingPouch, addCoin, removeCoin, upgradeFace, upgradableFaces, mergeCandidates, mergeCoins, swapFaces,
  transformCoin, reforgeFace, transformCandidates, countById, removeCost, pouchStats,
} from '../../src/shared/pouch.js';

let C;
before(async () => {
  // 시험 코인: up 에 H 만 있는 코인(T 면 강화 불가 → NOT_UPGRADABLE)
  C = await fixtureContent((raw) => {
    raw.coins.coins.push({
      id: 'COM_test_halfup', name: '반쪽', rarity: 'common', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['strike'],
      faces: { H: { payout: [{ op: 'damage', n: 4 }], text: '피해 4' }, T: { payout: [{ op: 'damage', n: 2 }], text: '피해 2' } },
      up: { H: { payout: [{ op: 'damage', n: 7 }], text: '피해 7' } },
      art: 'coin_com_test_halfup',
    });
  });
});

const P = (ids, opts) => ({ cards: makePouch(ids, opts), nextInst: ids.length + 1 });
const ids = (pouch) => pouch.cards.map((c) => c.id);
const insts = (pouch) => pouch.cards.map((c) => c.inst);

describe('§9 createStartingPouch', () => {
  test('SP_glim → species.pouch 순서대로 펼친 10장 k1..k10, nextInst 11', () => {
    const p = createStartingPouch(C, 'SP_glim');
    assert.deepEqual(ids(p), FIXTURE_IDS.starterPouch);
    assert.deepEqual(insts(p), ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10']);
    assert.equal(p.nextInst, 11);
  });

  test('모든 카드 up {H:0,T:0}, merged false, swapped·faceFrom 키 없음', () => {
    for (const c of createStartingPouch(C, 'SP_glim').cards) {
      assert.deepEqual(c.up, { H: 0, T: 0 });
      assert.equal(c.merged, false);
      assert.equal('swapped' in c, false);
      assert.equal('faceFrom' in c, false);
    }
  });

  test('결정론·JSON 왕복', () => {
    const p = assertDeterministic(() => createStartingPouch(C, 'SP_glim'));
    assertJsonRoundTrip(p);
  });

  test('알 수 없는 종족 → UNKNOWN_ID', () => {
    assert.throws(() => createStartingPouch(C, 'SP_nobody'), { code: 'UNKNOWN_ID' });
  });
});

describe('§9 addCoin / removeCoin / uid', () => {
  test('addCoin: 끝에 "k"+nextInst, nextInst +1, inst 반환', () => {
    const p0 = createStartingPouch(C, 'SP_glim');
    const { pouch, inst } = assertNotMutated(p0, (p) => addCoin(C, p, 'UNC_mirror'));
    assert.equal(inst, 'k11');
    assert.equal(pouch.cards.length, 11);
    assert.deepEqual(pouch.cards[10], { inst: 'k11', id: 'UNC_mirror', up: { H: 0, T: 0 }, merged: false });
    assert.equal(pouch.nextInst, 12);
    assertJsonRoundTrip(pouch);
  });

  test('addCoin: up·merged 옵션 반영', () => {
    const { pouch } = addCoin(C, P(['BAS_jab']), 'BAS_shell', { up: { H: 1, T: 0 } });
    assert.deepEqual(pouch.cards[1].up, { H: 1, T: 0 });
    const { pouch: p2 } = addCoin(C, P(['BAS_jab']), 'BAS_shell', { up: { H: 1, T: 1 }, merged: true });
    assert.equal(p2.cards[1].merged, true);
    assert.deepEqual(p2.cards[1].up, { H: 1, T: 1 });
  });

  test('addCoin: 저주는 up 무시(0)', () => {
    const { pouch } = addCoin(C, P(['BAS_jab']), 'CUR_lead_slug', { up: { H: 1, T: 1 } });
    assert.deepEqual(pouch.cards[1].up, { H: 0, T: 0 });
  });

  test('addCoin: 알 수 없는 코인 → UNKNOWN_ID', () => {
    assert.throws(() => addCoin(C, P(['BAS_jab']), 'COM_nope'), { code: 'UNKNOWN_ID' });
  });

  test('removeCoin: 해당 inst 만 제거, 순서 유지, nextInst 불변', () => {
    const p0 = P(['BAS_jab', 'BAS_shell', 'BAS_penny']);
    const p = assertNotMutated(p0, (x) => removeCoin(x, 'k2'));
    assert.deepEqual(insts(p), ['k1', 'k3']);
    assert.equal(p.nextInst, 4);
  });

  test('removeCoin: 없는 inst → NOT_IN_POUCH', () => {
    assert.throws(() => removeCoin(P(['BAS_jab']), 'k9'), { code: 'NOT_IN_POUCH' });
  });

  test('uid: 제거 후 추가해도 inst 재사용 없음(k12)', () => {
    let p = createStartingPouch(C, 'SP_glim');
    p = addCoin(C, p, 'UNC_mirror').pouch; // k11
    p = removeCoin(p, 'k11');
    const r = addCoin(C, p, 'UNC_mirror');
    assert.equal(r.inst, 'k12');
  });

  test('uid: 추가·제거·합성 반복 후에도 inst 전부 유일', () => {
    let p = createStartingPouch(C, 'SP_glim');
    for (let i = 0; i < 6; i++) {
      p = addCoin(C, p, i % 2 ? 'BAS_jab' : 'COM_streak_hammer').pouch;
      p = removeCoin(p, p.cards[0].inst);
    }
    p = mergeCoins(C, p, ...mergeCandidates(C, p)[0].insts.slice(0, 2));
    const all = insts(p);
    assert.equal(new Set(all).size, all.length);
    for (const i of all) assert.ok(Number(i.slice(1)) < p.nextInst);
  });

  test('countById', () => {
    const p = createStartingPouch(C, 'SP_glim');
    assert.equal(countById(p, 'BAS_jab'), 3);
    assert.equal(countById(p, 'GLM_star_chart'), 4);
    assert.equal(countById(p, 'UNC_mirror'), 0);
  });
});

describe('§9 upgradeFace / upgradableFaces (RULES §13.4, E64)', () => {
  test('upgradeFace: up[face] = 1, 다른 면 유지', () => {
    const p0 = P(['BAS_jab', 'BAS_shell']);
    const p = assertNotMutated(p0, (x) => upgradeFace(C, x, 'k2', 'T'));
    assert.deepEqual(p.cards[1].up, { H: 0, T: 1 });
    assert.deepEqual(p.cards[0].up, { H: 0, T: 0 });
    assertJsonRoundTrip(p);
  });

  test('upgradeFace: 이미 강화된 면 → ALREADY_UPGRADED', () => {
    const p = P(['BAS_jab'], { up: { 0: { H: 1 } } });
    assert.throws(() => upgradeFace(C, p, 'k1', 'H'), { code: 'ALREADY_UPGRADED' });
  });

  test('upgradeFace: face ∉ {H,T} → BAD_ARG', () => {
    assert.throws(() => upgradeFace(C, P(['BAS_jab']), 'k1', 'E'), { code: 'BAD_ARG' });
  });

  test('upgradeFace: 저주 → NOT_UPGRADABLE', () => {
    assert.throws(() => upgradeFace(C, P(['CUR_lead_slug']), 'k1', 'T'), { code: 'NOT_UPGRADABLE' });
  });

  test('upgradeFace: coin.up[face] 정의 없음 → NOT_UPGRADABLE', () => {
    assert.throws(() => upgradeFace(C, P(['COM_test_halfup']), 'k1', 'T'), { code: 'NOT_UPGRADABLE' });
  });

  test('upgradeFace: 없는 inst → NOT_IN_POUCH', () => {
    assert.throws(() => upgradeFace(C, P(['BAS_jab']), 'k7', 'H'), { code: 'NOT_IN_POUCH' });
  });

  test('upgradableFaces: 주머니 순, 코인마다 H 다음 T', () => {
    assert.deepEqual(upgradableFaces(C, P(['BAS_jab', 'BAS_shell'])), [
      { inst: 'k1', face: 'H' }, { inst: 'k1', face: 'T' }, { inst: 'k2', face: 'H' }, { inst: 'k2', face: 'T' },
    ]);
  });

  test('E64: 양면 강화 코인은 후보 없음, 한쪽 강화는 남은 면만', () => {
    const p = P(['BAS_jab', 'BAS_shell'], { up: { 0: { H: 1, T: 1 }, 1: { T: 1 } } });
    assert.deepEqual(upgradableFaces(C, p), [{ inst: 'k2', face: 'H' }]);
  });

  test('upgradableFaces: 저주·up 정의 없는 면·합성 코인 제외', () => {
    const p = P(['CUR_lead_slug', 'COM_test_halfup', 'BAS_jab'], { merged: [2] });
    assert.deepEqual(upgradableFaces(C, p), [{ inst: 'k2', face: 'H' }]);
  });
});

describe('§9 mergeCandidates / mergeCoins (RULES §13.4, E65)', () => {
  test('mergeCandidates: 2장 이상 ID, 첫 등장 순, insts 주머니 순', () => {
    const p = P(['BAS_shell', 'BAS_jab', 'BAS_penny', 'BAS_jab', 'BAS_shell', 'BAS_jab']);
    assert.deepEqual(mergeCandidates(C, p), [
      { id: 'BAS_shell', insts: ['k1', 'k5'] },
      { id: 'BAS_jab', insts: ['k2', 'k4', 'k6'] },
    ]);
  });

  test('mergeCandidates: merged 인스턴스·저주는 세지 않음', () => {
    const p = P(['BAS_jab', 'BAS_jab', 'CUR_lead_slug', 'CUR_lead_slug'], { merged: [0] });
    assert.deepEqual(mergeCandidates(C, p), []);
  });

  test('E65: 같은 ID 2장(한쪽 H 강화) → 앞선 쪽 남고 merged, up {1,1}, 다른 쪽 제거', () => {
    const p0 = P(['BAS_jab', 'BAS_shell', 'BAS_jab'], { up: { 2: { H: 1 } } });
    const p = assertNotMutated(p0, (x) => mergeCoins(C, x, 'k1', 'k3'));
    assert.deepEqual(p.cards, [
      { inst: 'k1', id: 'BAS_jab', up: { H: 1, T: 1 }, merged: true },
      { inst: 'k2', id: 'BAS_shell', up: { H: 0, T: 0 }, merged: false },
    ]);
    assert.equal(p.nextInst, 4);
    assertJsonRoundTrip(p);
  });

  test('mergeCoins: 인자 순서와 무관하게 주머니에서 앞선 inst 를 남긴다', () => {
    const p = mergeCoins(C, P(['BAS_jab', 'BAS_shell', 'BAS_jab']), 'k3', 'k1');
    assert.deepEqual(insts(p), ['k1', 'k2']);
    assert.equal(p.cards[0].merged, true);
  });

  test('mergeCoins: 오류 코드(SAME_INST, NOT_SAME_ID, ALREADY_MERGED, NOT_UPGRADABLE, NOT_IN_POUCH)', () => {
    const p = P(['BAS_jab', 'BAS_shell', 'BAS_jab', 'CUR_lead_slug', 'CUR_lead_slug']);
    assert.throws(() => mergeCoins(C, p, 'k1', 'k1'), { code: 'SAME_INST' });
    assert.throws(() => mergeCoins(C, p, 'k1', 'k2'), { code: 'NOT_SAME_ID' });
    assert.throws(() => mergeCoins(C, p, 'k4', 'k5'), { code: 'NOT_UPGRADABLE' });
    assert.throws(() => mergeCoins(C, p, 'k1', 'k9'), { code: 'NOT_IN_POUCH' });
    const pm = P(['BAS_jab', 'BAS_jab'], { merged: [0] });
    assert.throws(() => mergeCoins(C, pm, 'k1', 'k2'), { code: 'ALREADY_MERGED' });
  });
});

describe('§9 swapFaces / transformCoin / reforgeFace (리포지)', () => {
  test('swapFaces: swapped:true 추가, 다시 토글하면 키 삭제', () => {
    const p0 = P(['BAS_jab']);
    const p1 = assertNotMutated(p0, (x) => swapFaces(x, 'k1'));
    assert.equal(p1.cards[0].swapped, true);
    const p2 = swapFaces(p1, 'k1');
    assert.equal('swapped' in p2.cards[0], false);
    assert.throws(() => swapFaces(p0, 'k5'), { code: 'NOT_IN_POUCH' });
  });

  test('transformCoin: 같은 inst 유지, id 교체, up/merged/swapped/faceFrom 초기화', () => {
    let p = P(['BAS_jab', 'BAS_shell'], { up: { 0: { H: 1 } } });
    p = swapFaces(p, 'k1');
    p = reforgeFace(C, p, 'k1', 'T', 'BAS_shell');
    const out = assertNotMutated(p, (x) => transformCoin(C, x, 'k1', 'COM_streak_hammer'));
    assert.deepEqual(out.cards[0], { inst: 'k1', id: 'COM_streak_hammer', up: { H: 0, T: 0 }, merged: false });
    assert.equal(out.nextInst, 3);
  });

  test('transformCoin: 오류 코드(NOT_IN_POUCH, UNKNOWN_ID)', () => {
    const p = P(['BAS_jab']);
    assert.throws(() => transformCoin(C, p, 'k3', 'BAS_shell'), { code: 'NOT_IN_POUCH' });
    assert.throws(() => transformCoin(C, p, 'k1', 'COM_nope'), { code: 'UNKNOWN_ID' });
  });

  test('reforgeFace: faceFrom[face] = sourceId, up 유지', () => {
    const p0 = P(['BAS_shell'], { up: { 0: { T: 1 } } });
    const p = assertNotMutated(p0, (x) => reforgeFace(C, x, 'k1', 'T', 'COM_streak_hammer'));
    assert.deepEqual(p.cards[0].faceFrom, { T: 'COM_streak_hammer' });
    assert.deepEqual(p.cards[0].up, { H: 0, T: 1 });
    assert.equal(p.cards[0].id, 'BAS_shell');
    assertJsonRoundTrip(p);
  });

  test('reforgeFace: sourceId == 자기 id 면 그 키 삭제(비면 faceFrom 키 자체 없음)', () => {
    let p = reforgeFace(C, P(['BAS_shell']), 'k1', 'H', 'BAS_jab');
    p = reforgeFace(C, p, 'k1', 'H', 'BAS_shell');
    assert.equal('faceFrom' in p.cards[0], false);
  });

  test('reforgeFace: 두 면 따로 리포지 → 두 키', () => {
    let p = reforgeFace(C, P(['BAS_shell']), 'k1', 'H', 'BAS_jab');
    p = reforgeFace(C, p, 'k1', 'T', 'UNC_mirror');
    assert.deepEqual(p.cards[0].faceFrom, { H: 'BAS_jab', T: 'UNC_mirror' });
  });

  test('reforgeFace: 오류 코드(BAD_ARG, UNKNOWN_ID, NOT_IN_POUCH)', () => {
    const p = P(['BAS_shell']);
    assert.throws(() => reforgeFace(C, p, 'k1', 'E', 'BAS_jab'), { code: 'BAD_ARG' });
    assert.throws(() => reforgeFace(C, p, 'k1', 'H', 'COM_nope'), { code: 'UNKNOWN_ID' });
    assert.throws(() => reforgeFace(C, p, 'k4', 'H', 'BAS_jab'), { code: 'NOT_IN_POUCH' });
  });
});

describe('§9 transformCandidates', () => {
  test('common 코인 → 같은 희귀도 풀 − 자신(종족 코인 포함)', () => {
    assert.deepEqual(transformCandidates(C, 'COM_streak_hammer', { speciesId: 'SP_glim' }), ['GLM_star_chart', 'COM_test_halfup']); // before() 가 추가한 common 시험 코인도 풀에 포함(계약 §9)
  });

  test('basic 코인 → common 풀, speciesId null 이면 종족 코인 제외', () => {
    assert.deepEqual([...transformCandidates(C, 'BAS_jab', { speciesId: 'SP_glim' })].sort(), ['COM_streak_hammer', 'COM_test_halfup', 'GLM_star_chart']); // before() 의 시험 코인 포함
    assert.deepEqual(transformCandidates(C, 'BAS_jab'), ['COM_streak_hammer', 'COM_test_halfup']);
  });

  test('rarity 지정 → 그 희귀도, 잠긴 코인은 해금 시에만(coins.json 순: third_eye → golden_edge)', () => {
    assert.deepEqual(transformCandidates(C, 'BAS_jab', { rarity: 'rare' }), ['RAR_third_eye']);
    assert.deepEqual(transformCandidates(C, 'BAS_jab', { rarity: 'rare', unlockedCoins: ['RAR_golden_edge'] }), ['RAR_third_eye', 'RAR_golden_edge']);
  });

  test('저주 코인 → []', () => {
    assert.deepEqual(transformCandidates(C, 'CUR_lead_slug', { speciesId: 'SP_glim' }), []);
  });
});

describe('§9 removeCost (RULES §13.4, E66)', () => {
  test('0회 → 60, 1회(2회째 제거) → 80, 5회 → 160', () => {
    assert.equal(removeCost(0), 60);
    assert.equal(removeCost(1), 80);
    assert.equal(removeCost(5), 160);
  });

  test('상수 K 를 주면 그 값으로', () => {
    assert.equal(removeCost(2, { ...C.constants, REMOVE_BASE: 10, REMOVE_STEP: 5 }), 20);
  });
});

describe('§9 pouchStats', () => {
  test('SP_glim 시작 주머니 통계', () => {
    const s = pouchStats(C, createStartingPouch(C, 'SP_glim'));
    assert.equal(s.size, 10);
    assert.deepEqual(s.byRarity, { basic: 6, curse: 0, common: 4, uncommon: 0, rare: 0 });
    assert.deepEqual(s.byTag, { strike: 3, guard: 2, luck: 5, trick: 0, combo: 0, trip: 0, vision: 0, edge: 0 });
    assert.equal(s.upgradedFaces, 0);
    assert.equal(s.merged, 0);
    assert.equal(s.curses, 0);
    assert.equal(s.avgCost, 0.5); // (1×3 + 1×2 + 0 + 0×4) / 10
    assert.equal(s.avgHeads, 54); // floor((50×6 + 60×4) / 10)
    assert.equal(s.edgeCoins, 0);
  });

  test('강화 면·저주·가장자리 코인 반영', () => {
    let p = upgradeFace(C, createStartingPouch(C, 'SP_glim'), 'k1', 'H');
    p = addCoin(C, p, 'CUR_lead_slug').pouch;
    p = addCoin(C, p, 'RAR_golden_edge').pouch;
    const s = pouchStats(C, p);
    assert.equal(s.size, 12);
    assert.equal(s.upgradedFaces, 1);
    assert.equal(s.curses, 1);
    assert.equal(s.byRarity.curse, 1);
    assert.equal(s.byRarity.rare, 1);
    assert.equal(s.edgeCoins, 1);
  });

  test('합성 카운트', () => {
    const p = mergeCoins(C, createStartingPouch(C, 'SP_glim'), 'k1', 'k2');
    const s = pouchStats(C, p);
    assert.equal(s.size, 9);
    assert.equal(s.merged, 1);
  });

  test('빈 주머니 → size 0, avgCost 0', () => {
    const s = pouchStats(C, { cards: [], nextInst: 1 });
    assert.equal(s.size, 0);
    assert.equal(s.avgCost, 0);
  });

  test('pouchStats 는 입력 불변·JSON 직렬화 가능', () => {
    const p = createStartingPouch(C, 'SP_glim');
    assertJsonRoundTrip(assertNotMutated(p, (x) => pouchStats(C, x)));
  });
});
