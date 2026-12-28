// BAL6 시나리오 봇 — 실제 엔진(debugReward·selectNode 상점·takeCoin)으로 S3(M1 갈아타기)·S4(M2 비지배 보장)·S5(M3 쏠림 속도)·S6(막1 계수)·S8(안전 퍼저)을 잰다.
// 사용: node tools/bot/bal6_scen.mjs [--runs 3000] [--only S3,S4,S5,S6,S8] [--out out/bal6/scen.md]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2, buildContent } from './depth_audit_v2.mjs';
import { coinBias, tagShare, dominantTag } from '../../src/shared/v2/jobbias.js';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const RUNS = Number(arg('--runs', 3000));
const ONLY = arg('--only', 'S3,S4,S5,S6,S8').split(',');
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const TAGS = ['heat', 'streak', 'jackpot', 'clone', 'block', 'status', 'draw', 'tails', 'curse'];

const variant = (patch) => {
  const raw = loadRawV2();
  const t = raw.tuning;
  t.jobBias = { ...t.jobBias, ...patch, actScale: { ...t.jobBias.actScale, ...(patch.actScale ?? {}) } };
  return buildContent(t);
};
const ON = variant({ enabled: true });
const OFF = variant({ enabled: false });
const prim = (C, id) => C.getCoin(id).strat?.[0] ?? null;
const card = (id, i) => ({ inst: `s${i}`, id, up: { H: 0, T: 0 }, merged: false });
const withPouch = (run, ids) => { const r = structuredClone(run); r.pouch.cards = ids.map(card); r.pouch.nextInst = ids.length + 1; return r; };
const ids = (r) => r.pouch.cards.map((c) => c.id);
const f = (x, d = 3) => Number(x).toFixed(d);

// 실제 상점: 첫 도달 노드를 상점으로 바꿔 selectNode
function openShopOf(C, run) {
  const r = structuredClone(run);
  r.screen = 'map';
  const next = V.legalRunActions(C, r).find((a) => a.type === 'selectNode');
  const node = r.map.nodes ? r.map.nodes.find((n) => n.id === next.node) : null;
  const walk = (m) => { if (Array.isArray(m)) { for (const x of m) walk(x); } else if (m && typeof m === 'object') { if (m.id === next.node && 'type' in m) m.type = 'shop'; for (const v of Object.values(m)) if (v && typeof v === 'object') walk(v); } };
  walk(r.map);
  void node;
  return V.dispatchRun(C, r, next).run;
}
const rewardCoins = (run) => run.reward.coins.filter((c) => typeof c === 'string');

// ── 60% A 덱: 시작 주머니 + 10장(A 점유율 ≥ 0.6 이 될 때까지 A 코인, 이후 A·B 가 아닌 코인)
function deck60(C, sp) {
  const { run } = V.createRun(C, { seed: 1, speciesId: sp });
  const [A, B] = C.getSpecies(sp).jobClasses.map((j) => j.tag);
  const pool = C.rewardCoinPool({ speciesId: sp });
  const all = [...pool.common, ...pool.uncommon, ...pool.rare];
  const own = all.filter((id) => C.getCoin(id).species === sp && prim(C, id) === A && C.getCoin(id).rarity === 'common');
  const shared = all.filter((id) => !C.getCoin(id).species && prim(C, id) === A && !C.getCoin(id).strat[1]);
  const neutral = pool.common.filter((id) => ![A, B].includes(prim(C, id)) && !(C.getCoin(id).strat ?? []).includes(B) && !(C.getCoin(id).strat ?? []).includes(A));
  const picks = [...own, ...shared, ...own];
  const base = ids(run);
  let i = 0, j = 0;
  while (base.length < 20) {
    if (tagShare(C, base)[A] < 0.6) base.push(picks[i++ % picks.length]); else base.push(neutral[j++ % neutral.length]);
  }
  return { base, A, B, shareA: tagShare(C, base)[A] };
}

const out = [];
const P = (s) => out.push(s);

// ── S3 M1 · S4 M2
function s3s4() {
  P('### S3 · M1 갈아타기 공급 — 60% A 덱, 막1 보상 3회 + 상점 1회에서 직업군 B 코인(주 태그)이 든 묶음 수');
  P('| 종족 | A → B | A 점유율 | ON P(≥2) | OFF P(≥2) | ON P(≥1) | OFF P(≥1) | 런당 B 묶음 ON/OFF | 판정(P≥1≥.75 · P≥2≥OFF−.03) |');
  P('|---|---|---|---|---|---|---|---|---|');
  const m2 = { on: [0, 0], off: [0, 0] };
  for (const sp of SPECIES) {
    const res = {};
    for (const [lab, C] of [['on', ON], ['off', OFF]]) {
      const d = deck60(ON, sp);
      let ge1 = 0, ge2 = 0, sum = 0;
      for (let s = 0; s < RUNS; s++) {
        let { run } = V.createRun(C, { seed: 5000 + s, speciesId: sp });
        run = withPouch(run, d.base);
        let nb = 0;
        for (let k = 0; k < 3; k++) {
          const r = V.debugReward(C, run, 'normal');
          run = r.run;
          const coins = rewardCoins(run);
          if (coins.some((id) => prim(C, id) === d.B)) nb += 1;
          // M2
          const dom = dominantTag(tagShare(C, d.base), ON.jobBias);
          if (dom && coins.length) { m2[lab][1] += 1; if (coins.some((id) => prim(C, id) !== dom)) m2[lab][0] += 1; }
        }
        const sr = openShopOf(C, run);
        const shopIds = sr.shop.coins.map((c) => c.id);
        if (shopIds.some((id) => prim(C, id) === d.B)) nb += 1;
        const dom = dominantTag(tagShare(C, d.base), ON.jobBias);
        if (dom) { m2[lab][1] += 1; if (shopIds.some((id) => prim(C, id) !== dom)) m2[lab][0] += 1; }
        sum += nb;
        if (nb >= 1) ge1 += 1;
        if (nb >= 2) ge2 += 1;
      }
      res[lab] = { ge1: ge1 / RUNS, ge2: ge2 / RUNS, mean: sum / RUNS, A: d.A, B: d.B, shareA: d.shareA };
    }
    const a = res.on, b = res.off;
    const ok = a.ge1 >= 0.75 && a.ge2 >= b.ge2 - 0.03;
    P(`| ${sp} | ${a.A} → ${a.B} | ${f(a.shareA)} | **${f(a.ge2)}** | ${f(b.ge2)} | ${f(a.ge1)} | ${f(b.ge1)} | ${f(a.mean, 2)} / ${f(b.mean, 2)} | ${ok ? '✅' : '❌'} |`);
  }
  P('');
  P(`### S4 · M2 비지배 보장 — 지배 태그 덱의 보상·상점 묶음 중 비지배 주 태그 코인 ≥ 1 인 비율: ON ${f(m2.on[0] / m2.on[1])} (n=${m2.on[1]}) · OFF ${f(m2.off[0] / m2.off[1])} (n=${m2.off[1]}) — 기준 1.00`);
  P('');
}

// ── S5 M3: 시작 주머니 + 보상 12회(막 1·2·3 각 4, 넷째는 정예). 정책 greedy / random. actScale1 변형도 같이.
function runM3(C, sp, policy, seed) {
  let { run } = V.createRun(C, { seed, speciesId: sp });
  const rng = (() => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  let share1 = null, domPick1 = [0, 0];
  for (let r = 0; r < 12; r++) {
    const act = r < 4 ? 1 : r < 8 ? 2 : 3;
    run.act = act;
    run = V.debugReward(C, run, r % 4 === 3 ? 'elite' : 'normal').run;
    const coins = run.reward.coins.map((c, i) => [c, i]).filter(([c]) => typeof c === 'string');
    if (!coins.length) continue;
    const sh = tagShare(C, run.pouch.cards);
    const dom = dominantTag(sh, ON.jobBias);
    const top = TAGS.reduce((a, t) => (sh[t] > sh[a] ? t : a), TAGS[0]);
    let pick;
    if (policy === 'greedy') { const same = coins.filter(([c]) => prim(C, c) === top); pick = same.length ? same[0] : coins[Math.floor(rng() * coins.length)]; } else pick = coins[Math.floor(rng() * coins.length)];
    if (act === 1) { domPick1[1] += 1; if (prim(C, pick[0]) === top) domPick1[0] += 1; }
    void dom;
    run = V.dispatchRun(C, run, { type: 'takeCoin', index: pick[1] }).run;
    if (r === 3) share1 = Math.max(...Object.values(tagShare(C, run.pouch.cards)));
  }
  const sh = tagShare(C, run.pouch.cards);
  const top = TAGS.reduce((a, t) => (sh[t] > sh[a] ? t : a), TAGS[0]);
  return { max: sh[top], top, share1, domPick1 };
}
function summarizeM3(C, sp, policy) {
  let sum = 0, dom = 0, s1 = 0, dp = [0, 0];
  const tags = {};
  for (let s = 0; s < RUNS; s++) {
    const r = runM3(C, sp, policy, 9000 + s);
    sum += r.max; s1 += r.share1; dp[0] += r.domPick1[0]; dp[1] += r.domPick1[1];
    if (r.max >= 0.4 - 1e-9) { dom += 1; tags[r.top] = (tags[r.top] ?? 0) + 1; }
  }
  return { mean: sum / RUNS, dom: dom / RUNS, kinds: Object.keys(tags).length, share1: s1 / RUNS, pickDom1: dp[0] / dp[1], tags };
}
function s5() {
  P('### S5 · M3 쏠림 속도 — 시작 주머니 + 보상 12회(막1~3 각 4, 넷째 정예)');
  P('| 종족 | 정책 | ON 평균 최대점유 | OFF | ON 지배도달 | OFF | Δ지배 | ON 지배 태그 종류 | OFF | 판정 |');
  P('|---|---|---|---|---|---|---|---|---|---|');
  for (const sp of SPECIES) for (const pol of ['greedy', 'random']) {
    const a = summarizeM3(ON, sp, pol), b = summarizeM3(OFF, sp, pol);
    const ok = pol === 'greedy' ? a.dom - b.dom <= 0.12 : a.kinds >= b.kinds;
    P(`| ${sp} | ${pol} | ${f(a.mean)} | ${f(b.mean)} | ${f(a.dom)} | ${f(b.dom)} | ${f(a.dom - b.dom)} | ${a.kinds} | ${b.kinds} | ${ok ? '✅' : '❌'} |`);
  }
  P('');
}
function s6() {
  P('### S6 · 막1 계수 — actScale[1] 0.5(현행) vs 1.0 (greedy, 막1 보상 4회 뒤)');
  P('| 종족 | 0.5 막1 끝 최대점유 | 1.0 | Δ(0.5−1.0) | 0.5 지배코인 선택률 | 1.0 | 판정(Δ ≤ −0.02) |');
  P('|---|---|---|---|---|---|---|');
  const FULL = variant({ actScale: { 1: 1 } });
  for (const sp of SPECIES) {
    const a = summarizeM3(ON, sp, 'greedy'), b = summarizeM3(FULL, sp, 'greedy');
    P(`| ${sp} | ${f(a.share1)} | ${f(b.share1)} | ${f(a.share1 - b.share1)} | ${f(a.pickDom1)} | ${f(b.pickDom1)} | ${a.share1 - b.share1 <= -0.02 ? '✅' : '❌'} |`);
  }
  P('');
}

// ── S8 안전 퍼저
function s8() {
  const N = Number(arg('--fuzz', 2000));
  let errs = 0, boundBad = 0, sumBad = 0, drawBad = 0, n = 0;
  let lo = 9, hi = 0;
  const raw = ON.rewardCoinPool({}); void raw;
  for (const sp of SPECIES) {
    const pool = ON.rewardCoinPool({ speciesId: sp });
    const all = [...pool.common, ...pool.uncommon, ...pool.rare];
    const curses = ON.listCoins ? ON.listCoins().filter((c) => c.rarity === 'curse').map((c) => c.id) : [];
    const basics = ['BAS_jab', 'BAS_shell'];
    for (let i = 0; i < N; i++) {
      try {
        const g = (i * 2654435761 + SPECIES.indexOf(sp) * 97) >>> 0;
        let a = g;
        const nx = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const size = Math.floor(nx() * 41);
        const src = [...all, ...curses, ...basics];
        const pouch = Array.from({ length: size }, () => src[Math.floor(nx() * src.length)]);
        const act = 1 + Math.floor(nx() * 3);
        let { run } = V.createRun(ON, { seed: 100 + i, speciesId: sp });
        run = withPouch(run, pouch);
        run.act = act;
        const bias = coinBias(ON, run);
        const idsAll = all.filter((id) => ON.getCoin(id).rarity !== 'curse');
        let wsum = 0;
        for (const id of idsAll) {
          const m = bias.mult(id);
          lo = Math.min(lo, m); hi = Math.max(hi, m);
          if (m < ON.jobBias.LOW - 1e-9 && m !== 1 || m > ON.jobBias.HIGH + 1e-9) boundBad += 1;
          wsum += bias.weight(id);
        }
        if (!(wsum > 0)) sumBad += 1;
        const kind = nx() < 0.5 ? 'normal' : 'elite';
        const rOn = V.debugReward(ON, run, kind).run;
        const rOff = V.debugReward(OFF, run, kind).run;
        if (JSON.stringify(rOn.rng) !== JSON.stringify(rOff.rng)) drawBad += 1;
        n += 1;
      } catch (e) { errs += 1; if (errs < 4) console.error(e.stack); }
    }
  }
  P(`### S8 · 안전 퍼저 — ${SPECIES.length}종족 × ${N}회(주머니 0~40 무작위·저주·기본 포함, 막 1~3)`);
  P(`예외 ${errs} · 범위 이탈 ${boundBad}(m 최소 ${f(lo)} 최대 ${f(hi)}, LOW ${ON.jobBias.LOW} HIGH ${ON.jobBias.HIGH}) · 가중치 합 ≤ 0: ${sumBad} · ON/OFF 난수 소비 불일치 ${drawBad} / ${n} → ${errs + boundBad + sumBad + drawBad === 0 ? '✅' : '❌'}`);
  P('');
}

const t0 = Date.now();
if (ONLY.includes('S3') || ONLY.includes('S4')) s3s4();
if (ONLY.includes('S5')) s5();
if (ONLY.includes('S6')) s6();
if (ONLY.includes('S8')) s8();
const text = out.join('\n');
console.log(text);
const o = arg('--out', null);
if (o) { mkdirSync(dirname(o), { recursive: true }); writeFileSync(o, text + '\n'); }
console.error(`완료 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
