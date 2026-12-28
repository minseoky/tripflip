// BAL3: 덱 고정 측정 결과를 합쳐 판정표를 만든다. 덱 결과(여러 파일 합산) vs 같은 종족 시작 주머니 대조군(d, 여러 파일 합산).
// 사용: node tools/bot/bal3_decks.mjs --decks a.json,b.json --ctrl c.json,d.json [--skip "덱 이름"(첫 파일에서 제외)]
import { readFileSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const load = (list) => list.split(',').map((f) => JSON.parse(readFileSync(f, 'utf8')));
const decks = load(arg('--decks'));
const ctrl = load(arg('--ctrl'));
const skipFirst = new Set((arg('--skip', '') || '').split('|').filter(Boolean));
const KO = { SP_glim: '글림', SP_moog: '무그', SP_carapace: '카라파스', SP_zizi: '지지', SP_null: '눌', SP_echo: '에코' };
const sum = (parts) => parts.reduce((a, p) => ({ runs: a.runs + p.runs, wins: a.wins + p.wins, floors: a.floors + p.floors, b: a.b.map((x, i) => x + p.bossKill[i]) }), { runs: 0, wins: 0, floors: 0, b: [0, 0, 0, 0, 0] });
const pc = (a, b) => (b ? (100 * a) / b : NaN);
const f = (x) => x.toFixed(1);
const specOf = {};
const rows = [];
for (const d of decks[0].meta.decks) specOf[d.name] = d.species;
const names = decks[0].meta.species;
for (const [i, n] of names.entries()) {
  const parts = decks.filter((r, j) => !(j === 0 && skipFirst.has(n))).map((r) => r.agg.d[n]).filter(Boolean);
  const s = sum(parts);
  const cs = sum(ctrl.map((r) => r.agg.d[specOf[n]]));
  rows.push({ i: i + 1, n, sp: specOf[n], runs: s.runs, clear: pc(s.wins, s.runs), floors: s.floors / s.runs, b1: pc(s.b[1], s.runs), b2: pc(s.b[2], s.runs), b3: pc(s.b[3], s.runs), ctrl: pc(cs.wins, cs.runs), ctrlRuns: cs.runs });
}
const mean = rows.reduce((a, r) => a + r.clear, 0) / rows.length;
console.log('| # | 덱 | 런 | 클리어 | 평균 층 | 막1 | 막2 | 막3 | 시작 주머니(같은 종족) | 차이 | 판정① | 평균 이상 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.i} | ${r.n} | ${r.runs} | **${f(r.clear)}%** | ${f(r.floors)} | ${f(r.b1)}% | ${f(r.b2)}% | ${f(r.b3)}% | ${f(r.ctrl)}% (${r.ctrlRuns}) | ${r.clear - r.ctrl >= 0 ? '+' : ''}${f(r.clear - r.ctrl)}%p | ${r.clear - r.ctrl >= 10 ? '✔' : '✘'} | ${r.clear >= mean ? '✔' : '✘'} |`);
const mx = rows.reduce((a, r) => (r.clear > a.clear ? r : a));
const mn = rows.reduce((a, r) => (r.clear < a.clear ? r : a));
console.log(`\n평균 ${f(mean)}% · 최강 ${mx.n} ${f(mx.clear)}% · 최약 ${mn.n} ${f(mn.clear)}% · 격차 ${f(mx.clear - mn.clear)}%p ${mx.clear - mn.clear <= 25 ? '✔' : '✘'}`);
const cr = rows.filter((r) => r.i >= 10);
console.log(`교차 경로 3개 평균 이상: ${cr.filter((r) => r.clear >= mean).length}/3`);
