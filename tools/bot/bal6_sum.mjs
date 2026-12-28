// BAL6 S1·S2 요약: out/bal6/{on,off}.json → 클리어율·종족 격차·태그 쏠림. 사용: node tools/bot/bal6_sum.mjs [on.json off.json]
import { readFileSync } from 'node:fs';
import { metrics } from './depth_audit_v2.mjs';

const [onP, offP] = [process.argv[2] ?? 'out/bal6/on.json', process.argv[3] ?? 'out/bal6/off.json'];
const on = JSON.parse(readFileSync(onP, 'utf8'));
const off = JSON.parse(readFileSync(offP, 'utf8'));
const SP = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const f = (x, d = 1) => Number(x).toFixed(d);
const out = [];
for (const p of on.meta.policies) {
  out.push(`#### 정책 ${p} (시드 ${on.meta.seeds}/종족)`, '| 종족 | ON 클리어 | OFF | Δ | ON 평균 최대점유 | OFF | ON 지배도달 | OFF | ON 지배 태그 종류 | OFF | ON 1위 태그 | 서로 다른 지배 태그로 끝난 런(ON/OFF) |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  const gap = { on: [], off: [] };
  const all = { on: { n: 0, dom: 0, max: 0, w: 0 }, off: { n: 0, dom: 0, max: 0, w: 0 } };
  for (const sp of SP) {
    const a = on.agg[p][sp], b = off.agg[p][sp];
    const ma = metrics(a), mb = metrics(b);
    gap.on.push(ma.clear); gap.off.push(mb.clear);
    const kinds = (s) => Object.keys(s.tagDomBy ?? {}).length;
    const topTag = Object.entries(a.tagDomBy ?? {}).sort((x, y) => y[1] - x[1])[0];
    // 서로 다른 지배 태그로 끝난 런 비율 = 1 − (가장 흔한 지배 태그 런 / 지배 런)
    const diverse = (s) => { const v = Object.values(s.tagDomBy ?? {}); const t = v.reduce((x, y) => x + y, 0); return t ? 1 - Math.max(...v) / t : 0; };
    for (const [k, s, m] of [['on', a, ma], ['off', b, mb]]) { all[k].n += s.tagN; all[k].dom += s.tagDom ?? 0; all[k].max += s.tagMaxSum; all[k].w += s.wins; }
    out.push(`| ${sp} | ${f(ma.clear)}% | ${f(mb.clear)}% | ${f(ma.clear - mb.clear)} | ${f(a.tagMaxSum / a.tagN, 3)} | ${f(b.tagMaxSum / b.tagN, 3)} | ${f(((a.tagDom ?? 0) / a.tagN) * 100)}% | ${f(((b.tagDom ?? 0) / b.tagN) * 100)}% | ${kinds(a)} | ${kinds(b)} | ${topTag ? `${topTag[0]} ${f((topTag[1] / a.tagN) * 100, 0)}%` : '-'} | ${f(diverse(a) * 100, 0)}% / ${f(diverse(b) * 100, 0)}% |`);
  }
  const spread = (v) => Math.max(...v) - Math.min(...v);
  const A = all.on, B = all.off;
  out.push(`| **전체** | ${f((A.w / A.n) * 100)}% | ${f((B.w / B.n) * 100)}% | ${f((A.w / A.n - B.w / B.n) * 100)} | ${f(A.max / A.n, 3)} | ${f(B.max / B.n, 3)} | ${f((A.dom / A.n) * 100)}% | ${f((B.dom / B.n) * 100)}% | | | | |`);
  out.push('', `종족 격차(최대−최소 클리어율): ON ${f(spread(gap.on))}%p · OFF ${f(spread(gap.off))}%p (기준 ≤ 14%p)`, '');
  // 최대 점유율 분포(0.05 구간) — 전 종족 합
  const hist = (s) => { const h = Array(20).fill(0); let n = 0; for (const sp of SP) { const st = s.agg[p][sp]; for (const [k, v] of Object.entries(st.tagHist ?? {})) { h[Number(k)] += v; n += v; } } return h.map((v) => v / n); };
  const ha = hist(on), hb = hist(off);
  out.push('최대 점유율 분포(전 종족, 구간 하한 → ON/OFF 비율%)', '| 구간 | ' + [4, 5, 6, 7, 8, 9, 10, 11, 12, 14].map((i) => `${i * 5}%`).join(' | ') + ' |', '|---|' + '---|'.repeat(10));
  const bins = [[4], [5], [6], [7], [8], [9], [10], [11], [12, 13], [14, 15, 16, 17, 18, 19]];
  out.push('| ON / OFF | ' + bins.map((b) => `${f(b.reduce((s, i) => s + ha[i], 0) * 100, 0)} / ${f(b.reduce((s, i) => s + hb[i], 0) * 100, 0)}`).join(' | ') + ' |', '');
}
console.log(out.join('\n'));
