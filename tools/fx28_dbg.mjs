// FX28 디버그: 한 적·시드의 불일치 턴 이벤트를 출력한다. node tools/fx28_dbg.mjs ENEMY SEED
import { argv } from 'node:process';
import { auditEnemy } from './fx28_repro.mjs';
import * as V from '../src/shared/v2/index.js';

const [id, seed] = [argv[2], +argv[3]];
let n = 0;
const r = auditEnemy(id, seed, { onPhase: (ev) => { n++; globalThis.__last = ev; } });
const m = r.mismatches[0];
console.log(m);
if (m) {
  // 같은 판을 다시 돌려 불일치 턴의 이벤트를 모은다
  let k = 0;
  auditEnemy(id, seed, { onPhase: (ev) => { k++; if (k === m.turn) console.log(JSON.stringify(ev.filter((e) => ['enemyMove', 'damage', 'intent', 'phase', 'phaseSkip', 'status', 'turnStart', 'turnEnd'].includes(e.t)), null, 0).replace(/\},\{/g, '},\n{')); } });
}
