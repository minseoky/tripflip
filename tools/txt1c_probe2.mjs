import fs from 'fs';
const j = JSON.parse(fs.readFileSync('data/v2/relics.json', 'utf8')).relics;
let da = 0, yo = 0, other = 0;
const ex = [];
for (const r of j) {
  const sents = r.text.split(/(?<=[.!?])\s+/);
  for (const s of sents) { if (/다[.)]?$/.test(s)) { da++; if (ex.length < 40) ex.push(r.id + ' | ' + s); } else if (/요[.)]?$/.test(s)) yo++; else other++; }
}
console.log({ da, yo, other, n: j.length });
console.log(ex.join('\n'));
