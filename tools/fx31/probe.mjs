// FX31 일회성 탐색: 상태별 부여처 수집(spec source 후보) — enemies·bosses·events 포함
import fs from 'node:fs';
const j = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/v2/${f}`, import.meta.url), 'utf8'));
const S = ['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember'];
const found = Object.fromEntries(S.map((s) => [s, {}]));
const walk = (o, cb) => { if (Array.isArray(o)) o.forEach((x) => walk(x, cb)); else if (o && typeof o === 'object') { cb(o); Object.values(o).forEach((x) => walk(x, cb)); } };
const scan = (kind, list) => {
  for (const it of list) walk(it, (o) => { if (o.status && found[o.status]) { (found[o.status][kind] ||= new Set()).add(it.id); } });
};
const arr = (x, k) => x[k] || x;
scan('coin', arr(j('coins.json'), 'coins'));
scan('relic', arr(j('relics.json'), 'relics'));
scan('item', arr(j('items.json'), 'items'));
scan('species', arr(j('species.json'), 'species'));
scan('enemy', arr(j('enemies.json'), 'enemies'));
scan('boss', arr(j('bosses.json'), 'bosses'));
scan('event', arr(j('events.json'), 'events'));
for (const s of S) console.log(s, JSON.stringify(Object.fromEntries(Object.entries(found[s]).map(([k, v]) => [k, [...v].slice(0, 5)]))));
