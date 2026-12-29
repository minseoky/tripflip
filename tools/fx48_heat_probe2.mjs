import { readFileSync } from 'node:fs';
import * as V from '../src/shared/v2/index.js';
import { loadRawV2 } from '../test/helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../test/helpers/v2.js';
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
for (const up of [0, 1]) for (const f of ['H', 'T']) {
  const ids = ['BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell'];
  let s = startV2(V, C, { pouch: makePouchV2(ids, { up: { 0: { H: up, T: up } } }), enemies: ['EN_slime_slot'] });
  s.player.heat = 3;
  const c0 = s.hand.find((c) => c.up.H || c.up.T) ?? s.hand[0];
  const r = tossAs(V, C, s, c0.inst, f);
  const view = C.coinView({ id: 'BAS_shell', up: c0.up });
  console.log(up, f, JSON.stringify(c0.up), 'view', view.faces[f].heat, 'delta', r.state.player.heat - 3, r.events.filter((e) => e.t === 'toss').map((e) => e.face + e.heatAdded).join());
}
