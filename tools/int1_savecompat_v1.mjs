// INT1: v7 의 v1 규칙 진행 중 런 → 현재 엔진 복원·이어 하기. 사용: node tools/int1_savecompat_v1.mjs [seeds=8]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants'];
const load = (root) => { const raw = {}; for (const n of FILES) raw[n] = JSON.parse(readFileSync(`${root}/data/${n}.json`, 'utf8')); return raw; };
const imp = (p) => import(pathToFileURL(resolve(p)).href);
const OLDR = await imp('out/int1_v7/src/shared/run.js');
const OLDC = await imp('out/int1_v7/src/shared/content.js');
const NEWR = await imp('src/shared/run.js');
const NEWC = await imp('src/shared/content.js');
const oc = OLDC.createContent(load('out/int1_v7'));
const nc = NEWC.createContent(load('.'));
const SEEDS = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 8;
let s32 = 7;
const rnd = (n) => { s32 = (Math.imul(s32, 1664525) + 1013904223) >>> 0; return s32 % n; };
const tally = new Map();
let snaps = 0, ok = 0;
for (const sp of ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']) {
  for (let k = 0; k < SEEDS; k++) {
    s32 = 100 + k;
    let { run } = OLDR.createRun(oc, { seed: 300 + k, speciesId: sp, dose: k % 3 });
    for (let i = 0; i < 700 && run.outcome === null; i++) {
      if (i % 5 === 0) {
        snaps++;
        try {
          let r = NEWR.restoreRun(nc, JSON.parse(OLDR.serializeRun(run)));
          for (let j = 0; j < 30 && r.outcome === null; j++) {
            const legal = NEWR.legalRunActions(nc, r).filter((a) => a.type !== 'abandon');
            if (!legal.length) break;
            const x = NEWR.dispatchRun(nc, r, legal[rnd(legal.length)]);
            if (x.events[0] && x.events[0].t === 'rejected') throw new Error('거부 ' + x.events[0].reason);
            r = x.run;
          }
          ok++;
        } catch (e) { const m = String(e.message); tally.set(m, (tally.get(m) ?? 0) + 1); }
      }
      const legal = OLDR.legalRunActions(oc, run).filter((a) => a.type !== 'abandon');
      if (!legal.length) break;
      const x = OLDR.dispatchRun(oc, run, legal[rnd(legal.length)]);
      if (x.events[0] && x.events[0].t === 'rejected') break;
      run = x.run;
    }
  }
}
console.log(`v1 스냅샷 ${snaps}개 · 성공 ${ok}`);
for (const [m, n] of tally) console.log(n, m);
process.exit(tally.size ? 1 : 0);
