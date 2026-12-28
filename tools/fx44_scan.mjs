import fs from 'fs';
const d = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8'));
const arr = Array.isArray(d) ? d : (d.coins || Object.values(d));
console.log(arr.length, Object.keys(arr[0]).join(','));
for (const c of arr) {
  if (!c.faces) continue;
  for (const F of ['H', 'T']) {
    const s = JSON.stringify(c.faces[F]);
    if (s.includes('"var":"face"')) console.log(c.id, F, c.faces[F].text, '|', c.jackpot);
  }
  if (c.up) for (const F of ['H', 'T']) {
    if (c.up[F] && JSON.stringify(c.up[F]).includes('"var":"face"')) console.log('  up', c.id, F, c.up[F].text);
  }
}
