// DIFF1: 적 "달아오름" 의도 — 적 행동의 heat 연산이 플레이어 열기를 올리고, 예고(parts.heat)가 실제와 같다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { applyTuning } from '../../../src/shared/v2/tuning.js';
import { v2Raw, startV2 } from '../../helpers/v2.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { auditEnemy } from '../../../tools/fx28_repro.mjs';

const heatOpP = (n) => ({ op: 'heat', n, target: 'player' });
const seq = (moves) => ({ type: 'sequence', moves, loop: true });
const withHeaters = (extra = {}) => V.createContent(v2Raw((raw) => {
  raw.constants = { ...raw.constants, ...extra };
  raw.enemies.enemies.push(
    { id: 'EN_heater', name: '달굼이', kind: 'normal', act: 2, hp: 400, size: 'normal', art: 'alien_heater', ai: seq(['scorch', 'steam']),
      moves: {
        scorch: { name: '달구기', effects: [{ op: 'damage', n: 4, target: 'player' }, heatOpP(2)] },
        steam: { name: '증기', effects: [heatOpP(3)] },
      } },
    { id: 'EN_heater2', name: '달굼이 둘째', kind: 'normal', act: 2, hp: 400, size: 'normal', art: 'alien_heater2', ai: seq(['steam']),
      moves: { steam: { name: '증기', effects: [heatOpP(3)] } } },
  );
}));

const atHeat = (C, h, enemies = ['EN_heater'], patch = null) => startV2(V, C, { enemies, player: { hp: 400, maxHp: 400 } }, (s) => { s.player.heat = h; if (patch) patch(s); });
const heatEvents = (ev) => ev.filter((e) => e.t === 'heat');

describe('DIFF1 달아오름: 엔진', () => {
  test('예고 parts 에 heat 요소가 피해 뒤에 들어가고, 열기만 올리는 행동은 방해 아이콘 + "달아오름 +N" 라벨', () => {
    const C = withHeaters();
    const s = atHeat(C, 0);
    const v = V.intentView(C, s, 'e0'); // scorch: 4 + 열기 2
    assert.deepEqual(v.parts.map((p) => p.kind), ['attack', 'heat']);
    assert.equal(v.parts[1].n, 2);
    assert.equal(v.parts[1].gain, 2);
    assert.equal(v.icon, 'attack');
    const t = structuredClone(s);
    t.enemies[0].intent = { move: 'steam' };
    const w = V.intentView(C, t, 'e0');
    assert.equal(w.icon, 'hinder');
    assert.equal(w.label, '달아오름 +3');
    assert.deepEqual(w.parts, [{ kind: 'heat', status: null, n: 3, gain: 3 }]);
  });

  test('적 턴에 열기가 정확히 예고만큼 오른다(열기 0~10 전수, 상한 10 클램프)', () => {
    const C = withHeaters({ HEAT_DECAY_FLAT: 0 });
    for (let h = 0; h <= 10; h++) {
      for (const move of ['scorch', 'steam']) {
        const s = atHeat(C, h, ['EN_heater'], (x) => { x.enemies[0].intent = { move }; });
        const part = V.intentView(C, s, 'e0').parts.find((p) => p.kind === 'heat');
        const r = V.dispatch(C, s, { type: 'cashout' });
        const ev = heatEvents(r.events).filter((e) => e.cause === 'enemy');
        const gained = ev.reduce((n, e) => n + e.delta, 0);
        assert.equal(gained, part.gain, `h=${h} ${move}`);
        assert.equal(part.gain, Math.min(part.n, 10 - h), `h=${h} ${move} 클램프`);
        assert.equal(r.state.player.heat, Math.min(10, h + part.n), `h=${h} ${move} 최종`);
      }
    }
  });

  test('heatCap·noHeat 유물/수정자: 예고 gain 도 막힌 값(실제와 일치)', () => {
    const C = withHeaters({ HEAT_DECAY_FLAT: 0 });
    for (const [mods, expectGain] of [[{ heatCap: 4 }, 1], [{ noHeat: true }, 0], [{ heatCap: 2 }, 0]]) {
      const s = atHeat(C, 3, ['EN_heater'], (x) => { x.enemies[0].intent = { move: 'steam' }; Object.assign(x.modifiers, mods); });
      const part = V.intentView(C, s, 'e0').parts.find((p) => p.kind === 'heat');
      assert.equal(part.n, 3, '적힌 수치는 그대로');
      assert.equal(part.gain, expectGain, JSON.stringify(mods));
      const r = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(heatEvents(r.events).filter((e) => e.cause === 'enemy').reduce((n, e) => n + e.delta, 0), expectGain, JSON.stringify(mods));
    }
  });

  test('두 적이 연달아 올리면 둘째 적 예고에 앞 적의 상승이 반영된다(상한 10)', () => {
    const C = withHeaters({ HEAT_DECAY_FLAT: 0 });
    const s = atHeat(C, 6, ['EN_heater2', 'EN_heater2']);
    const a = V.intentView(C, s, 'e0').parts[0];
    const b = V.intentView(C, s, 'e1').parts[0];
    assert.deepEqual([a.gain, b.gain], [3, 1]);
    const r = V.dispatch(C, s, { type: 'cashout' });
    assert.equal(r.state.player.heat, 10);
  });

  test('열기 감소 규칙(HEAT_DECAY_FLAT 3)이면 적이 올린 열기는 다음 턴 시작에 3 줄어든다(이월 제거 전 기준)', () => {
    const C = withHeaters();
    const s = atHeat(C, 4, ['EN_heater'], (x) => { x.enemies[0].intent = { move: 'steam' }; });
    const r = V.dispatch(C, s, { type: 'cashout' });
    assert.equal(r.events.filter((e) => e.t === 'heat' && e.cause === 'enemy').length, 1);
    assert.equal(r.state.player.heat, 4); // 4 + 3 = 7 → 턴 시작 7 − 3
  });

  test('저장 직렬화 왕복 후에도 같은 결과(옛 전투 상태 = 새 필드 없음)', () => {
    const C = withHeaters({ HEAT_DECAY_FLAT: 0 });
    const s = atHeat(C, 2, ['EN_heater'], (x) => { x.enemies[0].intent = { move: 'scorch' }; });
    const copy = JSON.parse(JSON.stringify(s));
    assert.deepEqual(V.dispatch(C, s, { type: 'cashout' }).events, V.dispatch(C, copy, { type: 'cashout' }).events);
  });
});

describe('DIFF1 달아오름: 데이터 스위치(tuning.heatUp)', () => {
  const base = () => {
    const r = loadRawV2();
    r.tuning = { heatUp: { enabled: false, moves: [{ file: 'enemies', id: 'EL_pit_boss', move: 'nudge', n: 2, mechanic: '시험 설명' }] } };
    return r;
  };
  test('enabled:false 면 데이터가 그대로다(중립)', () => {
    const r = base();
    const out = applyTuning(r);
    assert.deepEqual(out.enemies, r.enemies);
  });
  test('enabled:true 면 지정한 행동 끝에 heat 연산이 붙고 mechanic 이 바뀐다 — 원본은 불변', () => {
    const r = base();
    r.tuning.heatUp.enabled = true;
    const before = JSON.stringify(r.enemies);
    const out = applyTuning(r);
    const e = out.enemies.enemies.find((x) => x.id === 'EL_pit_boss');
    assert.deepEqual(e.moves.nudge.effects.at(-1), { op: 'heat', n: 2, target: 'player' });
    assert.equal(e.mechanic, '시험 설명');
    assert.equal(JSON.stringify(r.enemies), before);
  });
  test('없는 적·행동을 가리키면 오류(오타 방지)', () => {
    const r = base();
    r.tuning.heatUp.enabled = true;
    r.tuning.heatUp.moves[0].move = 'nope';
    assert.throws(() => applyTuning(r), /heatUp/);
  });
});

describe('DIFF1 달아오름: 실제 데이터(스위치를 켠 상태) 예고 = 실제', () => {
  const tuningJson = () => JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
  const live = () => {
    const raw = loadRawV2();
    raw.tuning = tuningJson();
    raw.tuning.heatUp.enabled = true;
    return V.createContent(raw);
  };
  const ids = [...new Set(tuningJson().heatUp.moves.map((m) => m.id))];
  const hasHeat = (e) => Object.values(e.moves).some((m) => m.effects.some((x) => x.op === 'heat'));

  test('대상 적은 막2 이상의 정예·보스뿐이고 일반 적에는 붙지 않는다', () => {
    const C = live();
    for (const id of ids) {
      const e = C.getEnemy(id);
      assert.ok(['elite', 'boss'].includes(e.kind), `${id} ${e.kind}`);
      assert.ok(e.act >= 2, `${id} act ${e.act}`);
      assert.ok(hasHeat(e), id);
    }
    assert.deepEqual(C.listEnemies({ kind: 'normal' }).filter(hasHeat).map((e) => e.id), []);
  });

  test('감사(tools/fx28_repro): 대상 적 × 시드·상태 변형 — 열기 예고와 실제 상승이 같고 오류가 없다', () => {
    const C = live();
    let turns = 0;
    let heatTurns = 0;
    for (const id of ids) {
      for (let seed = 1; seed <= 4; seed++) {
        for (const v of [{}, { playerStatus: { vulnerable: 2 } }, { enemyStrength: 2 }, { scale: { bossDmgPct: 130 } }]) {
          let r;
          try { r = auditEnemy(id, seed, { ...v, content: C }); } catch { continue; }
          turns += r.stats.turns;
          heatTurns += r.stats.heatTurns;
          assert.deepEqual(r.mismatches, [], `${id} seed ${seed} ${JSON.stringify(v)}`);
        }
      }
    }
    assert.ok(turns > 300, `감사한 턴 ${turns}`);
    assert.ok(heatTurns > 20, `달아오름이 실제로 일어난 턴 ${heatTurns}`);
  });
});
