// BAL8: 감사 JSON 의 유물 보유 런 수·클리어율(생존 편향 주의). 사용: node tools/bot/bal8_relstat.mjs out/bal8/<label>.json [최소 n=5]
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const min = Number(process.argv[3] ?? 5);
const st = r.agg.d?.all ?? r.agg[Object.keys(r.agg)[0]].all;
const rows = Object.entries(st.items ?? {}).filter(([k, v]) => k.startsWith('R:') && v.n >= min).sort((a, b) => b[1].n - a[1].n);
console.log('런', st.runs, '클리어', st.wins);
for (const [k, v] of rows) console.log(k.padEnd(26), String(v.n).padStart(3), `${((100 * v.w) / v.n).toFixed(0)}%`);
