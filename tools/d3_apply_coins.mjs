// D3: data/v2/curse_spec.json 의 저주 18 + 지원 코인 10 을 data/v2/coins.json 에 반영하고 manifest 에 coin_* 항목(pending)을 추가한다.
// 멱등: 같은 ID 는 spec 값으로 교체(기존 4종 강화), 새 ID 는 끝에 추가. 사용법: node tools/d3_apply_coins.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { coinType } from '../src/shared/v2/content.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const write = (p, v) => writeFileSync(new URL(p, root), `${JSON.stringify(v, null, 2)}\n`);

const spec = read('data/v2/curse_spec.json');
const coinsFile = read('data/v2/coins.json');
const list = coinsFile.coins;
const incoming = [...spec.curses, ...spec.supportCoins];
// type 은 데이터에 명시한다(기존 코인과 같은 형태). curse.heldText 는 카드 하단 한 줄로 쓰므로 그대로 둔다.
const clean = (c) => {
  const o = structuredClone(c);
  const out = {};
  for (const k of Object.keys(o)) {
    if (k === 'art') out.type = o.type ?? coinType(o);
    if (k !== 'type') out[k] = o[k];
  }
  return out;
};
let replaced = 0;
let added = 0;
for (const c of incoming) {
  const i = list.findIndex((x) => x.id === c.id);
  const next = clean(c);
  if (i >= 0) { list[i] = next; replaced += 1; } else { list.push(next); added += 1; }
}
write('data/v2/coins.json', coinsFile);

const man = read('data/assets_manifest.json');
const have = new Set(man.assets.map((a) => a.id));
let mAdded = 0;
for (const c of incoming) {
  for (const f of ['h', 't']) {
    const id = `${c.art}_${f}`;
    if (have.has(id)) continue;
    man.assets.push({
      id, kind: 'coin', group: 'coin_emblem', size: '16x16', w: 16, h: 16, frames: 1, source: 'code', desc: `${c.name}(\`${c.id}\`)`,
      file: `assets/coins/${id}.png`, status: 'todo', pending: true,
    });
    mAdded += 1;
  }
}
const coinN = man.assets.filter((a) => a.kind === 'coin').length;
const embN = man.assets.filter((a) => a.group === 'coin_emblem').length;
man.summary.total = man.assets.length;
man.summary.by_kind.coin = coinN;
man.summary.by_group.coin_emblem = embN;
write('data/assets_manifest.json', man);
console.log(JSON.stringify({ replaced, added, manifestAdded: mAdded, coins: list.length }));
