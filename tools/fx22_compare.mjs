// FX22: 저주 시점 변경 전/후 비교표(마크다운). usage: node tools/fx22_compare.mjs out/fx22/before.json out/fx22/after.json
import { readFileSync } from 'node:fs';
import { metrics } from './bot/depth_audit_v2.mjs';

const [b, a] = process.argv.slice(2).map((p) => JSON.parse(readFileSync(p, 'utf8')));
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const dl = (x, y, d = 1) => (Number.isFinite(x) && Number.isFinite(y) ? `${y - x >= 0 ? '+' : ''}${(y - x).toFixed(d)}` : '-');
const out = [];
out.push('| 정책 | 클리어 전→후 | 막1 보스 | 막2 | 막3 | 터짐/토스 | 정산 열기 | 위험 0 토스 | 판정 0회 턴 | 오류 |');
out.push('|---|---|---|---|---|---|---|---|---|---|');
for (const p of b.meta.policies) {
  const x = metrics(b.agg[p].all);
  const y = metrics(a.agg[p].all);
  const big = Math.abs(y.clear - x.clear) >= 3 ? ' **±3%p 이상**' : '';
  out.push(`| ${p} | ${f(x.clear)} → ${f(y.clear)} (${dl(x.clear, y.clear)}%p)${big} | ${f(x.boss1)} → ${f(y.boss1)} | ${f(x.boss2)} → ${f(y.boss2)} | ${f(x.boss3)} → ${f(y.boss3)} | ${f(x.bust)} → ${f(y.bust)} | ${f(x.cashHeat)} → ${f(y.cashHeat)} | ${f(x.zeroRisk)} → ${f(y.zeroRisk)} | ${f(x.noCheckTurn)} → ${f(y.noCheckTurn)} | ${x.errors}/${y.errors} |`);
}
out.push('');
out.push('저주 코인이 주머니에 든 채 끝난 런(런 끝 시점 보유 기준, 전 정책 합산)');
out.push('| 코인 | 런 수(전/후) | 클리어 전 | 클리어 후 | 변화 |');
out.push('|---|---|---|---|---|');
const sum = (r) => {
  const it = {};
  for (const p of r.meta.policies) for (const [k, v] of Object.entries(r.agg[p].all.items ?? {})) { it[k] ??= { n: 0, w: 0 }; it[k].n += v.n; it[k].w += v.w; }
  return it;
};
const ib = sum(b);
const ia = sum(a);
let tn = [0, 0, 0, 0];
for (const k of Object.keys({ ...ib, ...ia }).filter((k) => k.startsWith('C:CUR_')).sort()) {
  const x = ib[k] ?? { n: 0, w: 0 };
  const y = ia[k] ?? { n: 0, w: 0 };
  tn = [tn[0] + x.n, tn[1] + x.w, tn[2] + y.n, tn[3] + y.w];
  out.push(`| ${k.slice(2)} | ${x.n}/${y.n} | ${f((100 * x.w) / Math.max(1, x.n))}% | ${f((100 * y.w) / Math.max(1, y.n))}% | ${dl((100 * x.w) / Math.max(1, x.n), (100 * y.w) / Math.max(1, y.n))}%p |`);
}
out.push(`| (합계, 중복 포함) | ${tn[0]}/${tn[2]} | ${f((100 * tn[1]) / Math.max(1, tn[0]))}% | ${f((100 * tn[3]) / Math.max(1, tn[2]))}% | ${dl((100 * tn[1]) / Math.max(1, tn[0]), (100 * tn[3]) / Math.max(1, tn[2]))}%p |`);
out.push('');
out.push('저주 자동 토스 비용(계측: toss 이벤트 auto:true; 전 정책 합산)');
const cost = (r) => {
  let ct = 0;
  let ch = 0;
  let turns = 0;
  for (const p of r.meta.policies) { const s = r.agg[p].all; ct += s.curseTosses ?? 0; ch += s.curseHeat ?? 0; turns += s.turnsAll; }
  return { ct, ch, turns };
};
const cb = cost(b);
const ca = cost(a);
out.push(`- 저주 자동 토스 횟수: ${cb.ct} → ${ca.ct} / 열기 가산 합: ${cb.ch} → ${ca.ch} / 턴당 저주 열기: ${f(cb.ch / Math.max(1, cb.turns), 3)} → ${f(ca.ch / Math.max(1, ca.turns), 3)}`);
console.log(out.join('\n'));
