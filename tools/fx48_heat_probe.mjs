// FX48 탐침: 모든 코인 면을 강제로 던져 실제 열기 증가량이 면에 적힌 열기와 같은지 본다(종족·강화 포함).
import { readFileSync } from 'node:fs';
import * as V from '../src/shared/v2/index.js';
import { loadRawV2 } from '../test/helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../test/helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const species = [null, ...raw.species.species.map((x) => x.id)];
const bad = [];
let n = 0;
for (const sp of species) {
  for (const coin of raw.coins.coins) {
    for (const up of [0, 1]) {
      for (const f of ['H', 'T']) {
        const ids = [coin.id];
        while (ids.length < 7) ids.push('BAS_shell');
        let s = startV2(V, C, { speciesId: sp, pouch: makePouchV2(ids, { up: { 0: { H: up, T: up } } }), enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
        s = arrangeHand(s, [coin.id]);
        s.player.heat = 3;
        const inst = s.hand.find((c) => c.id === coin.id).inst;
        const view = C.coinView({ id: coin.id, up: { H: up, T: up } });
        const r = tossAs(V, C, s, inst, f);
        const delta = r.state.player.heat - 3;
        const t = r.events.find((e) => e.t === 'toss');
        const printed = view.faces[f].heat;
        n++;
        if (delta !== printed) bad.push({ sp, id: coin.id, up, f, printed, delta, causes: r.events.filter((e) => e.t === 'heat').map((e) => e.cause + ':' + e.delta).join(',') });
      }
    }
  }
}
console.log('checked', n, 'mismatch', bad.length);
for (const b of bad.slice(0, 40)) console.log(JSON.stringify(b));
