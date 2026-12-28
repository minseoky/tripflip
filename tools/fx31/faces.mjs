// FX31 탐색: 코인 면 text 중 상태 단어 포함 문구 샘플
import fs from 'node:fs';
const c = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8'));
const list = c.coins || c;
const RE = /축복|징크스|불씨|약화|취약|용해|힘|가시/;
const seen = new Set();
for (const coin of list) for (const f of ['H', 'T']) {
  const fc = coin.faces ? coin.faces[f] : coin[f];
  const t = fc && fc.text;
  if (t && RE.test(t) && !seen.has(t)) { seen.add(t); console.log(coin.id, f, t); }
}
console.log(Object.keys(list[0]), JSON.stringify(list[0]).slice(0, 300));
