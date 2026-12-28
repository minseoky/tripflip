// ENC1 — 일반 조우 다양성: 같은 경로 연속 전투 동일 조합 금지, 직전 2회 재등장 금지, 막1 앞 4전투 중복 ≤ 1.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { generateMap } from '../../../src/shared/runmap.js';

let C;
before(() => {
  const dir = new URL('../../../data/v2/', import.meta.url);
  const raw = {};
  for (const n of readdirSync(dir)) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(new URL(n, dir), 'utf8'));
  C = V.createContent(raw, { rules: 2 });
});

// 시작→보스 모든 경로의 일반 전투 조합 열
function paths(map) {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const out = [];
  const walk = (id, acc) => {
    const n = byId.get(id);
    const a = n.type === 'combat' ? [...acc, n.encounter.join(',')] : acc;
    if (!n.next.length) out.push(a);
    else for (const t of n.next) walk(t, a);
  };
  for (const s of map.start) walk(s, []);
  return out;
}

describe('ENC1 · 조우 다양성', () => {
  test('시드 1,000개: 연속·직전 2회 중복 0, 막1 앞 4전투 중복 ≤ 1, 분포 출력', () => {
    const dist = {};
    for (let seed = 1; seed <= 1000; seed++) {
      for (const act of [1, 2, 3]) {
        const { map } = generateMap(C, { act, rngState: seed * 7919 });
        for (const p of paths(map)) {
          for (let i = 1; i < p.length; i++) {
            assert.notEqual(p[i], p[i - 1], `seed ${seed} act ${act} 연속 중복`);
            if (i >= 2) assert.notEqual(p[i], p[i - 2], `seed ${seed} act ${act} 2회 이내 재등장`);
          }
          if (act === 1) {
            const first = p.slice(0, 4);
            const d = new Set(first).size;
            dist[d] = (dist[d] ?? 0) + 1;
            assert.ok(first.length - d <= 1, `seed ${seed} 막1 앞 4전투 중복 >1`);
          }
        }
      }
    }
    console.log('막1 앞 4전투 서로 다른 조합 수 분포(경로 단위):', JSON.stringify(dist));
  });

  test('결정성·세이브 복원 후 동일', () => {
    const a = generateMap(C, { act: 1, rngState: 4242 });
    assert.deepEqual(a, generateMap(C, { act: 1, rngState: 4242 }));
    const { run } = V.createRun(C, { seed: 77, speciesId: C.listSpecies()[0].id });
    const back = V.restoreRun(C, V.serializeRun(run));
    assert.deepEqual(back.map, run.map);
  });
});
