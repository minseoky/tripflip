// DIFF1: 막·시드별 정예·보스 노드의 조합(node.encounter)을 훑어 캡처용 시드를 찾는다.
// 사용: node tools/diff1_probe.mjs [막=2,3,4] [시드 최대=40] [all]
import * as V from '../src/shared/v2/index.js';
import { generateMap } from '../src/shared/runmap.js';
import { contentV2 } from '../test/helpers/c1_v2.js';

const acts = (process.argv[2] ?? '2,3,4').split(',').map(Number);
const maxSeed = Number(process.argv[3] ?? 40);
const C = contentV2();
const want = new Set(['EL_dune_colossus', 'BOSS_sand_dealer', 'BOSS_choir_static', 'BOSS_choir_static_bass', 'EL_pit_boss', 'BOSS_the_house']);
for (const act of acts) {
  for (let seed = 1; seed <= maxSeed; seed++) {
    let { run } = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 });
    if (act > 1) { const gm = generateMap(C, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
    for (const n of run.map.nodes) {
      if (n.type !== 'elite' && n.type !== 'boss') continue;
      const ids = n.encounter ?? [];
      if (process.argv[4] === 'all' || ids.some((i) => want.has(i))) console.log(`act ${act} seed ${seed} ${n.type} row ${n.row}: ${ids.join(',')}`);
    }
  }
}
