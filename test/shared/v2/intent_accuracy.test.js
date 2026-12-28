// FX28: 예고 = 실제 행동 · 페이즈 전환 스킵 · 소환 보스 본체 처치 · 정산 미리보기 = 실제 정산.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2 } from '../../helpers/v2.js';
import { auditEnemy } from '../../../tools/fx28_repro.mjs';

const C = contentV2();
const ALL = [...C.listEnemies({ kind: 'normal' }), ...C.listEnemies({ kind: 'elite' }), ...C.listEnemies({ kind: 'boss' })].map((e) => e.id);
const VARIANTS = [
  {}, { playerStatus: { vulnerable: 2 } }, { enemyStrength: 2 }, { scale: { bossDmgPct: 130 } },
  { playerStatus: { vulnerable: 1, weak: 1 }, enemyStrength: 1 },
];

describe('FX28 예고 수치 == 실제 실행(적 전수 × 막/난이도 × 상태)', () => {
  test('예고된 피해 합계가 그 적 턴에 실제로 들어간 피해와 같다, 행동도 바뀌지 않는다', () => {
    let turns = 0;
    for (const id of ALL) {
      for (const v of VARIANTS) {
        let r;
        try { r = auditEnemy(id, 2, v); } catch { continue; } // 단독으로 만들 수 없는 구성원은 건너뛴다
        turns += r.stats.turns;
        assert.deepEqual(r.mismatches, [], `${id} ${JSON.stringify(v)}`);
      }
    }
    assert.ok(turns > 1000);
  });

  test('같은 행동 안에서 취약을 먼저 걸고 때리면 예고에 ×3/2 가 들어 있다(등불 해파리)', () => {
    const s = startV2(V, C, { enemies: ['EN_lantern_jelly'] });
    assert.equal(V.intentView(C, s, 'e0').damage, 6); // (4)×3/2
  });

  test('방어 예고는 약화(×3/4)를 반영한다', () => {
    const s = startV2(V, C, { enemies: ['EN_mush_knight'] }, (x) => { x.enemies[0].statuses.weak = 1; });
    assert.equal(s.enemies[0].intent.move, 'guard'); // 방어 6 + 공격 5
    const v = V.intentView(C, s, 'e0');
    assert.equal(v.parts.find((p) => p.kind === 'defend').n, Math.floor((6 * 3) / 4));
    assert.equal(v.damage, Math.floor((5 * 3) / 4));
  });
});

describe('FX28 페이즈 전환 스킵', () => {
  const croupier = () => startV2(V, C, { enemies: ['BOSS_slime_croupier'], player: { hp: 400, maxHp: 400 } });
  // 체력을 임계 바로 위로 두고, 한 번의 정산으로 넘기게 한다
  const nearPhase = (hp) => {
    let s = croupier();
    s = structuredClone(s);
    s.enemies[0].hp = hp;
    return s;
  };
  const tossCash = (s) => {
    const inst = s.hand.find((c) => c.id === 'BAS_jab').inst;
    const toss = (st, face) => {
      const t = structuredClone(st);
      t.rng.toss = globalThis.__forceH ? t.rng.toss : t.rng.toss;
      return V.dispatch(C, t, { type: 'toss', inst }).state;
    };
    return V.dispatch(C, toss(s), { type: 'cashout' });
  };

  test('정산으로 임계를 넘으면 그 턴 적은 행동하지 않고(phaseSkip), 새 단계 첫 행동은 다음 턴에 실행된다', () => {
    const base = nearPhase(49); // 최대 93 의 50% = 46.5 이하에서 전환
    const r = tossCash(base);
    const ev = r.events;
    const ph = ev.find((e) => e.t === 'phase');
    if (!ph) return; // 이 시드에서 피해가 모자라면 전환이 없다 — 아래 강제 시나리오가 본 검증
    assert.ok(ev.some((e) => e.t === 'phaseSkip'));
    assert.ok(!ev.some((e) => e.t === 'enemyMove' && e.instId === 'e0'));
    assert.equal(r.state.enemies[0].phaseSkip, undefined);
  });

  test('강제 시나리오: 체력 1 단위로 임계 직전 → 전환 턴 스킵 → 다음 턴 새 패턴·세이브 복원·결정성', () => {
    let s = nearPhase(56);
    s = V.dispatch(C, s, { type: 'toss', inst: s.hand.find((c) => c.id === 'BAS_jab').inst }).state;
    s = structuredClone(s);
    s.enemies[0].hp = 49; // 정산 전에 임계 아래로(전환은 정산 중 피해 훅이 잡는다)
    const t1 = V.dispatch(C, s, { type: 'cashout' });
    const phase = t1.events.find((e) => e.t === 'phase');
    assert.ok(phase, '정산 피해로 단계 전환');
    assert.ok(t1.events.some((e) => e.t === 'phaseSkip' && e.instId === 'e0'));
    assert.ok(!t1.events.some((e) => e.t === 'enemyMove' && e.instId === 'e0'), '전환 턴에는 행동하지 않는다');
    assert.ok(!t1.events.some((e) => e.t === 'damage' && e.source === 'e0' && e.target === 'player'));
    // 전환 직후 예고는 새 단계 첫 행동(칩 던지기)이고, 다음 턴 예고에는 phaseSkip 표식이 없다
    const nowIntent = V.intentView(C, t1.state, 'e0');
    assert.equal(nowIntent.phaseSkip, undefined);
    assert.equal(t1.state.enemies[0].intent.move, 'chip');
    // 세이브 복원: 직렬화 왕복 후 같은 결과(결정성)
    const copy = JSON.parse(JSON.stringify(t1.state));
    const a = V.dispatch(C, t1.state, { type: 'cashout' });
    const b = V.dispatch(C, copy, { type: 'cashout' });
    assert.deepEqual(a.events, b.events);
    assert.ok(a.events.some((e) => e.t === 'enemyMove' && e.instId === 'e0' && e.move === 'chip'), '다음 턴에 새 패턴 실행');
  });

  test('정산 직전 상태에서 전환 예정이면 cashoutPreview.phaseShift 에 오르고 예고 칩이 phaseSkip 이 된다', () => {
    let s = nearPhase(56);
    s = V.dispatch(C, s, { type: 'toss', inst: s.hand.find((c) => c.id === 'BAS_jab').inst }).state;
    s = structuredClone(s);
    s.enemies[0].hp = 49;
    const pv = V.cashoutPreview(C, s);
    assert.deepEqual(pv.phaseShift, ['e0']);
    s.enemies[0].hp = 100;
    assert.deepEqual(V.cashoutPreview(C, s).phaseShift, []);
  });

  test('한 번에 두 단계를 건너뛰지 않는다(연속 전환은 턴마다 하나)', () => {
    const house = startV2(V, C, { enemies: ['BOSS_the_house'], player: { hp: 400, maxHp: 400 } });
    const s = structuredClone(house);
    s.enemies[0].hp = 3; // 18% 아래 — 1단계·2단계 임계 모두 충족
    const e = s.enemies[0];
    assert.ok(e.hp * 100 / e.maxHp <= 18);
    // 첫 전투 시작 때 하나만 전환됐거나, 아직 안 했다면 체력 변동 훅(정산)에서 하나씩
    let st = s;
    const seen = [];
    for (let i = 0; i < 4 && st.phase !== 'over'; i++) {
      const inst = st.hand.find((c) => V.canToss(C, st, c.inst).ok)?.inst;
      if (inst && st.table.length === 0) st = V.dispatch(C, st, { type: 'toss', inst }).state;
      const r = V.dispatch(C, st, { type: 'cashout' });
      seen.push(r.events.filter((x) => x.t === 'phase').length);
      st = r.state;
    }
    assert.ok(seen.every((n) => n <= 1), `한 턴에 전환 ≤ 1: ${seen}`);
  });
});

describe('FX28 소환 보스: 본체 처치 = 승리', () => {
  test('크루피에 본체를 쓰러뜨리면 부하가 함께 사라지고 전투에 이긴다', () => {
    let s = startV2(V, C, { enemies: ['BOSS_slime_croupier'], player: { hp: 400, maxHp: 400 } });
    s = structuredClone(s);
    s.enemies[0].hp = 49;
    s = V.dispatch(C, s, { type: 'toss', inst: s.hand.find((c) => c.id === 'BAS_jab').inst }).state;
    const t1 = V.dispatch(C, structuredClone({ ...s }), { type: 'cashout' });
    const summoned = t1.state.enemies.find((e) => e.summoner === 'e0');
    assert.ok(summoned, '전환 때 점액 슬롯이 소환되고 본체 표식이 붙는다');
    let st = structuredClone(t1.state);
    st.enemies[0].hp = 1;
    const inst = st.hand.find((c) => V.canToss(C, st, c.inst).ok).inst;
    st = V.dispatch(C, st, { type: 'toss', inst }).state;
    const fin = V.dispatch(C, st, { type: 'cashout' });
    assert.equal(fin.state.outcome, 'victory');
    assert.ok(fin.events.some((e) => e.t === 'death' && e.reason === 'bodyDown'));
    assert.ok(fin.state.result.killed.some((k) => k.kind === 'boss'));
  });

  test('party 보스(거울 쌍둥이)는 한쪽이 쓰러져도 나머지가 남는다', () => {
    const s = startV2(V, C, { enemies: ['BOSS_mirage_twins'], player: { hp: 400, maxHp: 400 } });
    assert.ok(s.enemies.length >= 2);
    assert.ok(s.enemies.every((e) => e.summoner === undefined));
  });
});

describe('FX28 결과 화면: 전투 클리어 vs 보스 본체 처치', () => {
  test('옛 세이브(bossBodyKills 없음)는 0 으로 보고, 있으면 점수 행에 본체 처치를 따로 적는다', async () => {
    const { scoreRows } = await import('../../../src/client/meta/model.js');
    const parts = { kills: 0, elites: 0, bosses: 0, floors: 0, hp: 0, gold: 0, jackpots: 0, heat: 0, time: 0 };
    const mk = (stats) => ({ score: { parts }, stats: { kills: 0, elites: 0, bosses: 0, jackpots: 0, maxHeat: 0, ...stats }, floors: 1, hp: 1, gold: 1, victory: false, timeSec: 1 });
    assert.equal(scoreRows(mk({})).find((r) => r.key === 'bosses').note, '×0');
    assert.equal(scoreRows(mk({ bossBodyKills: 1 })).find((r) => r.key === 'bosses').note, '×0 · 본체 1');
  });
});

describe('FX28 정산 미리보기 == 실제 정산(속성)', () => {
  const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const coins = C.listCoins({}).filter((c) => c.rarity !== 'curse').map((c) => c.id);
  const relicIds = C.listRelics().filter((x) => x.kind !== 'starter').map((x) => x.id);
  const speciesIds = C.listSpecies().map((x) => x.id);

  test('무작위 상태 1,000개: 미리보기 합계(피해·방어·회복) == 실제 정산 이벤트 합계', () => {
    let checked = 0;
    for (let n = 0; n < 1000; n++) {
      const r = rnd(n + 1);
      const ids = Array.from({ length: 6 }, () => coins[Math.floor(r() * coins.length)]);
      let s;
      try {
        const relics = relicIds.filter(() => r() < 0.06);
        const two = r() < 0.4;
        s = startV2(V, C, {
          seed: n + 100, pouch: makePouchV2(ids), enemies: two ? ['EN_slime_slot', 'EN_neon_tadpole'] : ['EN_slime_slot'], player: { hp: 400, maxHp: 400 },
          speciesId: speciesIds[Math.floor(r() * speciesIds.length)], relics, modifiers: null, items: [],
          playerStatus: r() < 0.3 ? { vulnerable: 1 } : {},
        }, (x) => {
          for (const e of x.enemies) { e.hp = 99999; e.maxHp = 99999; e.block = Math.floor(r() * 12); if (r() < 0.3) e.statuses.vulnerable = 2; if (r() < 0.2) e.statuses.weak = 1; }
        });
      } catch (e) { assert.fail(`setup: ${e.message}`); }
      const k = 1 + Math.floor(r() * 4);
      for (let i = 0; i < k && s.phase === 'toss' && s.pending === null; i++) {
        const t = V.legalActions(C, s).filter((a) => a.type === 'toss');
        if (!t.length) break;
        s = V.dispatch(C, s, t[Math.floor(r() * t.length)]).state;
      }
      if (s.phase !== 'toss' || s.pending !== null || s.table.length === 0) continue;
      const pv = V.cashoutPreview(C, s);
      const res = V.dispatch(C, s, { type: 'cashout' });
      const cut = res.events.findIndex((e) => e.t === 'turnEnd' && e.side === 'player');
      const seg = res.events.slice(0, cut < 0 ? res.events.length : cut);
      const dmg = seg.filter((e) => e.t === 'damage' && e.source === 'player' && e.target !== 'player').reduce((a, e) => a + e.amount, 0);
      const blk = seg.filter((e) => e.t === 'block' && e.target === 'player' && e.delta > 0).reduce((a, e) => a + e.delta, 0);
      const why = pv.total.damage === dmg ? '' : ` preview=${JSON.stringify(pv.coins.map((c) => [c.inst, c.face, c.damage]))} actual=${JSON.stringify(seg.filter((e) => e.t === 'damage' && e.source === 'player').map((e) => [e.inst, e.target, e.amount, e.kind]))} table=${JSON.stringify(s.table.map((c) => [c.inst, c.id, c.face]))} heat=${s.player.heat} ev=${seg.map((e) => e.t).join(',')}`;
      assert.equal(pv.total.damage, dmg, `damage #${n} ${ids}${why}`);
      assert.equal(pv.total.block, blk, `block #${n} ${ids}`);
      const heal = seg.filter((e) => e.t === 'heal' && e.target === 'player').reduce((a, e) => a + e.amount, 0);
      assert.equal(pv.total.heal, heal, `heal #${n} ${ids}`);
      checked += 1;
    }
    assert.ok(checked > 300, `검증 표본 ${checked}`);
  });
});
