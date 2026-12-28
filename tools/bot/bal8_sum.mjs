// BAL8: 감사 JSON 여러 개를 한 표로. 사용: node tools/bot/bal8_sum.mjs out/bal8/a.json out/bal8/b.json ... (정책 d 기준, --pol c 로 변경)
// 클리어 ±95% 신뢰구간(정규근사)·막1/2/3 보스 격파·종족 격차·평균 층·오류.
import { readFileSync, existsSync } from 'node:fs';
const args = process.argv.slice(2);
const pi = args.indexOf('--pol');
const pol = pi >= 0 ? args.splice(pi, 2)[1] : 'd';
const f1 = (x) => (100 * x).toFixed(1);
console.log('| 설정 | 런 | 클리어 | ±95% | 평균 층 | 막1 격파 | 막2 | 막3 | 종족 격차 | 종족별(글/무/카/지/눌/에) | 오류 |\n|---|---|---|---|---|---|---|---|---|---|---|');
for (const p of args) {
  if (!existsSync(p)) { console.log(`| ${p} | (없음) |`); continue; }
  const r = JSON.parse(readFileSync(p, 'utf8'));
  const a = r.agg[pol];
  if (!a) continue;
  const all = a.all;
  const n = all.runs ?? 0;
  const pw = all.wins / n;
  const ci = 1.96 * Math.sqrt((pw * (1 - pw)) / n);
  const sp = r.meta.species.filter((k) => a[k]);
  const per = sp.map((k) => a[k].wins / a[k].runs);
  const boss = (st, i) => st.bossKill[i + 1] / st.runs;
  const bs = [0, 1, 2].map((i) => f1(boss(all, i)));
  const name = p.replace(/^.*\//, '').replace('.json', '');
  console.log(`| ${name} | ${n} | **${f1(pw)}%** | ±${f1(ci)} | ${(all.floors / n).toFixed(1)} | ${bs[0]}% | ${bs[1]}% | ${bs[2]}% | ${f1(Math.max(...per) - Math.min(...per))} | ${per.map(f1).join('/')} | ${all.errors} |`);
}
