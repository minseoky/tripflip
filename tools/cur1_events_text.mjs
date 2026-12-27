import fs from 'node:fs';
for (const p of ['data/events.json', 'data/v2/events.json']) {
  let t = fs.readFileSync(p, 'utf8');
  t = t.replaceAll('납 조각 코인(저절로 던져짐)', '납 조각 코인 — 저절로 던져짐');
  fs.writeFileSync(p, t);
}
