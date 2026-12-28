// D4: data/v2/job_spec.json(F6) → coins.json(strat·job·jobClass + 신규 9) · species.json(jobClasses·시작 주머니 교체) ·
// tuning.json(jobBias) · tips.json(도움말 한 줄) · assets_manifest.json(신규 coin_* pending). 멱등. 사용: node tools/d4_apply_job.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { faceTextPlain } from '../src/shared/v2/migrate.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const write = (p, v) => writeFileSync(new URL(p, root), `${JSON.stringify(v, null, 2)}\n`);
const spec = read('data/v2/job_spec.json');

// 1) 코인
const coinsFile = read('data/v2/coins.json');
const list = coinsFile.coins;
const byId = new Map(list.map((c) => [c.id, c]));
for (const n of spec.newCoins) {
  if (byId.has(n.id)) continue;
  const c = structuredClone(n);
  list.push(c);
  byId.set(c.id, c);
}
// 신규 코인 면 문구는 faceTextPlain()(24자 이내 규칙·이름 치환) 로 다시 만든다
const names = Object.fromEntries(list.map((c) => [c.id, c.name]));
for (const n of spec.newCoins) {
  const c = byId.get(n.id);
  for (const f of ['H', 'T']) {
    c.faces[f].text = faceTextPlain(c.faces[f], { names });
    if (c.up?.[f]) c.up[f].text = faceTextPlain({ ...c.faces[f], ...c.up[f] }, { names });
  }
}
let touched = 0;
for (const c of list) {
  const s = spec.coins[c.id];
  if (!s) throw new Error(`spec 에 없는 코인: ${c.id}`);
  c.strat = s.strat.filter(Boolean);
  if (s.job) { c.job = true; c.jobClass = s.jobClass; } else { delete c.job; delete c.jobClass; }
  touched += 1;
}
write('data/v2/coins.json', coinsFile);

// 2) 종족: 직업군 + 시작 주머니
const spFile = read('data/v2/species.json');
for (const sp of spFile.species) {
  sp.jobClasses = spec.classes[sp.id].map(({ tag, name, line, feel }) => ({ tag, name, line, feel }));
  sp.pouch = spec.pouches[sp.id];
}
write('data/v2/species.json', spFile);

// 3) 튜닝 상수
const tun = read('data/v2/tuning.json');
tun.jobBias = { ...spec.bias.constants, markThreshold: 1.15 };
write('data/v2/tuning.json', tun);

// 4) 도움말 한 줄
const tips = read('data/v2/tips.json');
const TIP = '주머니에 많은 전략의 코인이 조금 더 자주 나와요. 다른 전략도 항상 나와요.';
if (!tips.tips.includes(TIP)) tips.tips.push(TIP);
write('data/v2/tips.json', tips);

// 5) 에셋 manifest — coin_* 추가만(A7 이 pending 해제)
const man = read('data/assets_manifest.json');
const have = new Set(man.assets.map((a) => a.id));
let mAdded = 0;
for (const c of spec.newCoins) {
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
man.summary.total = man.assets.length;
man.summary.by_kind.coin = man.assets.filter((a) => a.kind === 'coin').length;
man.summary.by_group.coin_emblem = man.assets.filter((a) => a.group === 'coin_emblem').length;
write('data/assets_manifest.json', man);
console.log(JSON.stringify({ coins: list.length, touched, manifestAdded: mAdded }));
