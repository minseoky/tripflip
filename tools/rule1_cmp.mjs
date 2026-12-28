// RULE1 전/후 비교: out/rule1/before.json(pct 모드=v8) vs after.json(flat 모드) 의 d 정책 집계를 종족별·합계로 표로 낸다.
// 사용: node tools/rule1_cmp.mjs  → 마크다운 표(표준출력). 95% 신뢰구간은 Wilson(승률·터짐률).
import { readFileSync } from 'node:fs';

const load = (p) => JSON.parse(readFileSync(new URL(`../out/rule1/${p}.json`, import.meta.url), 'utf8')).agg.d;
const B = load('before');
const A = load('after');
const wilson = (k, n) => {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
};
const pct = (x) => `${(100 * x).toFixed(1)}`;
const ci = (k, n) => { const [a, b] = wilson(k, n); return `${pct(k / n)} [${pct(a)}~${pct(b)}]`; };
const sum = (o, key) => Object.values(o).reduce((s, v) => s + (v[key] || 0), 0);
const names = { SP_glim: '글림', SP_moog: '무그', SP_carapace: '카라파스', SP_zizi: '지지', SP_null: '눌', SP_echo: '에코' };
const row = (label, b, a) => {
  const f = (o) => [
    ci(o.wins, o.runs), (o.floors / o.runs).toFixed(1), (o.cashHeatSum / Math.max(1, o.cashouts)).toFixed(2), ci(o.busts, o.bustChecks), (o.tosses / Math.max(1, o.turnsAll)).toFixed(2),
  ];
  const fb = f(b);
  const fa = f(a);
  return `| ${label} | ${fb[0]} → ${fa[0]} | ${fb[1]} → ${fa[1]} | ${fb[2]} → ${fa[2]} | ${fb[3]} → ${fa[3]} | ${fb[4]} → ${fa[4]} |`;
};
console.log('| 종족 | 클리어율 % (n=10, 95% CI) | 평균 층 | 정산 열기 | 터짐률 % (토스 판정당) | 턴당 토스 |');
console.log('|---|---|---|---|---|---|');
for (const sp of Object.keys(names)) console.log(row(names[sp], B[sp], A[sp]));
const tot = (o) => ({ runs: sum(o, 'runs'), wins: sum(o, 'wins'), floors: sum(o, 'floors'), cashHeatSum: sum(o, 'cashHeatSum'), cashouts: sum(o, 'cashouts'), busts: sum(o, 'busts'), bustChecks: sum(o, 'bustChecks'), tosses: sum(o, 'tosses'), turnsAll: sum(o, 'turnsAll') });
console.log(row('**전체(n=60)**', tot(B), tot(A)));
