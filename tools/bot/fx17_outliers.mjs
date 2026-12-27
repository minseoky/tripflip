// FX17: depth_audit_v2 결과 JSON(st.items)에서 코인·유물별 승률 기여 이상치(상·하위 5%)와 사용률을 마크다운으로 출력
// 사용: node tools/bot/fx17_outliers.mjs out/bal2/fx17_items.json [--min 40] [--policies c0,c,d]
import { readFileSync } from 'node:fs';
const file = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const min = Number(arg('--min', 40));
const pols = arg('--policies', 'c0,c,d').split(',');
const res = JSON.parse(readFileSync(file, 'utf8'));
const CHANGED = new Set(['UNC_prophecy', 'COM_call_card', 'RAR_house_key', 'RAR_dealer_glove', 'RAR_third_eye', 'REL_callers_ring', 'REL_pair_pin']);
const items = {};
let runs = 0;
let wins = 0;
for (const p of pols) {
  const all = res.agg[p]?.all;
  if (!all) continue;
  runs += all.runs; wins += all.wins;
  for (const [k, v] of Object.entries(all.items ?? {})) { const it = (items[k] ??= { n: 0, w: 0 }); it.n += v.n; it.w += v.w; }
}
const base = wins / runs;
const rows = Object.entries(items).filter(([, v]) => v.n >= min).map(([k, v]) => {
  const wr = v.w / v.n;
  const se = Math.sqrt((base * (1 - base)) / v.n);
  return { k, n: v.n, use: v.n / runs, wr, d: wr - base, z: (wr - base) / se };
}).sort((a, b) => b.d - a.d);
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const line = (r) => `| ${r.k.slice(2)}${CHANGED.has(r.k.slice(2)) ? ' ★M1' : ''} | ${r.k[0] === 'C' ? '코인' : '유물'} | ${r.n} | ${pct(r.use)} | ${pct(r.wr)} | ${r.d >= 0 ? '+' : ''}${(r.d * 100).toFixed(1)}%p | ${r.z.toFixed(1)} |`;
const cut = Math.max(1, Math.round(rows.length * 0.05));
console.log(`전체 ${runs}런(정책 ${pols.join('·')}), 기준 승률 ${pct(base)}, 표본 ≥${min}런인 항목 ${rows.length}개, 상·하위 5% = ${cut}개씩`);
const head = '| 항목 | 종류 | 보유 런 | 사용률 | 보유 시 승률 | 기준 대비 | z |\n|---|---|---|---|---|---|---|';
console.log('\n상위\n' + head); rows.slice(0, cut).forEach((r) => console.log(line(r)));
console.log('\n하위\n' + head); rows.slice(-cut).forEach((r) => console.log(line(r)));
console.log('\nM1 정체성 변경 7건\n' + head);
for (const id of CHANGED) { const r = rows.find((x) => x.k.slice(2) === id); console.log(r ? line(r) : `| ${id} | - | <${min}런 | | | | |`); }
const low = Object.entries(items).filter(([, v]) => v.n / runs < 0.02).length;
console.log(`\n사용률 2% 미만 항목(표본 부족 포함): ${low}개`);
