// FX17: instant 에 choose 대상 효과(flip/vanish/…)가 있는 코인 나열
import { readFileSync } from 'node:fs';
const coins = JSON.parse(readFileSync(new URL('../data/v2/coins.json', import.meta.url), 'utf8')).coins;
const walk = (l, f) => (l ?? []).forEach((e) => { f(e); walk(e.then, f); walk(e.else, f); walk(e.effects, f); });
for (const c of coins) {
  for (const face of ['H', 'T']) for (const stage of ['instant', 'payout']) {
    walk(c.faces[face][stage], (e) => { if (e.target === 'choose') console.log(c.id, face, stage, e.op, JSON.stringify(e)); });
  }
}
