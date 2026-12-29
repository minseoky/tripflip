// FX56: 이벤트 전수 표(이벤트 ID | 언급된 것 | 구체/범주 | 참조 연결 여부) — docs/playtest/FIXES.md `## FX56` 에 붙인다. 사용: node tools/fx56_table.mjs
import fs from 'node:fs';
import { deriveRefs, refKey, entryRef } from '../src/client/runscreens/eventrefs.js';
const J = (n) => JSON.parse(fs.readFileSync(new URL(`../data/v2/${n}.json`, import.meta.url), 'utf8'));
const evs = J('events').events;
const nm = new Map();
for (const c of J('coins').coins ?? J('coins')) nm.set(`coin:${c.id}`, c.name);
for (const r of J('relics').relics) nm.set(`relic:${r.id}`, r.name);
for (const i of J('items').items) nm.set(`item:${i.id}`, i.name);
const CURSE = new Set(['EV_overdue_notice', 'EV_curse_shrine', 'EV_ominous_gift', 'EV_curse_market', 'EV_debt_octopus', 'EV_hex_tattoo', 'EV_backalley_dealer']);
const label = (k) => (k.startsWith('cat:') ? `범주 ${k.slice(4)}` : nm.get(k) || k);
const lines = ['| 이벤트 ID | 선택지 | 언급된 것(라벨 구절) | 구체/범주 | 참조 연결 |', '|---|---|---|---|---|'];
let nSpecific = 0; let nCat = 0; let nOwn = 0;
for (const ev of evs) {
  const tag = CURSE.has(ev.id) ? `${ev.id} (저주)` : ev.id;
  let any = false;
  ev.choices.forEach((c, i) => {
    const d = deriveRefs(c);
    const have = new Map((c.refs || []).map((en) => [refKey(entryRef(en)), en]));
    const rows = [];
    for (const [k, en] of have) {
      const cat = k.startsWith('cat:');
      if (cat) nCat++; else nSpecific++;
      rows.push(`「${en.text}」→ ${label(k)}`);
    }
    const kinds = [...have.keys()].map((k) => (k.startsWith('cat:') ? '범주' : '구체'));
    const own = [];
    for (const e of [...(c.effects || []), ...((c.chance && [...(c.chance.effects || []), ...(c.chance.else || [])]) || [])]) {
      if (e.op === 'combat') own.push(`전투(${e.encounter.length}) 연결 — 보상 ${e.rewards ? Object.keys(e.rewards).join('·') : '없음'}`);
      if (e.op === 'shop') own.push('상점 연결');
      if (['removeCoin', 'loseRelic', 'upgradeFace', 'swapFaces', 'mergeCoin'].includes(e.op)) { own.push(`내 것 고르기(${e.op})`); nOwn++; }
    }
    if (!rows.length && !own.length) return;
    any = true;
    const picks = own.some((x) => x.startsWith('내 것'));
    const status = rows.length ? `연결 ${rows.length}${d.length > have.size ? ' (누락!)' : ''}${picks ? ' · 내 것 고르기는 고르기 화면 몫' : ''}` : picks ? '내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌' : '라벨이 코인·유물·소모품을 말하지 않음(전투 뒤 보상 화면·상점 화면이 카드를 보여 줌)';
    lines.push(`| ${tag} | ${i + 1} | ${[...rows, ...own].join('<br>') || '—'} | ${[...new Set(kinds)].join('·') || '해당 없음'} | ${status} |`);
  });
  if (!any) lines.push(`| ${tag} | — | 코인·유물·소모품 언급 없음 | — | 해당 없음 |`);
}
console.log(lines.join('\n'));
console.log(`\n합계: 구체 ${nSpecific} · 범주 ${nCat} · 내 것 고르기 ${nOwn}`);
