// FX52: 지도 툴팁 영역(±20 사각형, 뒤에 등록된 것 우선) vs 클릭 판정(nodeAt: 22px 안 가장 가까운 노드) 불일치 전수 탐색
import * as V from '../src/shared/v2/index.js';
import { contentV2 } from '../test/helpers/c1_v2.js';
import { placeMap } from '../src/client/runscreens/model.js';
import { reachable } from '../src/shared/runmap.js';

const C = contentV2();
let maps = 0; let bad = 0; const ex = [];
for (let s = 0; s < 60; s++) {
  let run = V.createRun(C, { seed: 5200 + s, speciesId: 'SP_glim', dose: 0 }).run;
  for (let act = 1; act <= 4; act++) {
    if (act > 1) run = V.dispatchRun(C, V.debugReward(C, run, 'boss').run, { type: 'proceed' }).run;
    const place = placeMap(run.map);
    const walk = [null, ...run.map.nodes.map((n) => n.id)];
    for (const from of walk) {
      const reach = reachable(run.map, from);
      if (!reach.length) continue;
      maps++;
      for (let x = 0; x < 640; x += 1) {
        for (let y = 30; y < 345; y += 1) {
          let tip = null;
          for (let i = reach.length - 1; i >= 0; i--) { const p = place.pos[reach[i]]; if (x >= p.x - 20 && x < p.x + 20 && y >= p.y - 20 && y < p.y + 20) { tip = reach[i]; break; } }
          if (!tip) continue;
          let best = null; let bd = 484;
          for (const n of run.map.nodes) { const p = place.pos[n.id]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = n.id; } }
          if (best && best !== tip && reach.includes(best)) { bad++; if (ex.length < 6) ex.push({ act, from, x, y, tipShows: tip, clickHits: best, reach }); break; }
        }
      }
    }
  }
}
console.log(JSON.stringify({ maps, bad, ex }, null, 1));
