// INT1: v7(2fc4b49) 엔진으로 만든 v2 진행 중 런 스냅샷을 현재 엔진으로 복원·이어 하기.
// 사용: node tools/int1_savecompat.mjs [seeds=6] [-v]   (먼저 node tools/int1_extract_v7.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help', 'tips', 'tuning'];
const OPTIONAL = new Set(['achievements', 'constants', 'keywords', 'help', 'tips', 'tuning']);
const load = (root) => {
  const raw = {};
  for (const n of FILES) {
    try { raw[n] = JSON.parse(readFileSync(`${root}/data/v2/${n}.json`, 'utf8')); } catch (e) { if (!OPTIONAL.has(n)) throw e; }
  }
  return raw;
};
const imp = (p) => import(pathToFileURL(resolve(p)).href);
const OLD = await imp('out/int1_v7/src/shared/v2/index.js');
const NEW = await imp('src/shared/v2/index.js');
const OLDPOUCH = await imp('out/int1_v7/src/shared/pouch.js');
const oldC = OLD.createContent(load('out/int1_v7'));
const newC = NEW.createContent(load('.'));
const SEEDS = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 6;
const VERBOSE = process.argv.includes('-v');
const REMOVED = ['COM_neon_dart', 'COM_flipflop', 'COM_hype_horn', 'COM_heads_hammer', 'UNC_jackpot_lever', 'UNC_tails_tax', 'UNC_heads_up', 'UNC_chill_pill', 'UNC_marked_card'];
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];

let s32 = 1;
const rnd = (n) => { s32 = (Math.imul(s32, 1664525) + 1013904223) >>> 0; return s32 % n; };

const tally = new Map();
const note = (k, ex) => { const e = tally.get(k) ?? { n: 0, ex }; e.n++; tally.set(k, e); };
let snaps = 0, contOk = 0;

function tryNew(snap, tag, depth = 40) {
  snaps++;
  let run;
  try { run = NEW.restoreRun(newC, snap); } catch (e) { note(`restore: ${e.code} ${e.message}`, tag); return; }
  // 이어 하기: 무작위 합법 행동
  try {
    for (let i = 0; i < depth && run.outcome === null; i++) {
      const legal = NEW.legalRunActions(newC, run);
      if (!legal.length) { note('continue: 합법 행동 없음', tag); return; }
      const a = legal[rnd(legal.length)];
      const r = NEW.dispatchRun(newC, run, a);
      if (r.events[0] && r.events[0].t === 'rejected') { note(`continue: 거부 ${r.events[0].reason}`, `${tag} ${JSON.stringify(a)}`); return; }
      run = r.run;
    }
    contOk++;
  } catch (e) { note(`continue: 예외 ${e.message}`, tag); }
}

for (const sp of SPECIES) {
  for (let k = 0; k < SEEDS; k++) {
    const seed = 500 + k * 17 + SPECIES.indexOf(sp);
    s32 = seed;
    let { run } = OLD.createRun(oldC, { seed, speciesId: sp, dose: k % 3 });
    if (k % 2 === 0) { // 폐기된 코인 9종을 주머니에 넣은 상태(상점·보상에서 샀다고 가정)
      let pouch = run.pouch;
      for (const id of REMOVED) pouch = OLDPOUCH.addCoin(oldC, pouch, id).pouch;
      run = { ...run, pouch };
    }
    for (let i = 0; i < 700 && run.outcome === null; i++) {
      if (i % 5 === 0) tryNew(JSON.parse(OLD.serializeRun(run)), `${sp}#${seed}@${i}/${run.screen}`);
      const legal = OLD.legalRunActions(oldC, run).filter((a) => a.type !== 'abandon');
      if (!legal.length) break;
      const r = OLD.dispatchRun(oldC, run, legal[rnd(legal.length)]);
      if (r.events[0] && r.events[0].t === 'rejected') break;
      run = r.run;
    }
  }
}
console.log(`스냅샷 ${snaps}개 · 복원+이어 하기 성공 ${contOk}`);
const rows = [...tally].sort((a, b) => b[1].n - a[1].n);
for (const [k, v] of rows) console.log(`${String(v.n).padStart(5)}  ${k}   예: ${v.ex}`);
if (!rows.length) console.log('실패 없음');
if (VERBOSE) console.log('done');
process.exit(rows.length ? 1 : 0);
