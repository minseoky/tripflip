import fs from 'node:fs';
const TABLE = JSON.parse(fs.readFileSync(new URL('../../data/v2/hit_fx.json', import.meta.url), 'utf8'));
const ents = (v) => (v.fx ? [v] : [v.H, v.T].filter(Boolean));
console.log(Object.entries(TABLE.coins).filter(([, v]) => ents(v).length === 1 && ents(v)[0].fx === 'burst').map(([k, v]) => k + ':' + ents(v)[0].tone));
console.log(Object.entries(TABLE.coins).filter(([, v]) => !v.fx && !v.H).slice(0, 3));
const e = Object.entries(TABLE.coins).filter(([, v]) => ents(v).length === 1 && ents(v)[0].fx === 'burst' && ents(v)[0].tone === 'spore');
console.log(e.length);
