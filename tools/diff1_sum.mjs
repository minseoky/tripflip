// DIFF1: 측정 결과 요약 — 사용: node tools/diff1_sum.mjs out/diff1/a.json [b.json ...]
// 정책별: 클리어율·종족 격차·막1 보스 격파(진입 대비)·하우스 도달/격파·열기 분포(토스 구간·정산 열기)·위험 0 토스 비중·오류.
import { readFileSync } from 'node:fs';

const pct = (a, b) => (b > 0 ? `${((100 * a) / b).toFixed(1)}%` : '-');
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  console.log(`\n== ${f}  (${j.meta.label}, seeds ${j.meta.seeds}×${j.meta.species.length}, seed0 ${j.meta.seed0})`);
  for (const [pol, g] of Object.entries(j.agg)) {
    const a = g.all;
    const sp = Object.entries(g).filter(([k]) => k !== 'all').map(([k, v]) => [k, v.wins / v.runs]);
    const gap = sp.length ? 100 * (Math.max(...sp.map((x) => x[1])) - Math.min(...sp.map((x) => x[1]))) : 0;
    const hb = a.heatBand ?? {};
    const tn = Object.values(hb).reduce((n, x) => n + x.n, 0);
    const ch = Object.values(a.cashHist ?? {}).reduce((n, x) => n + x, 0);
    const chAvg = Object.entries(a.cashHist ?? {}).reduce((n, [k, x]) => n + k * x, 0) / Math.max(1, ch);
    console.log(`[${pol}] 클리어 ${pct(a.wins, a.runs)} (${a.wins}/${a.runs}) · 종족 ${sp.map(([k, v]) => `${k.slice(3)} ${(100 * v).toFixed(0)}`).join(' ')} · 격차 ${gap.toFixed(1)}%p`);
    console.log(`     막1 보스 격파 ${pct(a.bossKill[1], a.bossTry[1])} · 막2 ${pct(a.bossKill[2], a.bossTry[2])} · 막3 ${pct(a.bossKill[3], a.bossTry[3])} · 하우스 도달 ${pct(a.bossTry[4], a.runs)} 격파 ${pct(a.bossKill[4], a.bossTry[4])} · 오류 ${a.errors} 소프트락 ${a.softlocks}`);
    console.log(`     토스 열기 구간 ${Object.entries(hb).map(([k, x]) => `${k}:${pct(x.n, tn)}`).join(' ')} · 위험0 토스 ${pct(a.zeroRisk, a.tosses)} · 정산 열기 평균 ${chAvg.toFixed(2)} · 터짐/토스 ${pct(a.busts, a.tosses)}`);
  }
}
