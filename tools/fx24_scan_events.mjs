import fs from 'node:fs';
const ev = JSON.parse(fs.readFileSync('data/v2/events.json', 'utf8'));
const list = ev.events ?? ev;
console.log(Object.keys(ev), list.length);
const keys = new Set();
const walk = (o, p) => { if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) { if (k === 'p' || k === 'chance' || k === 'pct') keys.add(p + '/' + k); walk(v, p + '/' + k); } } };
walk(list, '');
console.log([...keys].slice(0, 20));
let n = 0;
const re = new RegExp('[^"]{0,30}\\d+\\s*%[^"]{0,40}', 'g');
for (const e of list) {
  const txt = JSON.stringify(e);
  for (const m of txt.matchAll(re)) { n++; console.log(e.id, '|', m[0]); }
}
console.log(n);
