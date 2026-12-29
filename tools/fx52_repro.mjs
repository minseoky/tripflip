// FX52: 지도 예고(node.encounter) == 실제 전투 적(battle.enemies[].id) 전수 드라이런
// 사용: node tools/fx52_repro.mjs [시드수=40]
import * as V from '../src/shared/v2/index.js';
import { contentV2 } from '../test/helpers/c1_v2.js';

const C = contentV2();
const N = Number(process.argv[2] || 40);
const species = C.listSpecies ? C.listSpecies().map((s) => s.id) : ['SP_glim'];
let checks = 0;
const bad = [];

const names = (run) => run.battle.enemies.map((e) => e.id ?? e.enemyId ?? e.def);

function viaBoss(run) {
  const d = V.debugReward(C, run, 'boss');
  return V.dispatchRun(C, d.run, { type: 'proceed' }).run;
}

function check(tag, run, nodeId, mode) {
  const node = run.map.nodes.find((n) => n.id === nodeId);
  if (!node.encounter) return;
  let r = run;
  if (mode === 'restore') r = V.restoreRun(C, V.serializeRun(run));
  const promised = r.map.nodes.find((n) => n.id === nodeId).encounter;
  const res = V.dispatchRun(C, r, { type: 'selectNode', node: nodeId });
  const ev = res.events.find((e) => e.t === 'battleStarted');
  checks++;
  const actual = res.run.battle ? names(res.run) : null;
  if (!ev || JSON.stringify(ev.encounter) !== JSON.stringify(promised) || !actual || JSON.stringify(actual) !== JSON.stringify(promised)) {
    bad.push({ tag, nodeId, mode, promised, started: ev && ev.encounter, actual });
  }
}

for (let s = 0; s < N; s++) {
  for (const sp of species) {
    for (const dose of [0, 3]) {
      let run = V.createRun(C, { seed: 5200 + s, speciesId: sp, dose }).run;
      for (let act = 1; act <= 4; act++) {
        if (act > 1) run = viaBoss(run);
        for (const mode of ['live', 'restore']) {
          for (const n of run.map.nodes) {
            if (run.map.start.includes(n.id)) check(`act${act}`, run, n.id, mode);
          }
        }
      }
    }
  }
}
console.log(JSON.stringify({ checks, mismatches: bad.length, sample: bad.slice(0, 5) }, null, 1));
