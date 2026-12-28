// D3(CURSE_V2 §4·§9-7): 막 2 저주 거는 적 2종 — 주술사 민달팽이·징크스 상인. 멱등. 사용법: node tools/d3_apply_enemies.mjs
// 저주는 전부 임시(temp:true, 전투 안에서만) · 'randomCurse' = 시점 균등 무작위(rng.combat). 영구 저주 보스 「말 없는 입」은 아직 데이터에 없어 보류(docs/CURSE_V2.md §9).
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const write = (p, v) => writeFileSync(new URL(p, root), `${JSON.stringify(v, null, 2)}\n`);
const curse = { op: 'addCoin', coin: 'randomCurse', to: 'discard', temp: true };

const NEW = [
  {
    id: 'EN_hex_slug', name: '주술사 민달팽이', kind: 'normal', act: 2, hp: 40, size: 'normal',
    vibe: { type: 'jinx', text: '끈끈한 축원: 저주 1' },
    mechanic: '끈끈한 축원이 저주 코인 1장(이번 전투만)과 징크스 1 을 건다. 저주는 시점마다 다르게 터지니 손에 두지 말고 일찍 던지거나 정리한다.',
    moves: {
      spit: { name: '점액 뱉기', effects: [{ op: 'damage', n: 9, target: 'player' }] },
      bless: { name: '끈끈한 축원', effects: [curse, { op: 'apply', status: 'jinx', n: 1, target: 'player' }] },
    },
    ai: { type: 'sequence', moves: ['spit', 'bless'], loop: true },
    art: 'alien_hex_slug',
    quote: '복 받으세요. 복이 좀 끈적해요.',
    flavor: '모래 위에서 주문을 외우는 민달팽이. 지나간 자리마다 보라색 얼룩이 남고, 얼룩에서 코인이 한 장씩 자란다.',
  },
  {
    id: 'EN_jinx_peddler', name: '징크스 상인', kind: 'normal', act: 2, hp: 36, size: 'normal',
    vibe: { type: 'jinx', text: '저주 거래: 저주 1' },
    mechanic: '저주 거래가 저주 코인 1장(이번 전투만)을 주머니에 밀어 넣는다. 훈수는 아프기만 하다. 저주가 손에 쌓이기 전에 상인을 먼저 쓰러뜨린다.',
    moves: {
      jeer: { name: '훈수', effects: [{ op: 'damage', n: 10, target: 'player' }] },
      deal: { name: '저주 거래', effects: [curse] },
    },
    ai: { type: 'sequence', moves: ['jeer', 'deal', 'jeer'], loop: true },
    art: 'alien_jinx_peddler',
    quote: '공짜예요. 아, 환불은 안 돼요.',
    flavor: '좌판에 보라색 코인만 늘어놓는 행상. 값은 안 받는다. 대신 가져간 쪽이 값을 치른다.',
  },
];
const ENCOUNTERS = [['EN_hex_slug', 'EN_glass_beetle'], ['EN_jinx_peddler', 'EN_fractal_lizard']];

const f = read('data/v2/enemies.json');
for (const e of NEW) {
  const i = f.enemies.findIndex((x) => x.id === e.id);
  if (i >= 0) f.enemies[i] = e; else f.enemies.push(e);
}
const strong = f.encounters['2'].strong;
for (const combo of ENCOUNTERS) if (!strong.some((c) => JSON.stringify(c) === JSON.stringify(combo))) strong.push(combo);
write('data/v2/enemies.json', f);

const man = read('data/assets_manifest.json');
const have = new Set(man.assets.map((a) => a.id));
for (const e of NEW) {
  if (have.has(e.art)) continue;
  man.assets.push({
    id: e.art, kind: 'alien', group: 'alien', size: '64x64', w: 64, h: 64, frames: 1, source: 'rd', desc: `2막 ${e.name}(\`${e.id}\`)`,
    file: `assets/aliens/${e.art}.png`, status: 'todo', pending: true,
  });
}
man.summary.total = man.assets.length;
man.summary.by_kind.alien = man.assets.filter((a) => a.kind === 'alien').length;
man.summary.by_group.alien = man.assets.filter((a) => a.group === 'alien').length;
write('data/assets_manifest.json', man);
console.log('ok', f.enemies.length);
