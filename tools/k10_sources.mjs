// K10: 사전 키워드마다 "그 키워드가 실제로 나오는" 대표 유물/소모품/코인/적 하나씩을 골라 out/kw_sources_k10.json 에 쓴다(smoke_k10.py 가 읽음).
// 키워드가 5개 넘게 든 텍스트는 패널 상한(5)에 밀릴 수 있어 키워드 수가 적은 사례를 우선한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { createKeywordIndex } from '../src/shared/keywords.js';

const rd = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const kw = createKeywordIndex(rd('keywords.json'));
const relics = rd('relics.json').relics;
const items = rd('items.json').items;
const coins = rd('coins.json').coins;
const enemies = rd('enemies.json').enemies;

const best = {};
const offer = (id, kind, ref, text, extra = {}) => {
  const n = kw.hits(text).length;
  const cur = best[id] && best[id][kind];
  if (!cur || n < cur.n) (best[id] = best[id] || {})[kind] = { id: ref, n, ...extra };
};
for (const r of relics) for (const h of kw.hits(r.text)) offer(h.id, 'relic', r.id, r.text);
for (const i of items) for (const h of kw.hits(i.text)) offer(h.id, 'item', i.id, i.text);
for (const c of coins) for (const f of ['H', 'T', 'E']) { const t = c.faces && c.faces[f] && c.faces[f].text; if (t) for (const h of kw.hits(t)) offer(h.id, 'coin', c.id, t, { face: f }); }
for (const e of enemies) for (const t of [e.mechanic, e.vibe && e.vibe.text]) if (t) for (const h of kw.hits(t)) offer(h.id, 'enemy', e.id, t);

// 위 네 곳에 없는 키워드: 이벤트 선택지·도수·업적·상점 서비스·코인 태그 등 다른 데이터의 첫 출현(화면 경로 판단용)
for (const e of rd('events.json').events) e.choices.forEach((c, i) => { for (const h of kw.hits(c.label)) offer(h.id, 'event', e.id, c.label, { choice: i }); });
for (const d of rd('acts.json').doses) for (const h of kw.hits(d.text)) offer(h.id, 'dose', String(d.dose ?? d.id ?? d.n), d.text);
for (const a of rd('achievements.json').achievements) for (const h of kw.hits(a.text)) offer(h.id, 'ach', a.id, a.text);
for (const c of coins) for (const t of c.tags || []) for (const h of kw.hits(String(t))) offer(h.id, 'cointag', c.id, String(t));

const out = kw.list.map((k) => ({ id: k.id, name: k.name, category: k.category, scan: k.scan !== false, src: best[k.id] || {} }));
writeFileSync(new URL('../out/kw_sources_k10.json', import.meta.url), JSON.stringify(out, null, 1));
const none = out.filter((k) => k.scan && !Object.keys(k.src).length);
console.log(`키워드 ${out.length}개 중 본문 출처 없음 ${none.length}:`, none.map((k) => `${k.id}(${k.category})`).join(' '));
