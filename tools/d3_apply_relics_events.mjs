// D3: curse_spec.json 의 유물 23·등급 배정·이벤트 7 을 data/v2 에 반영한다(멱등). 사용법: node tools/d3_apply_relics_events.mjs
//  - relics.json: 신규 유물 추가(같은 ID 면 spec 값으로 교체) + 기존 전부에 rarity 부여
//  - events.json: 신규 이벤트 7 추가 + 기존 저주 고정 ID 3곳을 addCoin coin:"randomCurse"(런타임에 18종 균등 추첨)로, 선택지 문구 "저주 코인 1" 로 정리
//  - assets_manifest.json: relic_*/event_* 항목을 pending:true 로 추가(아트는 A6)
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const write = (p, v) => writeFileSync(new URL(p, root), `${JSON.stringify(v, null, 2)}\n`);
const spec = read('data/v2/curse_spec.json');

// ── 유물
const relicsFile = read('data/v2/relics.json');
const relics = relicsFile.relics;
let relAdded = 0;
for (const r of spec.relics) {
  const i = relics.findIndex((x) => x.id === r.id);
  if (i >= 0) relics[i] = structuredClone(r); else { relics.push(structuredClone(r)); relAdded += 1; }
}
for (const r of relics) {
  const rar = spec.relicRarity[r.id] ?? r.rarity;
  if (!rar) throw new Error(`등급 없음: ${r.id}`);
  r.rarity = rar;
}
write('data/v2/relics.json', relicsFile);

// ── 이벤트
const evFile = read('data/v2/events.json');
const evs = evFile.events;
let evAdded = 0;
for (const e of spec.events) {
  const i = evs.findIndex((x) => x.id === e.id);
  const next = structuredClone(e);
  if (i >= 0) evs[i] = next; else { evs.push(next); evAdded += 1; }
}
const randomize = (list) => {
  for (const e of list ?? []) if (e.op === 'addCoin' && String(e.coin).startsWith('CUR_')) e.coin = 'randomCurse';
};
const LEGACY = ['EV_sand_oracle', 'EV_confession_booth', 'EV_glitch_altar'];
for (const id of LEGACY) {
  const ev = evs.find((x) => x.id === id);
  if (!ev) continue;
  for (const ch of ev.choices) {
    randomize(ch.effects);
    if (ch.chance) { randomize(ch.chance.effects); randomize(ch.chance.else); }
    ch.label = ch.label
      .replace(' — 첫 토스 뒤 저절로 던져짐', '')
      .replace('납 조각 코인 — 저절로 던져짐', '저주 코인 1');
    if (ch.effects.some((e) => e.coin === 'randomCurse') && !ch.require) ch.require = { var: 'curses', op: '<=', value: 7 };
    if (ch.chance?.elseText) ch.chance.elseText = ch.chance.elseText.replace('납 덩어리다.', '보라색 덩어리다.').replace('납 조각을 쥐여 준다', '저주 코인을 쥐여 준다');
  }
}
write('data/v2/events.json', evFile);

// ── manifest
const man = read('data/assets_manifest.json');
const have = new Set(man.assets.map((a) => a.id));
let mAdded = 0;
for (const r of spec.relics) {
  if (have.has(r.art)) continue;
  man.assets.push({ id: r.art, kind: 'relic', group: 'relic', size: '24x24', w: 24, h: 24, frames: 1, source: 'code', desc: `${r.name}(\`${r.id}\`)`, file: `assets/relics/${r.art}.png`, status: 'todo', pending: true });
  mAdded += 1;
}
for (const e of spec.events) {
  if (have.has(e.art)) continue;
  man.assets.push({ id: e.art, kind: 'event', group: 'event', size: '64x64', w: 64, h: 64, frames: 1, source: 'rd', desc: `${e.name}(\`${e.id}\`)`, file: `assets/events/${e.art}.png`, status: 'todo', pending: true });
  mAdded += 1;
}
man.summary.total = man.assets.length;
man.summary.by_kind.relic = man.assets.filter((a) => a.kind === 'relic').length;
man.summary.by_kind.event = man.assets.filter((a) => a.kind === 'event').length;
man.summary.by_group.relic = man.assets.filter((a) => a.group === 'relic').length;
man.summary.by_group.event = man.assets.filter((a) => a.group === 'event').length;
write('data/assets_manifest.json', man);
console.log(JSON.stringify({ relAdded, evAdded, manifestAdded: mAdded, relics: relics.length, events: evs.length }));
