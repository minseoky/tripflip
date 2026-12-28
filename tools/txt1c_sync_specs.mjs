// TXT1c: 문구 다이어트로 바뀐 data/v2 문구를 spec 파일(coin_pool_spec·curse_spec·job_spec)에 되돌려 맞춘다.
// 테스트가 spec 과 실제 데이터를 deepEqual 로 비교하고, d3_apply_*·d4_apply_job 이 spec 에서 데이터를 재생성하기 때문에
// spec 이 옛 문구를 들고 있으면 재생성 때 문구가 되살아난다. 멱등.   node tools/txt1c_sync_specs.mjs [--dry-run]
import fs from 'fs';
const DRY = process.argv.includes('--dry-run');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const live = { coins: rd('data/v2/coins.json').coins, relics: rd('data/v2/relics.json').relics, events: rd('data/v2/events.json').events, species: rd('data/v2/species.json').species };
const by = (a) => new Map(a.map((x) => [x.id, x]));
const L = { coins: by(live.coins), relics: by(live.relics), events: by(live.events), species: by(live.species) };
let changed = 0;
const setOrDel = (obj, k, v) => {
  if (v === undefined || v === null) { if (k in obj) { delete obj[k]; changed++; } } else if (obj[k] !== v) { obj[k] = v; changed++; }
};
const syncCoin = (c) => { const l = L.coins.get(c.id); if (l) setOrDel(c, 'flavor', l.flavor); };
const syncRelic = (r) => { const l = L.relics.get(r.id); if (l) { setOrDel(r, 'text', l.text); setOrDel(r, 'flavor', l.flavor); } };
const syncEvent = (e) => {
  const l = L.events.get(e.id); if (!l) return;
  if (JSON.stringify(e.text) !== JSON.stringify(l.text)) { e.text = l.text; changed++; }
  (e.choices || []).forEach((c, i) => {
    const lc = l.choices[i]; if (!lc) return;
    for (const k of ['label', 'resultText', 'shopEndText', 'shopLeaveText']) if (k in c || k in lc) setOrDel(c, k, lc[k]);
    if (c.chance || lc.chance) for (const k of ['resultText', 'elseText']) if (c.chance && (k in c.chance || (lc.chance && k in lc.chance))) setOrDel(c.chance, k, lc.chance && lc.chance[k]);
  });
};
const files = {
  'data/v2/coin_pool_spec.json': (j) => { (j.coins || []).forEach(syncCoin); (j.relics || []).forEach(syncRelic); },
  'data/v2/curse_spec.json': (j) => { (j.curses || []).forEach(syncCoin); (j.supportCoins || []).forEach(syncCoin); (j.relics || []).forEach(syncRelic); (j.events || []).forEach(syncEvent); },
  'data/v2/job_spec.json': (j) => {
    (j.newCoins || []).forEach(syncCoin);
    for (const [sp, arr] of Object.entries(j.classes || {})) {
      const ls = L.species.get(sp); if (!ls) continue;
      for (const c of arr) { const lj = (ls.jobClasses || []).find((x) => x.tag === c.tag); if (lj) { setOrDel(c, 'name', lj.name); setOrDel(c, 'line', lj.line); setOrDel(c, 'feel', lj.feel); } }
    }
  },
};
for (const [f, fn] of Object.entries(files)) {
  const j = rd(f); const before = changed; fn(j);
  console.log(f, '바뀐 필드', changed - before);
  if (!DRY && changed > before) fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
}
