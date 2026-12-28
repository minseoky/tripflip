// BAL3: 코인·유물 수치 조정을 spec(data/v2/coin_pool_spec.json, 코인 정본)에 반영하고 coins/relics.json 의 같은 항목을 갱신한다.
// 사용: node tools/bal3_patch.mjs <패치.json>   패치 = [{ "file": "coins"|"relics", "id": "...", "set": { "dot.path": 값 } }]
// 조정 전/후 값은 stdout 에 기록(문서용). 면 text 는 faceTextPlain 로 다시 만든다(d2_apply_spec 과 같은 규칙, manifest 는 건드리지 않는다).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceTextPlain } from '../src/shared/v2/migrate.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V2 = path.join(ROOT, 'data', 'v2');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(V2, f), 'utf8'));
const wr = (f, x) => fs.writeFileSync(path.join(V2, f), `${JSON.stringify(x, null, 2)}\n`);
const spec = rd('coin_pool_spec.json');
const coinsData = rd('coins.json');
const relData = rd('relics.json');
const names = Object.fromEntries(coinsData.coins.map((c) => [c.id, c.name]));
const patches = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const touched = { coins: new Set(), relics: new Set() };
for (const p of patches) {
  const item = spec[p.file].find((x) => (p.file === 'decks' ? x.name : x.id) === p.id); // decks 는 이름이 키(검증 시나리오 — coins/relics.json 은 건드리지 않는다)
  if (!item) throw new Error(`${p.file}: ${p.id} 없음`);
  for (const [dot, value] of Object.entries(p.set)) {
    const keys = dot.split('.');
    let o = item;
    for (const k of keys.slice(0, -1)) o = o[k];
    console.log(`${p.id} ${dot}: ${JSON.stringify(o[keys.at(-1)])} → ${JSON.stringify(value)}`);
    o[keys.at(-1)] = value;
  }
  touched[p.file]?.add(p.id);
}
for (const id of touched.coins) {
  const k = spec.coins.find((c) => c.id === id);
  for (const f of ['H', 'T']) {
    k.faces[f].text = faceTextPlain(k.faces[f], { names });
    if (k.up?.[f]) k.up[f].text = faceTextPlain({ ...k.faces[f], ...k.up[f] }, { names });
    for (const t of [k.faces[f].text, k.up?.[f]?.text]) if (t && [...t].length > 24) console.log(`!! ${id}.${f} 24자 초과: ${t}`);
    console.log(`${id}.${f}: ${k.faces[f].text}${k.up?.[f] ? ` (강화 ${k.up[f].text})` : ''}`);
  }
  const i = coinsData.coins.findIndex((c) => c.id === id);
  coinsData.coins[i] = { ...JSON.parse(JSON.stringify(k)), art: coinsData.coins[i].art };
}
for (const id of touched.relics) {
  const i = relData.relics.findIndex((r) => r.id === id);
  relData.relics[i] = JSON.parse(JSON.stringify(spec.relics.find((r) => r.id === id)));
}
wr('coin_pool_spec.json', spec);
wr('coins.json', coinsData);
wr('relics.json', relData);
