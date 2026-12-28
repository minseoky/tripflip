import fs from 'node:fs';
const m = JSON.parse(fs.readFileSync('data/assets_manifest.json', 'utf8'));
const ids = new Map(m.assets.map((a) => [a.id, a]));
const rel = JSON.parse(fs.readFileSync('data/v2/relics.json', 'utf8')).relics;
for (const r of rel) {
  const a = ids.get(r.art);
  if (!a || a.pending) console.log(r.art, '|', r.name, '|', r.kind, r.rarity, '|', r.text, a ? 'PENDING' : 'NOMANIFEST');
}
const ev = JSON.parse(fs.readFileSync('data/v2/events.json', 'utf8')).events;
for (const e of ev) { const a = ids.get(e.art); if (!a || a.pending) console.log(e.art, '|', e.name, '|', (e.text || [])[0]); }
const en = JSON.parse(fs.readFileSync('data/v2/enemies.json', 'utf8')).enemies;
for (const e of en) { const a = ids.get(e.art); if (!a || a.pending) console.log(e.art, '|', e.name, '|', e.kind, e.act, e.size, e.mechanic); }
