// FX47-3: 지도에 보이는 적 체력 == 그 노드에 들어갔을 때 실제 전투 시작 체력.
// 막 1~3 지도 × 도즈 전수 × 모든 전투 노드(일반·정예·보스), 그리고 막의 보스 후보 전원.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { generateMap } from '../../../src/shared/runmap.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { enemyDisplayHp } from '../../../src/client/enemyhp.js';

const C = contentV2();
const MAX_DOSE = Math.max(0, ...C.listDoses().map((d) => d.n));
const sumShown = (ids, dose) => ids.reduce((n, id) => n + enemyDisplayHp(C, id, dose), 0);

/** 지도 노드 하나로 들어가 전투를 만든다(노드는 시작 노드로 열어 도달 가능하게 한다). */
function enter(base, node) {
  const r = structuredClone(base);
  r.map.start = [node.id];
  return V.dispatchRun(C, r, { type: 'selectNode', node: node.id });
}

describe('지도 표시 체력 == 전투 시작 체력(FX47-3)', () => {
  test('막 1~3 × 도즈 0~최대 × 모든 전투 노드(일반·정예·보스): 지도 합계 == 전투 maxHp 합계', () => {
    const bad = [];
    let nodes = 0;
    for (let dose = 0; dose <= MAX_DOSE; dose++) {
      const base0 = V.createRun(C, { seed: 21 + dose, speciesId: 'SP_glim', dose }).run;
      for (let act = 1; act <= 3; act++) {
        const g = generateMap(C, { act, rngState: base0.rng.map, extraElite: false, seenEvents: [], seenElites: [], flags: [] });
        const base = { ...structuredClone(base0), act, map: g.map };
        for (const node of g.map.nodes.filter((n) => n.encounter && ['combat', 'elite', 'boss'].includes(n.type))) {
          const sel = enter(base, node);
          const b = sel.run && sel.run.battle;
          nodes++;
          if (!b) { bad.push(`act${act} dose${dose} ${node.id}: 전투가 만들어지지 않았다`); continue; }
          const real = b.enemies.reduce((n, e) => n + e.maxHp, 0);
          const shown = sumShown(node.encounter, dose);
          if (real !== shown) bad.push(`act${act} dose${dose} ${node.type} ${node.encounter}: 지도 ${shown} ≠ 전투 ${real}`);
        }
      }
    }
    assert.ok(nodes > 200, `노드 ${nodes}개`);
    assert.deepEqual(bad, []);
  });

  test('막의 보스 후보 전원 × 도즈: 지도의 "이 막의 보스" 체력 == 전투 체력(막 4 포함)', () => {
    const bad = [];
    const acts = [1, 2, 3, 4].map((n) => C.getAct(n)).filter(Boolean);
    for (const a of acts) {
      for (const id of a.bosses ?? []) {
        for (let dose = 0; dose <= MAX_DOSE; dose++) {
          const base = structuredClone(V.createRun(C, { seed: 5, speciesId: 'SP_glim', dose }).run);
          const node = base.map.nodes.find((n) => n.type === 'boss');
          node.encounter = [id];
          base.map.bossId = id;
          const b = enter(base, node).run.battle;
          if (!b) { bad.push(`${id} dose${dose}: 전투 없음`); continue; }
          const real = b.enemies.reduce((n, e) => n + e.maxHp, 0);
          if (real !== enemyDisplayHp(C, id, dose)) bad.push(`${id} dose${dose}: 표시 ${enemyDisplayHp(C, id, dose)} ≠ 전투 ${real}`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  test('체력 배율은 도즈만 입력으로 받는다(막·깊이로 달라지지 않는다) — 같은 적은 어느 막 지도에서도 같은 체력', () => {
    for (const id of C.listEnemies().map((d) => d.id)) {
      assert.equal(V.runEnemyMaxHp(C, 0, id), V.encounterMaxHp(C, id, null), id);
    }
  });
});
