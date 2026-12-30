import fs from 'fs';
import { applyTuning } from '../src/shared/v2/tuning.js';
const rd = (f) => JSON.parse(fs.readFileSync(`data/v2/${f}.json`, 'utf8'));
const raw = { coins: rd('coins'), tuning: rd('tuning'), enemies: rd('enemies'), bosses: rd('bosses'), constants: rd('constants'), species: rd('species'), relics: rd('relics'), events: rd('events'), acts: rd('acts') };
const out = applyTuning(raw);
const heatOf = (t) => { const m = /🔥(\d)/.exec(t || ''); return m ? +m[1] : 0; };
let bad = 0, total = 0; const ex = [];
const stat = { blk: 0, dmg: 0, other: 0 };
for (const c of out.coins.coins) {
  for (const [grp, faces] of [['base', c.faces], ['up', c.up || {}]]) {
    for (const k of ['H', 'T']) {
      const f = faces[k]; if (!f) continue; total++;
      if ((f.heat ?? 0) !== heatOf(f.text)) {
        bad++;
        const hasBlock = JSON.stringify(f.payout || []).includes('"block"');
        const hasDmg = JSON.stringify(f.payout || []).includes('"damage"');
        stat[hasBlock && !hasDmg ? 'blk' : hasDmg ? 'dmg' : 'other']++;
        if (ex.length < 12) ex.push(`${c.id}${grp === 'up' ? '+' : ''}.${k} heat=${f.heat} text="${f.text}"`);
      }
    }
  }
}
console.log({ total, bad, stat }); console.log(ex.join('\n'));
