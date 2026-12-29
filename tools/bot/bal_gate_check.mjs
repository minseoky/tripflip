// bal_gate.sh 의 판정기: 감사 JSON → 클리어율·오류 검사. 사용: node tools/bot/bal_gate_check.mjs <json> <최소 클리어 %> [정책 d] [상한 경고 %]
// exit 0 = 통과, 1 = 기준 미달(회귀 의심), 2 = 입력 오류
import { readFileSync } from 'node:fs';
const [file, minArg = '5', pol = 'd', maxArg = '20'] = process.argv.slice(2); // DIFF1: 하한 25 → 5, 상한 경고 20(정상 값 8~20%)
let r;
try { r = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`결과 파일을 읽지 못했다: ${file}`); process.exit(2); }
const all = r.agg?.[pol]?.all;
if (!all || !all.runs) { console.error('집계가 비었다'); process.exit(2); }
const pct = (100 * all.wins) / all.runs;
const se = 100 * Math.sqrt((all.wins / all.runs) * (1 - all.wins / all.runs) / all.runs);
const per = r.meta.species.filter((k) => r.agg[pol][k]).map((k) => `${k.slice(3)} ${((100 * r.agg[pol][k].wins) / r.agg[pol][k].runs).toFixed(0)}%`).join(' ');
console.log(`[bal_gate] 정책 ${pol} ${all.runs}런 클리어 ${pct.toFixed(1)}% (±${(1.96 * se).toFixed(1)}%p, 하한 ${minArg}%) 오류 ${all.errors} | ${per}`);
let bad = 0;
if (all.errors > 0) { console.log('[bal_gate] 실패: 런 오류 > 0'); bad = 1; }
if (pct < Number(minArg)) { console.log('[bal_gate] 실패: 클리어율이 회귀 감지 하한 미만'); bad = 1; }
if (pct > Number(maxArg)) console.log(`[bal_gate] 경고: 클리어율이 상한 ${maxArg}% 초과(DIFF1 목표 8~12%) — 통과는 유지`);
if (!bad) console.log('[bal_gate] 통과');
process.exit(bad);
