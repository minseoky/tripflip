// FX31: data/v2/status_spec.json(상태·지속 키워드 정본)이 엔진 상수·RULES_V2.md 표·battle.js 감소 처리와 같은 값인지 대조.
// 어느 한쪽이 바뀌면 실패한다 — 문구(keywords.json·툴팁)가 이 spec 을 따르므로 spec 이 곧 "화면에 쓰는 규칙" 이다.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstEvent } from '../../helpers/index.js';
import { loadV2, v2Raw, startV2, tossAs, handInst, applyOp } from '../../helpers/v2.js';

const rd = (p) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const SPEC = JSON.parse(rd('data/v2/status_spec.json'));
const DECAYS = ['none', 'playerTurnEnd -1', 'afterEnemyAction -1', 'tick', 'battleEnd', 'turnChange', 'cashout'];

let V;
let C;
describe('FX31 · status_spec ↔ 엔진', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });
  const endTurn = (s) => V.dispatch(C, s, { type: 'cashout' });

  test('상태 8종 전부, 같은 키 집합', () => {
    assert.deepEqual(Object.keys(SPEC.statuses).sort(), [...V.STATUS_KEYS].sort());
  });

  test('필수 필드·어휘', () => {
    for (const [k, s] of Object.entries({ ...SPEC.statuses, ...SPEC.keywords })) {
      for (const f of ['unit', 'decay', 'scope', 'persistsAcrossBattles', 'span']) assert.ok(f in s, `${k}.${f}`);
      assert.ok(DECAYS.includes(s.decay), `${k}.decay=${s.decay}`);
      assert.ok(['player', 'enemy', 'both'].includes(s.scope), `${k}.scope`);
      assert.equal(typeof s.persistsAcrossBattles, 'boolean');
      assert.ok(['영구', '전투 동안', '턴마다 −1', '턴마다 −3', '턴마다 사라짐', '한 번 쓰면 사라짐', '정산하면 끝', '정산하면 사라짐', '토스마다', '열기에 따라'].includes(s.span), `${k}.span=${s.span}`);
    }
    for (const [k, s] of Object.entries(SPEC.statuses)) assert.equal(s.source.length, 3, `${k}: 획득처 3개`);
  });

  test('상한(cap)·하한 = STATUS_RANGE', () => {
    for (const k of V.STATUS_KEYS) {
      assert.equal(SPEC.statuses[k].cap, V.STATUS_RANGE[k][1], `${k}.cap`);
      if (SPEC.statuses[k].min !== undefined) assert.equal(SPEC.statuses[k].min, V.STATUS_RANGE[k][0], `${k}.min`);
    }
  });

  test('scope: 플레이어 전용 = PLAYER_ONLY_STATUSES, 나머지는 both', () => {
    for (const k of V.STATUS_KEYS) assert.equal(SPEC.statuses[k].scope, V.PLAYER_ONLY_STATUSES.includes(k) ? 'player' : 'both', k);
  });

  test('decay: PLAYER_DECAY·ENEMY_DECAY·용해 틱과 일치', () => {
    for (const k of V.STATUS_KEYS) {
      const s = SPEC.statuses[k];
      if (k === 'melt') { assert.equal(s.decay, 'tick'); continue; }
      assert.equal(s.decay, V.PLAYER_DECAY.includes(k) ? 'playerTurnEnd -1' : 'none', `${k}.decay`);
      assert.equal(s.enemyDecay ?? null, V.ENEMY_DECAY.includes(k) ? 'afterEnemyAction -1' : null, `${k}.enemyDecay`);
    }
  });

  test('persistsAcrossBattles=false: 새 전투의 상태는 비어 있다(시작 값은 패시브·유물·이벤트가 부여)', () => {
    const s = startV2(V, C, { enemies: ['EN_idle'] });
    assert.deepEqual(s.player.statuses, {});
    for (const st of Object.values(SPEC.statuses)) assert.equal(st.persistsAcrossBattles, false);
  });

  test('축복·징크스 겹당 %p = BLESS_PCT, 앞면 확률 가산·5~95 고정', () => {
    const K = V.DEFAULT_CONSTANTS_V2;
    assert.equal(SPEC.statuses.blessed.perStack, K.BLESS_PCT);
    assert.equal(SPEC.statuses.jinx.perStack, -K.BLESS_PCT);
    assert.equal(SPEC.statuses.blessed.unit, '%p');
    for (const n of [1, 3, 6]) assert.equal(V.headsChance({ heads: 50 }, { blessed: n }, K), Math.min(K.P_MAX, 50 + SPEC.statuses.blessed.perStack * n));
    for (const n of [1, 3, 6]) assert.equal(V.headsChance({ heads: 50 }, { jinx: n }, K), Math.max(K.P_MIN, 50 + SPEC.statuses.jinx.perStack * n));
    assert.equal(V.headsChance({ heads: 90 }, { blessed: 6 }, K), K.P_MAX);
    assert.equal(V.headsChance({ heads: 10 }, { jinx: 6 }, K), K.P_MIN);
  });

  test('실제 토스: 축복 3겹이면 앞면 60% 코인이 90%', () => {
    const b = startV2(V, C, {}, (x) => { x.player.statuses.blessed = 3; });
    const base = startV2(V, C, {});
    const hb = firstEvent(tossAs(V, C, b, handInst(b), 'H').events, 'toss').pH;
    const h0 = firstEvent(tossAs(V, C, base, handInst(base), 'H').events, 'toss').pH;
    assert.equal(hb - h0, 3 * SPEC.statuses.blessed.perStack);
  });

  test('턴 종료 감소: playerTurnEnd −1 인 상태만 1 줄고, 힘·가시는 그대로', () => {
    const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { Object.assign(x.player.statuses, { blessed: 3, jinx: 2, ember: 2, weak: 2, vulnerable: 2, strength: 2, spikes: 2 }); });
    const st = endTurn(s).state.player.statuses;
    for (const k of ['blessed', 'jinx', 'ember', 'weak', 'vulnerable']) assert.equal(st[k], 1 + (k === 'blessed' ? 1 : 0), k);
    assert.equal(st.strength, 2);
    assert.equal(st.spikes, 2);
  });

  test('약화 ×3/4 · 취약 ×3/2 (spec perStack)', () => {
    assert.equal(V.attackDamage(20, { weak: 1 }), Math.floor(20 * SPEC.statuses.weak.perStack));
    assert.equal(V.attackDamage(20, { vulnerable: 1 }), Math.floor(20 * SPEC.statuses.vulnerable.perStack));
    assert.equal(V.blockGain(20, { weak: 1 }), Math.floor(20 * SPEC.statuses.weak.perStack));
    assert.equal(V.attackDamage(20, { weak: 5 }), V.attackDamage(20, { weak: 1 }), '겹이 많아도 같다');
  });

  test('힘 +n(1타마다)', () => {
    assert.equal(V.attackDamage(6, { strength: 2 }), 6 + 2 * SPEC.statuses.strength.perStack);
  });

  test('용해: 소유자 턴 시작에 −n(방어 무시) 후 n−1', () => {
    const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { x.player.statuses.melt = 3; x.player.block = 9; });
    const hp0 = s.player.hp;
    const r = endTurn(s).state; // 적 턴 → 내 턴 시작에 용해 틱
    assert.equal(hp0 - r.player.hp, 3, '방어 9 가 있어도 −3');
    assert.equal(r.player.statuses.melt, 2);
  });

  test('불씨: 턴 종료에 −1 하고, 그 값이 다음 턴 시작 열기에 더해진다', () => {
    const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { x.player.statuses.ember = 3; x.player.heat = 6; });
    const r = endTurn(s).state;
    assert.equal(r.player.statuses.ember, 2);
    assert.equal(r.player.heat, Math.max(0, 6 - V.DEFAULT_CONSTANTS_V2.HEAT_DECAY_FLAT) + 2);
  });

  test('상한: 축복 6 · 징크스 6 · 불씨 5', () => {
    const s = startV2(V, C);
    const r = V.resolveEffects(C, s, [applyOp('blessed', 99), applyOp('jinx', 99), applyOp('ember', 99)]);
    for (const k of ['blessed', 'jinx', 'ember']) assert.equal(r.state.player.statuses[k], SPEC.statuses[k].cap, k);
  });

  test('RULES_V2.md 상태 표: 범위·감소 열이 spec 과 같다', () => {
    const md = rd('docs/RULES_V2.md');
    for (const k of V.STATUS_KEYS) {
      const row = md.split('\n').find((l) => new RegExp(`^\\| ${k} `).test(l));
      assert.ok(row, `${k} 행`);
      const cells = row.split('|').map((c) => c.trim());
      const range = /(-?\d+)\.\.(\d+)/.exec(cells[4]);
      assert.equal(Number(range[2]), SPEC.statuses[k].cap, `${k} 범위`);
      const dec = cells[3];
      const s = SPEC.statuses[k];
      if (s.decay === 'none') assert.match(dec, /없음/, `${k} 감소`);
      else if (s.decay === 'tick') assert.match(dec, /틱/, `${k} 감소`);
      else assert.match(dec, /턴 종료|적 행동 뒤|같음/, `${k} 감소`);
      if (k === 'blessed' || k === 'jinx') assert.match(cells[2], new RegExp(`${s.perStack > 0 ? '\\+' : '−'}${Math.abs(s.perStack)}%p`), `${k} %p`);
    }
  });

  test('키워드 spec 수치 = 엔진 상수(열기·판·잭팟·방어 유지)', () => {
    const K = V.DEFAULT_CONSTANTS_V2;
    const kw = SPEC.keywords;
    assert.equal(kw.heat.cap, K.HEAT_MAX);
    assert.equal(kw.heat.decayBy, K.HEAT_DECAY_FLAT);
    assert.equal(kw.table.cap, K.TABLE_MAX);
    assert.equal(kw.clone.cap, K.TABLE_MAX);
    assert.equal(kw.jackpot.base, K.JACKPOT_BASE);
    assert.equal(kw.jackpot.cap, K.JACKPOT_MAX);
    assert.equal(kw.mult.cap, K.MULT_PCT[K.HEAT_MAX] / 100);
    assert.equal(kw.block.keepPct, V.MODIFIER_DEFAULTS.keepBlockPct);
    for (const k of Object.keys(kw)) assert.ok(JSON.parse(rd('data/v2/keywords.json')).keywords.some((x) => x.id === k), `keywords.json 에 ${k}`);
  });

  test('대표 획득처 3개는 실제 데이터에 있고 그 상태를 부여한다', () => {
    const FILE = { coin: ['coins.json', 'coins'], relic: ['relics.json', 'relics'], item: ['items.json', 'items'], species: ['species.json', 'species'], enemy: ['enemies.json', 'enemies'], boss: ['bosses.json', 'bosses'] };
    for (const [k, s] of Object.entries(SPEC.statuses)) {
      for (const src of s.source) {
        const [kind, id] = src.split(':');
        const [file, key] = FILE[kind];
        const raw = JSON.parse(rd(`data/v2/${file}`));
        const it = (raw[key] || raw).find((x) => x.id === id);
        assert.ok(it, `${k}: ${src} 없음`);
        assert.match(JSON.stringify(it), new RegExp(`"status":"${k}"`), `${k}: ${src} 가 ${k} 를 부여하지 않음`);
      }
    }
  });
});
