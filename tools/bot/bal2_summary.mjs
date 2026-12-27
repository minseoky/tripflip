// BAL2 라운드 요약표 — out/bal2/<라벨>.json 여러 개를 한 줄씩 비교한다.
// 사용: node tools/bot/bal2_summary.mjs r0_base r1a r2bust ...
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { metrics } from './depth_audit_v2.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'out', 'bal2');
const f = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
console.log('| 라운드 | d 클리어 | 막1 보스 a/c0/c/d | 막2/막3 보스(d) | c0→c / c→d (%p) | 종족 격차 | 위험 0 토스 d/c | 터짐/토스 d | 판정 0회 턴 d | 전투 턴 d |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const label of process.argv.slice(2)) {
  const { agg, meta } = JSON.parse(readFileSync(join(DIR, `${label}.json`), 'utf8'));
  const M = Object.fromEntries(meta.policies.map((p) => [p, metrics(agg[p].all)]));
  const sp = meta.species.map((s) => (agg.d[s].wins / agg.d[s].runs) * 100);
  const b1 = ['a', 'c0', 'c', 'd'].map((p) => (M[p] ? f(M[p].boss1) : '-')).join('/');
  const g = (x, y) => (M[x] && M[y] ? f(M[y].boss1 - M[x].boss1) : '-');
  console.log(`| ${label} | ${f(M.d.clear)}% | ${b1}% | ${f(M.d.boss2)} / ${f(M.d.boss3)} | ${g('c0', 'c')} / ${g('c', 'd')} | ${f(Math.max(...sp) - Math.min(...sp))} | ${f(M.d.zeroRisk)} / ${M.c ? f(M.c.zeroRisk) : '-'} | ${f(M.d.bust)}% | ${f(M.d.noCheckTurn)}% | ${f(M.d.turnsPerBattle)} |`);
}
