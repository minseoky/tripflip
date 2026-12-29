// FX65: 피해 이벤트 → 타격 연출 배정(순수). 코인 inst·면 분리·잭팟 면·유물/소모품 역추적·가시 반격·적→플레이어·단계 경계.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveHitFx, levelOf, hitFxTableOf, lastSource, hitIndexOf } from '../../src/client/battle/v2/hitfx/resolve.js';

const TABLE = JSON.parse(fs.readFileSync(new URL('../../data/v2/hit_fx.json', import.meta.url), 'utf8'));
const COINS = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8'));
const dmg = (o = {}) => ({ t: 'damage', source: 'player', target: 'e1', amount: 8, blocked: 0, hpLoss: 8, hp: 20, kind: 'attack', hits: 1, inst: 'c1', ...o });
const run = (events, index, coins = { c1: { id: 'BAS_jab' } }) => resolveHitFx(events[index], { table: TABLE, events, index, coinOf: (i) => coins[i] || null });

describe('levelOf — 피해량 4단계 경계(§3.4)', () => {
  const L = (hpLoss, o = {}) => levelOf({ hpLoss, amount: hpLoss, blocked: 0, hp: 50, ...o });
  test('4/5 · 14/15 · 19/20(방어 포함 amount) · 29/30 · 처치', () => {
    assert.equal(L(1), 'small'); assert.equal(L(4), 'small');
    assert.equal(L(5), 'normal'); assert.equal(L(14), 'normal');
    assert.equal(L(15), 'big'); assert.equal(L(29), 'big');
    assert.equal(L(30), 'crit');
    assert.equal(levelOf({ hpLoss: 5, blocked: 15, amount: 20, hp: 9 }), 'big', 'amount ≥ 20 → 큼');
    assert.equal(levelOf({ hpLoss: 5, blocked: 14, amount: 19, hp: 9 }), 'normal');
    assert.equal(L(3, { hp: 0 }), 'crit', '처치 → 치명');
  });
  test('전부 막힘 = blocked, 피해 0 = null', () => {
    assert.equal(levelOf({ hpLoss: 0, blocked: 6, amount: 6 }), 'blocked');
    assert.equal(levelOf({ hpLoss: 0, blocked: 0, amount: 0 }), null);
  });
});

describe('resolveHitFx — 배정', () => {
  test('코인 inst → 배정표(기본 코인 네온 잽 = blunt.neon)', () => {
    const r = run([dmg()], 0);
    assert.equal(r.fx, 'blunt'); assert.equal(r.tone, 'neon'); assert.equal(r.pitch, 2); assert.equal(r.level, 'normal');
    assert.deepEqual(r.source, { type: 'coin', id: 'BAS_jab' });
  });
  test('면 분리 코인(H/T): payout 이벤트의 face 로 갈린다', () => {
    const id = Object.keys(TABLE.coins).find((k) => !TABLE.coins[k].fx && TABLE.coins[k].H && TABLE.coins[k].T && TABLE.coins[k].H.fx !== TABLE.coins[k].T.fx) || Object.keys(TABLE.coins).find((k) => !TABLE.coins[k].fx);
    const ent = TABLE.coins[id];
    for (const f of ['H', 'T']) {
      const ev = [{ t: 'payout', inst: 'c1', id, face: f, mult: 1 }, dmg()];
      const r = run(ev, 1, { c1: { id } });
      const want = ent[f] || ent[f === 'H' ? 'T' : 'H'];
      if (want.fx === 'default') assert.equal(r, null); else assert.equal(r.fx, want.fx);
      assert.equal(r.face, f);
    }
  });
  test('잭팟 면(J): 배정 원형 유지 + jackpot 덧씌움, 단계는 최소 큼, 소리 교체는 호출부', () => {
    const ev = [{ t: 'payout', inst: 'c1', id: 'BAS_jab', face: 'J', mult: 1 }, dmg({ hpLoss: 3, amount: 3 })];
    const r = run(ev, 1);
    assert.equal(r.fx, 'blunt'); assert.equal(r.jackpot, true); assert.equal(r.level, 'big');
    const n = run([{ t: 'payout', inst: 'c1', face: 'H' }, dmg()], 1);
    assert.equal(n.jackpot, false);
  });
  test('유물: 직전 trigger{source:relic}, 소모품: itemUsed 역추적', () => {
    const relic = [{ t: 'trigger', owner: 'player', source: 'relic', id: 'REL_eel_coil', on: 'x' }, dmg({ inst: null, target: 'e2' })];
    const r = run(relic, 1);
    assert.equal(r.fx, 'shock'); assert.equal(r.tone, 'eel'); assert.deepEqual(r.source, { type: 'relic', id: 'REL_eel_coil' });
    const item = [{ t: 'itemUsed', slot: 0, id: 'ITM_firecracker' }, dmg({ inst: null })];
    const it = run(item, 1);
    assert.equal(it.fx, 'burst'); assert.equal(it.tone, 'cracker');
  });
  test('출처가 끊기면(turnStart·toss 를 먼저 만남) 종족 패시브·알 수 없는 출처 → null(기존 연출)', () => {
    assert.equal(run([dmg({ inst: null })], 0), null);
    assert.equal(run([{ t: 'trigger', source: 'relic', id: 'REL_eel_coil' }, { t: 'toss', inst: 'c9' }, dmg({ inst: null })], 2), null);
    assert.equal(lastSource([{ t: 'turnStart' }, dmg({ inst: null })], 1), null);
  });
  test('가시 반격(kind spikes) → spike.reflect, 크기·소리는 표의 pitch', () => {
    const r = run([dmg({ kind: 'spikes', source: 'e1', target: 'player', inst: null, hpLoss: 2, amount: 2 })], 0);
    assert.equal(r.fx, 'spike'); assert.equal(r.tone, 'reflect'); assert.equal(r.pitch, -2);
  });
  test('적 → 플레이어·터짐·녹음·nonAttack·자해 → null', () => {
    assert.equal(run([dmg({ target: 'player', source: 'e1', inst: null })], 0), null);
    assert.equal(run([dmg({ kind: 'bust', target: 'player' })], 0), null);
    assert.equal(run([dmg({ kind: 'melt' })], 0), null);
    assert.equal(run([dmg({ kind: 'nonAttack' })], 0), null);
    assert.equal(run([dmg({ kind: 'loseHp' })], 0), null);
  });
  test('미배정·default·피해 0·알 수 없는 코인 → null(기존 연출 = 회귀 0)', () => {
    assert.equal(run([dmg()], 0, { c1: { id: 'NO_SUCH_COIN' } }), null);
    assert.equal(run([dmg({ hpLoss: 0, amount: 0 })], 0), null);
    assert.equal(run([dmg()], 0, {}), null);
    assert.equal(resolveHitFx(dmg(), { table: null, events: [], index: 0, coinOf: () => ({ id: 'BAS_jab' }) }), null);
  });
  test('다단 히트: 몇 번째 타인지(연속된 같은 source·inst·target)', () => {
    const ev = [dmg({ hits: 3 }), dmg({ hits: 3 }), dmg({ hits: 3 })];
    assert.deepEqual(hitIndexOf(ev, 0, ev[0]), { i: 0, n: 3 });
    assert.deepEqual(hitIndexOf(ev, 2, ev[2]), { i: 2, n: 3 });
    assert.deepEqual(hitIndexOf([dmg()], 0, dmg()), { i: 0, n: 1 });
  });
  test('전부 막힌 피해는 blocked 단계로 배정은 유지', () => {
    const r = run([dmg({ hpLoss: 0, blocked: 8, amount: 8 })], 0);
    assert.equal(r.level, 'blocked'); assert.equal(r.fx, 'blunt');
  });
});

describe('배정표 로더 가드', () => {
  test('hitFxTableOf: ctx.raw2.hit_fx / 표 자체 / 깨진 모양', () => {
    assert.equal(hitFxTableOf({ raw2: { hit_fx: TABLE } }), TABLE);
    assert.equal(hitFxTableOf(TABLE), TABLE);
    assert.equal(hitFxTableOf(null), null);
    assert.equal(hitFxTableOf({ raw2: {} }), null);
    assert.equal(hitFxTableOf({ archetypes: {}, }), null);
  });
  test('실제 코인 데이터와 어긋나지 않는다: 표의 코인 id 가 coins.json 에 전부 있다', () => {
    const ids = new Set((COINS.coins || COINS).map((c) => c.id));
    for (const id of Object.keys(TABLE.coins)) assert.ok(ids.has(id), id);
  });
});
