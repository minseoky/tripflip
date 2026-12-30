// FX77: 잭팟 ≥ max(앞, 뒤) 위반 코인 요약(가드 도입 영향 확인용) — 코인별 최악 gap
import { makeEnv, auditCoin, UP_COMBOS } from '../fx76/jackpot_sim.mjs';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';

const env = makeEnv();
const ALL = loadRawV2().coins.coins;
const JP = ALL.filter((c) => (c.jackpot ?? 2) > 0 && !(c.rarity === 'curse' && c.curse?.mode === 'fixed'));
for (const c of JP) {
  let worst = null;
  for (const up of c.up ? UP_COMBOS : [UP_COMBOS[0]]) {
    const a = auditCoin(env, c.id, { up });
    if (a.worst.gap < 0 && (!worst || a.worst.gap < worst.gap)) worst = { gap: a.worst.gap, key: a.worst.key, H: a.worst.H, T: a.worst.T, J: a.worst.J, up };
  }
  if (worst) console.log(c.id, JSON.stringify(worst));
}
console.log('검사', JP.length);
