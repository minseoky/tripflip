// FX48-3: 다수 적 정산 미리보기의 적별 받을 피해·초과분 == 실제 정산(미리보기=실제, FX28 방침).
// 실제 data/v2 콘텐츠로 무작위 다수 적 전투 상태 1,000개를 만든다. 규칙(왼쪽부터 한 적씩)은 바꾸지 않는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2 } from '../../helpers/v2.js';
import { mulberry32 } from '../../../src/client/gfx/dissolve.js';

const C = contentV2();
const NORMAL = C.listEnemies().filter((e) => e.kind === 'normal').map((e) => e.id);
const COINS = C.listCoins().filter((c) => c.rarity !== 'curse' && !(c.tags || []).includes('curse')).map((c) => c.id);

/** 판에 코인 2~5장이 놓인 상태(터지면 건너뜀). */
function randomState(rnd) {
  const n = 2 + Math.floor(rnd() * 2);
  const enemies = Array.from({ length: n }, () => NORMAL[Math.floor(rnd() * NORMAL.length)]);
  const ids = Array.from({ length: 8 }, () => COINS[Math.floor(rnd() * COINS.length)]);
  let s = startV2(V, C, { seed: Math.floor(rnd() * 1e9), pouch: makePouchV2(ids), enemies }, (x) => {
    for (const e of x.enemies) { e.hp = 3 + Math.floor(rnd() * 20); e.maxHp = Math.max(e.maxHp, e.hp); }
  });
  const want = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < want; k++) {
    const hand = s.hand.filter((c) => V.canToss(C, s, c.inst).ok);
    if (!hand.length || s.phase !== 'toss' || s.pending) break;
    const r = V.dispatch(C, s, { type: 'toss', inst: hand[Math.floor(rnd() * hand.length)].inst });
    if (r.events.some((e) => e.t === 'bust')) return null;
    s = r.state;
  }
  return s.table.length >= 2 && !s.pending && s.phase === 'toss' ? s : null;
}

/** 실제 정산 이벤트에서 적별 체력 피해·초과를 독립적으로 다시 센다(event.hp = 맞은 뒤 체력). */
function actual(s0) {
  const r = V.dispatch(C, structuredClone(s0), { type: 'cashout' });
  const hp = new Map(s0.enemies.map((e) => [e.instId, e.hp]));
  const out = new Map(s0.enemies.filter((e) => e.alive).map((e) => [e.instId, { dealt: 0, overkill: 0 }]));
  const perCoin = new Map();
  for (const ev of r.events) {
    if (ev.t === 'cashoutEnd') break;
    if (ev.t !== 'damage' || ev.source !== 'player' || ev.target === 'player' || !out.has(ev.target)) continue;
    const before = hp.get(ev.target);
    const dealt = before - ev.hp;
    const o = out.get(ev.target);
    o.dealt += dealt;
    o.overkill += ev.hpLoss - dealt;
    hp.set(ev.target, ev.hp);
    if (ev.inst) perCoin.set(ev.inst, (perCoin.get(ev.inst) || 0) + ev.hpLoss - dealt);
  }
  return { out, perCoin };
}

describe('FX48 다수 적 초과 피해 미리보기', () => {
  test('리뷰어 사례: 체력 7 적 둘, 피해 16·22 코인 각 한 장 → 적별 −7 처치, 초과 9·15', () => {
    let s = startV2(V, C, { pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), enemies: ['EN_slime_slot', 'EN_slime_slot'] }, (x) => {
      for (const e of x.enemies) { e.hp = 7; e.maxHp = 7; e.block = 0; }
    });
    s.table = [
      { inst: 't1', id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, face: 'H', heatAdded: 0, bonus: 0, order: 1, target: null },
      { inst: 't2', id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, face: 'H', heatAdded: 0, bonus: 0, order: 2, target: null },
    ];
    s.player.heat = 0;
    s.modifiers.payoutBonus = 0;
    // 피해를 16·22 로: 배수 대신 보너스로 맞춘다(jab H = 6)
    s.table[0].bonus = 10;
    s.table[1].bonus = 16;
    const pv = V.cashoutPreview(C, s);
    assert.equal(pv.enemies.length, 2);
    assert.deepEqual(pv.enemies.map((e) => [e.dealt, e.killed, e.overkill]), [[7, true, 9], [7, true, 15]]);
    assert.deepEqual(pv.coins.map((c) => [c.kills, c.overkill]), [[1, 9], [1, 15]]);
    assert.equal(pv.lethal, true);
  });

  test('무작위 다수 적 전투 1,000개: 미리보기 적별 피해·초과 == 실제 정산', () => {
    const rnd = mulberry32(48);
    let n = 0;
    let withOver = 0;
    let guard = 0;
    while (n < 1000 && guard++ < 20000) {
      const s = randomState(rnd);
      if (!s) continue;
      const pv = V.cashoutPreview(C, s);
      const { out, perCoin } = actual(s);
      for (const e of pv.enemies) {
        const a = out.get(e.instId);
        assert.equal(e.dealt, a.dealt, `#${n} ${e.instId} 받을 피해`);
        assert.equal(e.overkill, a.overkill, `#${n} ${e.instId} 초과`);
      }
      for (const c of pv.coins) assert.equal(c.overkill, perCoin.get(c.inst) || 0, `#${n} ${c.inst} 코인 초과`);
      if (pv.enemies.some((e) => e.overkill > 0)) withOver++;
      n++;
    }
    assert.equal(n, 1000);
    assert.ok(withOver >= 50, `초과가 생기는 상태가 충분히 섞여야 한다(${withOver})`);
  });
});
