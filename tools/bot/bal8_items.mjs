// BAL8: 감사 JSON 의 런 종료 시 보유 현황 — 저주 코인/유물 보유 런 비율과 그 클리어율. 사용: node tools/bot/bal8_items.mjs out/bal8/<label>.json [정책]
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pol = process.argv[3] ?? 'd';
const st = r.agg[pol].all;
const rows = Object.entries(st.items ?? {});
const sum = (f) => rows.filter(([k]) => f(k)).reduce((a, [, v]) => ({ n: a.n + v.n, w: a.w + v.w }), { n: 0, w: 0 });
console.log('런', st.runs, '클리어', st.wins, '평균 저주 토스/런', ((st.curseTosses ?? 0) / st.runs).toFixed(2), '저주 열기/런', ((st.curseHeat ?? 0) / st.runs).toFixed(2));
const cc = sum((k) => k.startsWith('C:CUR_'));
console.log('저주 코인(종류 합, 런×종류):', cc.n, '→ 런당', (cc.n / st.runs).toFixed(2));
for (const [k, v] of rows.filter(([k]) => k.startsWith('C:CUR_') || /^R:REL_(dealer_card|black_envelope|hexed_compass|pawn_ticket)$/.test(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 25)) console.log(k.padEnd(28), 'n', String(v.n).padStart(3), 'win', ((100 * v.w) / v.n).toFixed(0) + '%');
