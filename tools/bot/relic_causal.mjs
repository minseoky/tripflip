// BAL5: 유물 인과 효과 통제 실험 — "유물 없음 vs 그 유물 1개 시작 보유"를 같은 시드·정책·종족·주머니로 짝지어 비교한다.
// relic_ev.mjs 의 `--causal` 옵션으로 호출된다(직접 실행도 가능). 런은 depth_audit_v2.mjs 의 --job 자식 프로세스로 돌린다.
//
// 사용:
//   node tools/bot/relic_ev.mjs --causal [--relics all|REL_a,REL_b] [--policies c] [--seeds 60] [--seed0 1000]
//        [--species SP_glim,..] [--workers 3] [--k1 6 --k2 2](d 표본) [--tuningfile <경로>] [--out out/bal5/<이름>.json] [--label 이름]
//   node tools/bot/relic_ev.mjs --causal --report out/bal5/<이름>.json [--sort clear|boss1|boss2|boss3] [--min 12]
// 동작: 기준(유물 없음) 런은 한 번만 돌려 모든 유물이 공유한다. 이미 결과 파일에 있는 (정책·종족·시드 구간·유물) 조각은 건너뛴다(이어 달리기).
//   --relics all 은 kind 가 starter 가 아닌 유물 전부(종족 시작 유물은 이미 보유 중이라 제외). 신규 유물도 relics.json 에 있으면 자동 포함.
// 출력(표): 유물 | 런 | 클리어 Δ | 막1/막2/막3 격파 Δ (%p, 유물 보유 − 기준) | 클리어 Δ 의 표준오차(독립 이항 근사).
//   런 수 = 종족 수 × seeds × 정책 수. 정책 c 는 런당 ~1초, d 는 ~10초(후보 선별용으로 c, 확인용으로 d 를 좁은 목록에 쓴다).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const AUDIT = join(HERE, 'depth_audit_v2.mjs');
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };

const add = (x, y) => {
  for (const [k, v] of Object.entries(y)) {
    if (typeof v === 'number') x[k] = (x[k] ?? 0) + v;
    else if (Array.isArray(v)) x[k] = v.map((n, i) => (x[k]?.[i] ?? 0) + n);
  }
};
const KEEP = ['runs', 'wins', 'bossKill', 'bossTry', 'errors', 'softlocks'];
const slim = (st) => Object.fromEntries(KEEP.map((k) => [k, st[k]]));

function runChild(job) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [AUDIT, '--job', JSON.stringify(job)], { maxBuffer: 64 << 20, timeout: 7200000 }, (err, stdout, stderr) => {
      if (err) return reject(err);
      if (stderr) process.stderr.write(stderr);
      resolve(slim(JSON.parse(stdout)));
    });
  });
}

const pct = (a, b) => (b ? (a / b) * 100 : NaN);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const sgn = (x) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${x.toFixed(1)}` : '-');

function summarize(a) {
  return { runs: a.runs, clear: pct(a.wins, a.runs), b1: pct(a.bossKill[1], a.runs), b2: pct(a.bossKill[2], a.runs), b3: pct(a.bossKill[3], a.runs), errors: a.errors + a.softlocks };
}

// result.cells[policy][relic|'-'][species] = 누적 통계, result.meta.done = 끝낸 조각 키
export function causalTable(result, { sort = 'clear', min = null } = {}) {
  const out = [];
  for (const policy of Object.keys(result.cells)) {
    const cells = result.cells[policy];
    const total = (id) => { const t = { runs: 0, wins: 0, bossKill: [0, 0, 0, 0, 0], bossTry: [0, 0, 0, 0, 0], errors: 0, softlocks: 0 }; for (const st of Object.values(cells[id] ?? {})) add(t, st); return t; };
    const base = total('-');
    const B = summarize(base);
    out.push(`정책 ${policy} — 기준(유물 없음) ${base.runs}런: 클리어 ${f1(B.clear)}% · 막1 ${f1(B.b1)}% · 막2 ${f1(B.b2)}% · 막3 ${f1(B.b3)}%`);
    out.push('| 유물 | 런 | 클리어 Δ(%p) | ±SE | 막1 Δ | 막2 Δ | 막3 Δ | 클리어 |\n|---|---|---|---|---|---|---|---|');
    const rows = Object.keys(cells).filter((id) => id !== '-').map((id) => {
      const S = summarize(total(id));
      const se = Math.sqrt((S.clear / 100) * (1 - S.clear / 100) / S.runs + (B.clear / 100) * (1 - B.clear / 100) / B.runs) * 100;
      return { id, runs: S.runs, d: S.clear - B.clear, se, d1: S.b1 - B.b1, d2: S.b2 - B.b2, d3: S.b3 - B.b3, clear: S.clear };
    });
    const key = { clear: 'd', boss1: 'd1', boss2: 'd2', boss3: 'd3' }[sort] ?? 'd';
    rows.sort((x, y) => y[key] - x[key]);
    for (const r of rows) {
      if (min !== null && Math.abs(r.d) < min) continue;
      out.push(`| ${r.id.slice(4)} | ${r.runs} | **${sgn(r.d)}** | ${f1(r.se)} | ${sgn(r.d1)} | ${sgn(r.d2)} | ${sgn(r.d3)} | ${f1(r.clear)}% |`);
    }
    out.push('');
  }
  return out.join('\n');
}

async function main() {
  if (arg('--report')) {
    console.log(causalTable(JSON.parse(readFileSync(arg('--report'), 'utf8')), { sort: arg('--sort', 'clear'), min: arg('--min') ? Number(arg('--min')) : null }));
    return;
  }
  const relicsAll = JSON.parse(readFileSync(join(ROOT, 'data', 'v2', 'relics.json'), 'utf8')).relics;
  const want = arg('--relics', 'all');
  const relics = want === 'all' ? relicsAll.filter((r) => r.kind !== 'starter').map((r) => r.id) : want.split(',');
  const policies = arg('--policies', 'c').split(',');
  const species = arg('--species', SPECIES.join(',')).split(',');
  const seeds = Number(arg('--seeds', 60));
  const seed0 = Number(arg('--seed0', 1000));
  const chunk = Number(arg('--chunk', 10));
  const workers = Number(arg('--workers', 3));
  const label = arg('--label', 'causal');
  const outPath = arg('--out', join(ROOT, 'out', 'bal5', `${label}.json`));
  const tuning = arg('--tuningfile') ? JSON.parse(readFileSync(arg('--tuningfile'), 'utf8')) : null;
  const result = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : { meta: { seeds, seed0, species, at: null, done: {} }, cells: {} };
  result.meta.done ??= {};
  const jobs = [];
  for (const policy of policies) for (const relic of ['-', ...relics]) for (const sp of species) {
    for (let k = 0; k < seeds; k += chunk) {
      const ss = Array.from({ length: Math.min(chunk, seeds - k) }, (_, i) => seed0 + k + i);
      const key = `${policy}|${relic}|${sp}|${ss[0]}-${ss.at(-1)}`;
      if (!result.meta.done[key]) jobs.push({ key, policy, species: sp, relic: relic === '-' ? undefined : [relic], tuning, k1: Number(arg('--k1', 6)), k2: Number(arg('--k2', 2)), seeds: ss, _id: relic });
    }
  }
  jobs.sort((x, y) => (y.policy === 'd' ? 1 : 0) - (x.policy === 'd' ? 1 : 0) || (x._id === '-' ? -1 : 0) - (y._id === '-' ? -1 : 0));
  console.error(`조각 ${jobs.length}개 (유물 ${relics.length}종 + 기준, 정책 ${policies}, 종족 ${species.length} × 시드 ${seeds})`);
  mkdirSync(dirname(outPath), { recursive: true });
  let idx = 0;
  let done = 0;
  const t0 = Date.now();
  const save = () => { result.meta.at = new Date().toISOString(); writeFileSync(outPath, JSON.stringify(result)); };
  async function worker() {
    while (idx < jobs.length) {
      const job = jobs[idx++];
      const st = await runChild(job);
      const cell = (((result.cells[job.policy] ??= {})[job._id] ??= {})[job.species] ??= {});
      add(cell, st);
      result.meta.done[job.key] = 1;
      if (++done % 20 === 0) { save(); console.error(`[${done}/${jobs.length}] ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  save();
  console.error(`저장: ${outPath}`);
  console.log(causalTable(result, { sort: arg('--sort', 'clear') }));
}

if (argv.includes('--causal') || import.meta.url.endsWith(process.argv[1] ?? '\0')) await main();
