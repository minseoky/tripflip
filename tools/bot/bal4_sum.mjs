// BAL4 S1/S2 요약: out/bal4/s12/*_{cheap,d}.json 의 정책별 클리어를 base 와 비교한다.
// 사용: node tools/bot/bal4_sum.mjs [--dir out/bal4/s12]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const dir = process.argv.includes('--dir') ? process.argv[process.argv.indexOf('--dir') + 1] : 'out/bal4/s12';
const TIM = { lead_slug: '첫', bad_vibe: '첫', hot_coal: '첫', mimic_mold: '첫', moth_hole: '첫', tab_ledger: '끝', late_fee: '끝', leech_seal: '끝', mold_spread: '끝', gnaw_interest: '끝', ominous_clap: '터', ash_pile: '터', salt_wound: '터', double_bill: '터', rust_lock: '손', wet_fuse: '손', staring_eye: '손', shadow_debt: '손' };
const POLS = ['a', 'c0', 'c', 'd'];
const load = (name) => {
  const m = {};
  for (const mode of ['cheap', 'd']) {
    const f = `${dir}/${name}_${mode}.json`;
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    for (const p of Object.keys(r.agg)) m[p] = r.agg[p].all;
  }
  return m;
};
const pc = (s) => (s ? (100 * s.wins) / s.runs : NaN);
const base = load('base');
const names = [...new Set(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/_(cheap|d)\.json$/, '')))].filter((n) => n !== 'base');
const f = (x) => (Number.isNaN(x) ? '-' : (x >= 0 ? '+' : '') + x.toFixed(1));
console.log('| 시나리오 | 시점 | ' + POLS.map((p) => `${p} Δ`).join(' | ') + ' | c·c0 평균 Δ | 전 정책 평균 Δ |');
console.log('|---|---|' + POLS.map(() => '---').join('|') + '|---|---|');
console.log('| base(0장) | - | ' + POLS.map((p) => (base[p] ? pc(base[p]).toFixed(1) + '% (' + base[p].runs + ')' : '-')).join(' | ') + ' | | |');
const groups = { single: [], pair: [] };
for (const n of names) {
  const m = load(n);
  const d = POLS.map((p) => (m[p] && base[p] ? pc(m[p]) - pc(base[p]) : NaN));
  const ok = (a) => a.filter((x) => !Number.isNaN(x));
  const avg = (a) => (ok(a).length ? ok(a).reduce((s, x) => s + x, 0) / ok(a).length : NaN);
  const row = { n, tim: n.startsWith('pair_') ? '' : TIM[n.slice(4)], d, cc: avg([d[1], d[2]]), all: avg(d) };
  (n.startsWith('pair_') ? groups.pair : groups.single).push(row);
  console.log(`| ${n} | ${row.tim} | ${d.map(f).join(' | ')} | ${f(row.cc)} | ${f(row.all)} |`);
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
for (const [k, g] of Object.entries(groups)) {
  if (!g.length) continue;
  console.log(`\n${k} 평균 Δ: ` + POLS.map((p, i) => `${p} ${f(mean(g.map((r) => r.d[i]).filter((x) => !Number.isNaN(x))))}`).join(' · ') + ` · 전 정책 ${f(mean(g.map((r) => r.all).filter((x) => !Number.isNaN(x))))}`);
  console.log(`이득(전 정책 평균 Δ>0): ${g.filter((r) => r.all > 0).map((r) => r.n).join(', ') || '없음'}`);
}
for (const t of ['첫', '끝', '터', '손']) {
  const g = groups.single.filter((r) => r.tim === t);
  if (g.length) console.log(`시점 ${t}: 평균 Δ(전 정책) ${f(mean(g.map((r) => r.all).filter((x) => !Number.isNaN(x))))}`);
}

// 평균 도달 층 Δ(클리어율이 바닥에 붙어 둔감할 때 보조 지표)
const fl = (s) => (s ? s.floors / s.runs : NaN);
const loadAll = (name) => load(name);
console.log('\n| 시나리오 | c 층 Δ | d 층 Δ |\n|---|---|---|');
console.log(`| base | ${fl(base.c).toFixed(2)} | ${fl(base.d).toFixed(2)} |`);
let sc = [], sd = [];
for (const n of names.filter((x) => !x.startsWith('pair_'))) { const m = loadAll(n); const a = fl(m.c) - fl(base.c), b = fl(m.d) - fl(base.d); if (!Number.isNaN(a)) sc.push(a); if (!Number.isNaN(b)) sd.push(b); console.log(`| ${n} | ${f(a)} | ${f(b)} |`); }
console.log(`| 단독 평균 | ${f(mean(sc))} | ${f(mean(sd))} |`);
sc = []; sd = [];
for (const n of names.filter((x) => x.startsWith('pair_'))) { const m = loadAll(n); const a = fl(m.c) - fl(base.c), b = fl(m.d) - fl(base.d); if (!Number.isNaN(a)) sc.push(a); if (!Number.isNaN(b)) sd.push(b); }
console.log(`| 2장 평균 | ${f(mean(sc))} | ${f(mean(sd))} |`);
