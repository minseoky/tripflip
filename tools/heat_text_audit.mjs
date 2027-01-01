// 면 문구의 열기 표기 감사(FX78·FX82): 🔥N == displayHeatFor(면) = 면 열기 + 무조건 즉시 heat op 합, 그리고 낱말 "열기 +n" 잔존 0.
import fs from 'fs';
import { applyTuning } from '../src/shared/v2/tuning.js';
import { displayHeatFor } from '../src/shared/v2/heatdisplay.js';
const rd = (f) => JSON.parse(fs.readFileSync(`data/v2/${f}.json`, 'utf8'));
const raw = { coins: rd('coins'), tuning: rd('tuning'), enemies: rd('enemies'), bosses: rd('bosses'), constants: rd('constants'), species: rd('species'), relics: rd('relics'), events: rd('events'), acts: rd('acts') };
const out = applyTuning(raw);
const heatOf = (t) => { const m = /^🔥(\d+)(?: |$)/u.exec(t || ''); return m ? +m[1] : 0; };
let bad = 0, word = 0, total = 0;
const ex = [];
for (const c of out.coins.coins) {
  for (const [grp, faces] of [['base', c.faces], ['up', c.up || {}]]) {
    for (const k of ['H', 'T']) {
      const f = faces[k];
      if (!f) continue;
      total++;
      const want = displayHeatFor(f);
      const hasWord = /열기 \+\d/u.test(f.text || '');
      if (hasWord) word++;
      if (want !== heatOf(f.text) || hasWord) {
        bad++;
        if (ex.length < 12) ex.push(`${c.id}${grp === 'up' ? '+' : ''}.${k} want=🔥${want} text="${f.text}"`);
      }
    }
  }
}
console.log({ total, bad, word });
console.log(ex.join('\n'));
process.exitCode = bad ? 1 : 0;
