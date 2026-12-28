// FX44 탐침: 잭팟 면을 강제로 던지고 정산했을 때의 이벤트를 본다.
import { readFileSync } from 'node:fs';
import * as V from '../src/shared/v2/index.js';
import { loadRawV2 } from '../test/helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../test/helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
for (const id of ['GLM_fortune_top', 'GLM_comet']) {
  const ids = [id];
  while (ids.length < 7) ids.push('BAS_jab');
  let s = startV2(V, C, { pouch: makePouchV2(ids), enemies: ['EN_slime_slot', 'EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
  s = arrangeHand(s, [id]);
  const hp0 = s.enemies.map((e) => e.hp);
  const evs = [];
  let r = tossAs(V, C, s, s.hand.find((c) => c.id === id).inst, 'J');
  s = r.state; evs.push(...r.events);
  r = V.dispatch(C, s, { type: 'cashout' });
  s = r.state; evs.push(...r.events);
  console.log(id, V.jackpotLine(C.coinView({ id, up: { H: 0, T: 0 } })), hp0, s.enemies.map((e) => e.hp));
  console.log(JSON.stringify(evs.map((e) => e.t)).slice(0, 300));
  console.log(JSON.stringify(evs.filter((e) => /dmg|damage|block|status|draw/i.test(e.t))).slice(0, 800));
  console.log(JSON.stringify(s.player.status ?? s.player).slice(0, 300));
}
