// Q10 일회성: v2 이전 대상 데이터 스캔(수동 목록 근거 확인용). 실행: node tools/q10_scan.mjs
import { readFileSync } from 'node:fs';
const L = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const coins = L('coins').coins, relics = L('relics').relics, items = L('items').items;
const en = L('enemies'), bosses = L('bosses').bosses, events = L('events').events, species = L('species').species;

function walk(effs, fn, path = '') {
  for (const [i, e] of (effs || []).entries()) {
    fn(e, `${path}[${i}]`);
    if (e.cond) fn({ op: '__cond', cond: e.cond }, path);
    walk(e.then, fn, `${path}.then`); walk(e.else, fn, `${path}.else`); walk(e.effects, fn, `${path}.effects`);
    if (e.op === 'vision') for (const t of e.triggers || []) { fn({ op: '__trig', t }, path); walk(t.effects, fn, `${path}.vision`); }
  }
}
function condVars(c, out) {
  if (!c) return out;
  if (c.var) out.add(c.var);
  if (c.pattern) out.add('pattern');
  for (const k of ['all', 'any']) for (const x of c[k] || []) condVars(x, out);
  if (c.not) condVars(c.not, out);
  return out;
}
const sum = (o) => JSON.stringify(o);
console.log('== coins with vision/calls/foresee/retain/retoss/mojo/luck(anywhere incl up)');
for (const c of coins) {
  const ops = new Set();
  const faces = { ...c.faces };
  for (const [k, v] of Object.entries(c.up || {})) if (typeof v === 'object') faces['up' + k] = v;
  for (const [k, f] of Object.entries(faces)) {
    walk(f.instant, (e) => ops.add(e.op)); walk(f.payout, (e) => ops.add(e.op));
  }
  const flags = ['vision', 'calls', 'foresee'].filter((o) => ops.has(o));
  if (flags.length || c.retain) console.log(c.id, c.name, flags.join(','), c.retain ? 'RETAIN' : '', Object.keys(faces).join(''));
}
console.log('== coin tags', [...new Set(coins.flatMap((c) => c.tags))]);
console.log('== coins with cond/scale vars');
for (const c of coins) {
  const vs = new Set();
  for (const f of [...Object.values(c.faces), ...Object.values(c.up || {}).filter((x) => typeof x === 'object')]) {
    for (const st of ['instant', 'payout']) walk(f[st], (e) => { if (e.cond) condVars(e.cond, vs); if (e.scale) vs.add('scale:' + e.scale.by); if (e.timesScale) vs.add('tscale:' + e.timesScale.by); });
  }
  if (vs.size) console.log(c.id, [...vs].join(','));
}
console.log('== coin face up keys / up.cost/edge');
for (const c of coins) { const k = Object.keys(c.up || {}); if (k.some((x) => !['H', 'T'].includes(x))) console.log(c.id, k.join(',')); }

console.log('== relics');
for (const r of relics) {
  const ops = new Set(); const vs = new Set(); const ons = [];
  for (const t of r.triggers || []) { ons.push(t.on + (t.filter ? sum(t.filter) : '')); walk(t.effects, (e) => { ops.add(e.op === 'apply' ? 'apply:' + e.status : e.op); if (e.cond) condVars(e.cond, vs); if (e.scale) vs.add('scale:' + e.scale.by); }); }
  if (r.manual) walk(r.manual.effects, (e) => ops.add(e.op));
  console.log(r.id, r.kind, r.name, '| mods', sum(r.modifiers || {}), '| on', ons.join(' '), '| ops', [...ops].join(','), '| vars', [...vs].join(','), r.manual ? 'MANUAL' : '');
}
console.log('== items');
for (const it of items) { const ops = []; walk(it.effects, (e) => ops.push(e.op === 'apply' ? `apply:${e.status}:${e.n}` : `${e.op}:${e.n ?? e.target ?? ''}`)); console.log(it.id, it.name, it.target, ops.join(',')); }
console.log('== enemies reactive/until vars, statuses, triggers');
for (const e of [...en.enemies, ...bosses]) {
  const vs = new Set(); const st = new Set(); const ops = new Set();
  const ai = (a) => { if (!a) return; for (const r of a.rules || []) condVars(r.when, vs); for (const p of a.phases || []) { condVars(p.until, vs); walk(p.onEnter, (x) => { if (x.op === 'apply') st.add(x.status); ops.add(x.op); }); ai(p.ai); } ai(a.fallback); };
  ai(e.ai);
  for (const m of Object.values(e.moves)) walk(m.effects, (x) => { ops.add(x.op); if (x.op === 'apply') st.add(x.status); if (x.cond) condVars(x.cond, vs); });
  for (const t of e.triggers || []) { ops.add('on:' + t.on); walk(t.effects, (x) => { if (x.op === 'apply') st.add(x.status); }); }
  if (vs.size || [...st].some((s) => !['strength', 'weak', 'vulnerable', 'melt', 'spikes'].includes(s)) || ops.has('luck')) console.log(e.id, e.name, e.ai.type, '| vars', [...vs].join(','), '| st', [...st].join(','), '| ops', [...ops].join(','), e.immune ? 'immune:' + e.immune : '');
}
console.log('== events');
for (const ev of events) {
  const ops = []; const vs = new Set();
  for (const ch of ev.choices) {
    if (ch.require) condVars(ch.require, vs);
    const f = (x) => { ops.push(x.op === 'modifier' ? `modifier:${x.key}:${x.n}` : x.op === 'nextCombat' ? `nextCombat:${x.status}:${x.n}` : x.op); if (x.cond) condVars(x.cond, vs); };
    walk(ch.effects, f); if (ch.chance) { walk(ch.chance.effects, f); walk(ch.chance.else, f); }
  }
  console.log(ev.id, ev.name, '|', ops.join(','), '| vars', [...vs].join(','));
}
console.log('== species');
for (const s of species) console.log(s.id, sum(s.modifiers || {}), sum(s.triggers || []));
