// D2: data/v2/coin_pool_spec.json(F4 설계) → data/v2/{coins,species,relics}.json + data/assets_manifest.json 반영. 멱등.
// 면 text 는 faceTextPlain() 로 다시 만든다(이름 치환: addCoin). 사용: node tools/d2_apply_spec.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceTextPlain } from '../src/shared/v2/migrate.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V2 = path.join(ROOT, 'data', 'v2');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const j = (x) => `${JSON.stringify(x, null, 2)}\n`;
const dry = process.argv.includes('--dry');

const spec = rd(path.join(V2, 'coin_pool_spec.json'));
const coinsFile = path.join(V2, 'coins.json');
const cur = rd(coinsFile);
const names = {};
for (const c of [...cur.coins, ...spec.coins]) names[c.id] = c.name;

const report = { coins: 0, textFixed: 0, longText: [], added: 0, retiredRemoved: 0 };
const out = spec.coins.map((c) => {
  const k = JSON.parse(JSON.stringify(c));
  for (const f of ['H', 'T']) {
    const t = faceTextPlain(k.faces[f], { names });
    if (t !== k.faces[f].text) { report.textFixed++; k.faces[f].text = t; }
    if (k.up && k.up[f]) {
      const ut = faceTextPlain({ ...k.faces[f], ...k.up[f] }, { names });
      if (ut !== k.up[f].text) { report.textFixed++; k.up[f].text = ut; }
      if ([...ut].length > 24) report.longText.push(`${k.id}.up.${f}: ${ut}`);
    }
    if ([...k.faces[f].text].length > 24) report.longText.push(`${k.id}.${f}: ${k.faces[f].text}`);
  }
  k.art = `coin_${k.id.toLowerCase()}`;
  return k;
});
const curIds = new Set(cur.coins.map((c) => c.id));
report.coins = out.length;
report.added = out.filter((c) => !curIds.has(c.id)).length;
report.retiredRemoved = cur.coins.filter((c) => !out.some((o) => o.id === c.id)).length;

// species 시작 주머니
const spFile = path.join(V2, 'species.json');
const sp = rd(spFile);
for (const s of sp.species) if (spec.pouches[s.id]) s.pouch = spec.pouches[s.id].map((p) => ({ id: p.id, count: p.count }));

// relics
const relFile = path.join(V2, 'relics.json');
const rel = rd(relFile);
let relAdded = 0;
for (const r of spec.relics) {
  const i = rel.relics.findIndex((x) => x.id === r.id);
  if (i >= 0) rel.relics[i] = r; else { rel.relics.push(r); relAdded++; }
}

// assets manifest: 새 코인 면 엠블럼(코드 생성 — A5 가 아트를 만들 때까지 pending)
const mfFile = path.join(ROOT, 'data', 'assets_manifest.json');
const mf = rd(mfFile);
const list = mf.assets || mf;
const have = new Set(list.map((a) => a.id));
let mfAdded = 0;
for (const c of out) {
  for (const f of ['h', 't']) {
    const id = `coin_${c.id.toLowerCase()}_${f}`;
    if (have.has(id)) continue;
    list.push({ id, kind: 'coin', group: 'coin_emblem', size: '16x16', w: 16, h: 16, frames: 1, source: 'code', desc: `${c.name}(\`${c.id}\`)`, file: `assets/coins/${id}.png`, status: 'todo', pending: true });
    have.add(id);
    mfAdded++;
  }
}

console.log(JSON.stringify({ ...report, relAdded, mfAdded }, null, 1));
if (!dry) {
  fs.writeFileSync(coinsFile, j({ ...cur, coins: out }));
  fs.writeFileSync(spFile, j(sp));
  fs.writeFileSync(relFile, j(rel));
  fs.writeFileSync(mfFile, JSON.stringify(mf, null, mf.__indent ?? 1) + '\n');
}
