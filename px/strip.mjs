// usage: node strip.mjs <plan.json> <out.json> [lamps] [mirrors] [drop:id,id] [flat:id] [nopat:id]
import fs from 'node:fs';
const [,, a, b, ...what] = process.argv;
const p = JSON.parse(fs.readFileSync(a, 'utf8'));
const get = (id) => p.shapes.find((s) => s.id === id);
for (const w of what) {
  if (w === 'lamps') p.light.lamps = [];
  if (w === 'mirrors') p.light.mirrors = [];
  if (w.startsWith('drop:')) { const ids = w.slice(5).split(','); p.shapes = p.shapes.filter((s) => !ids.includes(s.id)); }
  if (w.startsWith('flat:')) get(w.slice(5)).form = { kind: 'flat' };
  if (w.startsWith('rect:')) delete get(w.slice(5)).shape.kind;
  if (w.startsWith('nopat:')) delete get(w.slice(6)).material.pattern;
}
fs.writeFileSync(b, JSON.stringify(p, null, 1));
