// BAL3: 확장 풀 코인 EV 이상치 — depth_audit_v2 결과 JSON(st.items·st.offer·st.coin)에서
//  ① 런 끝 보유 기준 승률 기여 상·하위 5% 코인  ② 보상 제시 대비 선택률(항상 고르는 / 절대 안 고르는)  ③ 손에 왔을 때 토스 사용률 하위
// 사용: node tools/bot/bal3_coins.mjs out/bal3/t4_out.json [--min 30] [--policies c0,c,d]
import { readFileSync } from 'node:fs';
const file = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const min = Number(arg('--min', 30));
const pols = arg('--policies', 'c0,c,d').split(',');
const res = JSON.parse(readFileSync(file, 'utf8'));
const items = {}; const offer = {}; const coin = {};
let runs = 0; let wins = 0;
const addTo = (dst, src, keys) => { for (const [k, v] of Object.entries(src ?? {})) { const it = (dst[k] ??= {}); for (const f of keys) it[f] = (it[f] ?? 0) + (v[f] ?? 0); } };
for (const p of pols) {
  const all = res.agg[p]?.all;
  if (!all) continue;
  runs += all.runs; wins += all.wins;
  addTo(items, all.items, ['n', 'w']); addTo(offer, all.offer, ['seen', 'pick']); addTo(coin, all.coin, ['toss', 'left']);
}
const base = wins / runs;
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const rows = Object.entries(items).filter(([k, v]) => k.startsWith('C:') && v.n >= min).map(([k, v]) => {
  const wr = v.w / v.n; const se = Math.sqrt((base * (1 - base)) / v.n);
  return { id: k.slice(2), n: v.n, wr, d: wr - base, z: (wr - base) / se };
}).sort((a, b) => b.d - a.d);
const cut = Math.max(1, Math.round(rows.length * 0.05));
console.log(`전체 ${runs}런(${pols.join('·')}), 기준 승률 ${pct(base)}, 표본 ≥${min} 코인 ${rows.length}개, 5% = ${cut}개`);
const L = (r) => `| ${r.id} | ${r.n} | ${pct(r.wr)} | ${(r.d >= 0 ? '+' : '') + (r.d * 100).toFixed(1)}%p | ${r.z.toFixed(1)} |`;
console.log('\n승률 기여 상위\n| 코인 | 보유 런 | 보유 시 승률 | 기준 대비 | z |\n|---|---|---|---|---|'); rows.slice(0, cut).forEach((r) => console.log(L(r)));
console.log('\n승률 기여 하위\n| 코인 | 보유 런 | 보유 시 승률 | 기준 대비 | z |\n|---|---|---|---|---|'); rows.slice(-cut).forEach((r) => console.log(L(r)));
const off = Object.entries(offer).filter(([, v]) => v.seen >= min).map(([id, v]) => ({ id, seen: v.seen, rate: v.pick / v.seen })).sort((a, b) => b.rate - a.rate);
const oc = Math.max(1, Math.round(off.length * 0.05));
console.log(`\n보상 제시 대비 선택률(제시 ≥${min}회 코인 ${off.length}개)\n상위\n| 코인 | 제시 | 선택률 |\n|---|---|---|`); off.slice(0, oc).forEach((r) => console.log(`| ${r.id} | ${r.seen} | ${pct(r.rate)} |`));
console.log('\n하위\n| 코인 | 제시 | 선택률 |\n|---|---|---|'); off.slice(-oc).forEach((r) => console.log(`| ${r.id} | ${r.seen} | ${pct(r.rate)} |`));
console.log(`선택률 0% 코인: ${off.filter((r) => r.rate === 0).map((r) => r.id).join(', ') || '없음'}`);
const use = Object.entries(coin).filter(([id, v]) => !id.startsWith('BAS_') && (v.toss + v.left) >= min * 3).map(([id, v]) => ({ id, n: v.toss + v.left, u: v.toss / (v.toss + v.left) })).sort((a, b) => a.u - b.u);
const uc = Math.max(1, Math.round(use.length * 0.05));
console.log(`\n손에 온 뒤 토스 사용률(손 ≥${min * 3}회 ${use.length}개)\n하위\n| 코인 | 손 | 사용률 |\n|---|---|---|`); use.slice(0, uc).forEach((r) => console.log(`| ${r.id} | ${r.n} | ${pct(r.u)} |`));
console.log('\n상위\n| 코인 | 손 | 사용률 |\n|---|---|---|'); use.slice(-uc).forEach((r) => console.log(`| ${r.id} | ${r.n} | ${pct(r.u)} |`));
