// FX61: 조건부 면 문구 전수 목록(coins.json). 사용: node tools/fx61_list.mjs [out.json]
import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync(new URL('../data/v2/coins.json', import.meta.url), 'utf8'));
const rows = [];
const COND = /▶|\bor\b|혹은/;
for (const c of j.coins) {
  for (const F of ['H', 'T']) {
    const f = c.faces?.[F];
    if (!f) continue;
    if (COND.test(f.text || '')) rows.push({ id: c.id, F, kind: 'base', text: f.text });
    const u = c.up?.[F];
    if (u && COND.test(u.text || '')) rows.push({ id: c.id, F, kind: 'up', text: u.text });
  }
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
for (const r of rows) console.log(`${r.id}.${r.F}${r.kind === 'up' ? '+' : ''}\t${r.text}`);
