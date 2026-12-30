// FX76 탐색: 토스+정산 이벤트 모양 확인
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../test/helpers/v2.js';
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const args = process.argv.slice(2);
const ids = args.map((a) => a.split(':')[0]);
let s = startV2(V, C, { pouch: makePouchV2([...ids,'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), enemies: ['EN_slime_slot', 'EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
s = arrangeHand(s, ids);
const evs = [];
for (const a of args) {
  const [cid, f] = a.includes(':') ? a.split(':') : [a, 'J'];
  const c = s.hand.find((h) => h.id === cid);
  if (!c) { console.log('hand', s.hand.map((h) => h.id), s.phase, evs.map((e) => e.t)); process.exit(1); }
  const r = tossAs(V, C, s, c.inst, f);
  s = r.state; evs.push(...r.events);
}
const r = V.dispatch(C, s, { type: 'cashout' });
evs.push(...r.events);
for (const e of evs) console.log(JSON.stringify(e));
