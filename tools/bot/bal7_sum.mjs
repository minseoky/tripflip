// BAL7 요약: node tools/bot/bal7_sum.mjs out/bal7/<라벨>.json [더 많은 json…]
// 정책별 클리어·체력 손실·보스 격파·턴·정산 열기, 종족별 클리어, 열기 구간별 이득/터짐 손실.
import { readFileSync } from 'node:fs';
import { metrics } from './depth_audit_v2.mjs';

const KO = { SP_glim: '글림', SP_moog: '무그', SP_carapace: '카라파스', SP_zizi: '지지', SP_null: '눌', SP_echo: '에코' };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
for (const file of process.argv.slice(2)) {
  const { agg, meta } = JSON.parse(readFileSync(file, 'utf8'));
  console.log(`\n### ${file} (시드/종족 ${meta.seeds})`);
  console.log('| 정책 | 런 | 클리어 | 평균 층 | 막1 | 막2 | 막3 | 전투당 체력 손실 | 전투 턴 | 정산 열기 | 터짐/토스 | 오류 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const p of meta.policies) {
    const m = metrics(agg[p].all);
    console.log(`| ${p} | ${m.runs} | **${f1(m.clear)}%** | ${f1(m.floors)} | ${f1(m.boss1)} | ${f1(m.boss2)} | ${f1(m.boss3)} | ${f1(m.hpLossPerBattle)} | ${f1(m.turnsPerBattle)} | ${f1(m.cashHeat)} | ${f1(m.bust)}% | ${m.errors} |`);
  }
  console.log(`\n종족별 클리어(%) | ${meta.policies.join(' | ')}`);
  for (const s of meta.species) console.log(`| ${KO[s] ?? s} | ${meta.policies.map((p) => f1(metrics(agg[p][s]).clear)).join(' | ')} |`);
  for (const p of meta.policies) {
    const sts = agg[p].all;
    const ch = sts.cashHist ?? {};
    const tot = Object.values(ch).reduce((a, b) => a + b, 0) || 1;
    console.log(`\n${p} 정산 열기 분포: ${Object.keys(ch).sort((a, b) => a - b).map((h) => `${h}:${((ch[h] / tot) * 100).toFixed(0)}%`).join(' ')}`);
    const hb = sts.heatBand ?? {};
    for (const k of ['0-3', '4-6', '7+']) {
      const h = hb[k];
      if (!h || !h.n) continue;
      const bustP = h.bust / h.n;
      const gain = h.gain / h.n;
      const loss = h.lost / h.n;
      console.log(`  토스 전 열기 ${k}: n=${h.n} 터짐 ${(bustP * 100).toFixed(1)}% · 평균 이득 ${gain.toFixed(2)} · 터짐 기대 손실 ${loss.toFixed(2)} · 순 ${(gain - loss).toFixed(2)} (이득·손실은 정산 가치 단위)`);
    }
  }
}
