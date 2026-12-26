// K3 탐색용: 보스 전투를 winBattle 봇으로 돌려 결과를 확인한다.
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../src/shared/content.js';
import { createRun, dispatchRun } from '../src/shared/run.js';
import { winBattle } from '../src/client/runscreens/debug.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);
for (const sp of ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']) {
  for (const act of [1, 2, 3]) {
    let { run } = createRun(content, { seed: 5, speciesId: sp });
    const last = run.map.nodes.filter((n) => n.next.includes('boss'))[0];
    run = { ...run, nodeId: last.id, act };
    const res = dispatchRun(content, run, { type: 'selectNode', node: 'boss' });
    const w = winBattle(content, res.run);
    console.log(sp, act, w && w.run ? [w.run.screen, w.run.outcome] : 'stuck', w && w.log && w.log.length);
  }
}
