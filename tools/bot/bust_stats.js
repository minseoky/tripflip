// FX9 배드 트립 확률 감사 봇 — 실제 엔진(src/shared/battle.js)으로 무작위 정책 전투를 수천 번 돌려
// 모든 bustCheck 이벤트를 모으고 (1) pBust 구간별 실측 비율 이항 검정 (2) r 균일성(카이제곱)·자기상관
// (3) 토스 직전 화면 표시(tossOdds().bustPct) ↔ 실제 판정 pBust 불일치 분류 (4) 20% 연속 버스트 런 빈도를 출력한다.
// 실행: node tools/bot/bust_stats.js [--runs 300] [--battles 12] [--seed 1] [--md]
//   한 "런" = 같은 rng 상태를 이어 쓰는 전투 N개(실제 게임처럼 전투 사이에 bust 스트림을 재시드하지 않음).
// 의존성 0. 봇 자체의 무작위(정책·구성)는 별도 mulberry32(봇 시드)로 — 엔진 스트림과 섞이지 않는다.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createContent } from '../../src/shared/content.js';
import { createBattle, dispatch, legalActions, tossOdds } from '../../src/shared/battle.js';
import { createStartingPouch, addCoin } from '../../src/shared/pouch.js';
import { createRng, deriveSeed } from '../../src/shared/rng.js';
import { bustOddsAfter } from '../../src/shared/toss.js';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

export function loadContent() {
  const raw = {};
  for (const name of readdirSync(DATA)) if (name.endsWith('.json')) raw[name.slice(0, -5)] = JSON.parse(readFileSync(join(DATA, name), 'utf8'));
  return createContent(raw);
}

function parseArgs(argv) {
  const o = { runs: 300, battles: 12, seed: 1, md: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--runs') o.runs = Number(argv[++i]);
    else if (argv[i] === '--battles') o.battles = Number(argv[++i]);
    else if (argv[i] === '--seed') o.seed = Number(argv[++i]);
    else if (argv[i] === '--md') o.md = true;
    else if (argv[i] === '--debug') process.env.BUST_DEBUG = '1';
  }
  return o;
}

// ---------------------------------------------------------------- 통계 함수

function logGamma(x) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** 정확 이항 양측 p-값(관측 확률 이하인 결과들의 합). */
export function binomTwoSided(k, n, p) {
  if (n === 0) return 1;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const lc = (i) => logGamma(n + 1) - logGamma(i + 1) - logGamma(n - i + 1) + i * Math.log(p) + (n - i) * Math.log(1 - p);
  const obs = lc(k);
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const l = lc(i);
    if (l <= obs + 1e-9) sum += Math.exp(l);
  }
  return Math.min(1, sum);
}

/** Wilson 95% 신뢰구간 */
export function wilson(k, n, z = 1.96) {
  if (n === 0) return [0, 1];
  const ph = k / n;
  const d = 1 + (z * z) / n;
  const c = (ph + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

// 정규화 상부 불완전 감마 Q(a,x) — 카이제곱 p-값
function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let sum = 1 / a;
    let del = sum;
    let ap = a;
    for (let n = 0; n < 500; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-14) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
  }
  let b = x + 1 - a;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

export function chiSquareP(stat, df) {
  return gammaQ(df / 2, stat / 2);
}

function normalTwoSided(z) {
  // erfc 근사(Abramowitz-Stegun 7.1.26)
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return Math.min(1, y);
}

// ---------------------------------------------------------------- 봇

function pickW(rng, arr) { return arr[Math.floor(rng.next() * arr.length)]; }

function buildSetup(content, rng, speciesId) {
  const sp = content.getSpecies(speciesId);
  let pouch = createStartingPouch(content, speciesId);
  const pool = content.listCoins().filter((c) => c.rarity !== 'curse' && c.rarity !== 'basic' && (c.species == null || c.species === speciesId));
  const tripCoins = pool.filter((c) => c.tags.includes('trip'));
  const extra = 4 + Math.floor(rng.next() * 7);
  for (let i = 0; i < extra; i++) {
    const c = rng.next() < 0.3 ? pickW(rng, tripCoins) : pickW(rng, pool);
    const up = { H: rng.next() < 0.2 ? 1 : 0, T: rng.next() < 0.2 ? 1 : 0 };
    pouch = addCoin(content, pouch, c.id, { up }).pouch;
  }
  const relics = [sp.relic];
  const relPool = content.listRelics().filter((r) => r.kind === 'common' || r.kind === 'boss' || r.kind === 'event');
  const nRel = Math.floor(rng.next() * 4);
  for (let i = 0; i < nRel; i++) {
    const r = pickW(rng, relPool);
    if (!relics.includes(r.id)) relics.push(r.id);
  }
  return { pouch: pouch.cards, relics };
}

function pickEncounter(content, rng) {
  const act = 1 + Math.floor(rng.next() * 3);
  const enc = content.getEncounters(act);
  const r = rng.next();
  const list = r < 0.45 ? enc.weak : r < 0.85 ? enc.strong : enc.elite;
  return { enemies: pickW(rng, list), kind: r < 0.85 ? 'normal' : 'elite' };
}

/** 이벤트 목록에서 inst 의 토스 하나를 분석: 판정·원인 요인 */
function analyzeToss(events, inst) {
  const out = { toss: null, check: null, factors: new Set(), tripDeltas: [], over: false };
  let afterToss = false;
  let inTrigger = null;
  for (const ev of events) {
    if (ev.t === 'toss' && ev.inst === inst && !afterToss) { out.toss = ev; afterToss = true; inTrigger = null; continue; }
    if (!afterToss) continue;
    if (ev.t === 'bustCheck' && ev.inst === inst) { out.check = ev; break; }
    if (ev.t === 'trigger') inTrigger = `${ev.source}`;
    if (ev.t === 'trip') {
      // 토스 자체의 트립 가산(첫 trip 이벤트 = toss.tripGain)은 제외
      if (out.tripDeltas.length === 0 && out.toss && ev.delta === out.toss.tripAfter - out.toss.tripBefore && !out._gainSeen) { out._gainSeen = true; continue; }
      out.tripDeltas.push({ d: ev.delta, src: inTrigger ?? 'instant' });
      out.factors.add(inTrigger ? `트리거 트립(${inTrigger})` : '즉시 효과 트립');
    }
    if (ev.t === 'status' && ev.target === 'player' && ev.status === 'tilt') out.factors.add('틸트 변화');
    if (ev.t === 'status' && ev.target === 'player' && ev.status === 'chill') out.factors.add('냉정 획득');
    if (ev.t === 'victory' || ev.t === 'defeat' || ev.t === 'battleEnd') out.over = true;
  }
  if (out.toss) {
    if (out.toss.miss) out.factors.add('콜 빗나감');
    if (out.toss.face === 'E') out.factors.add('가장자리');
  }
  return out;
}

export function simulate(content, { runs = 300, battles = 12, seed = 1 } = {}) {
  const botRng = createRng(deriveSeed(seed, 'bot'));
  const species = content.listSpecies().map((s) => s.id);
  const checks = []; // { pBust, r, bust, chain }
  const chains = []; // 런별 판정 순서
  const pairs = []; // { shown, actual, cause, toss }
  let tosses = 0;
  let battlesDone = 0;
  let errors = 0;
  for (let ri = 0; ri < runs; ri++) {
    const speciesId = species[ri % species.length];
    const chain = [];
    let rngState = null;
    const base = buildSetup(content, botRng, speciesId);
    for (let bi = 0; bi < battles; bi++) {
      const enc = pickEncounter(content, botRng);
      let state;
      try {
        state = createBattle(content, {
          ...(rngState ? { rng: rngState } : { seed: seed * 100003 + ri }), kind: enc.kind, speciesId, pouch: base.pouch, relics: base.relics, enemies: enc.enemies,
          player: { hp: 999, maxHp: 999 }, // 오래 버티게 해 판정 표본을 늘린다(판정 수식은 체력과 무관)
        }).state;
      } catch { errors++; continue; }
      const openTosses = new Map(); // pending 으로 판정이 미뤄진 토스
      for (let step = 0; step < 600 && state.phase !== 'over'; step++) {
        let action;
        let shown = null;
        if (state.pending) {
          const n = state.pending.options.length;
          action = n > 0 && botRng.next() < 0.9 ? { type: 'choose', index: Math.floor(botRng.next() * n) } : { type: 'choose', skip: true };
        } else {
          const acts = legalActions(content, state).filter((a) => a.type === 'toss');
          const p = state.player;
          const over = p.trip - Math.max(0, p.tripSafe - (p.statuses.tilt ?? 0));
          const stopP = over < 0 ? 0.08 : over === 0 ? 0.25 : over === 1 ? 0.4 : 0.6;
          if (acts.length === 0 || botRng.next() < stopP) action = { type: 'cashout' };
          else {
            // 콜은 1/3 정도 섞는다
            const nonCall = acts.filter((a) => !a.call);
            action = botRng.next() < 0.33 ? pickW(botRng, acts) : pickW(botRng, nonCall.length ? nonCall : acts);
            shown = tossOdds(content, state, action.inst, { call: action.call ?? null, target: action.target ?? null });
            // 코인을 고르지 않았을 때 HUD 가 보여 주던 값(trip 1 코인·모조 토스 가정, session.js S.bustPct(null) 의 수정 전 식)
            shown = { ...shown, hud: bustOddsAfter({ trip: p.trip, coinTrip: 1, pushed: false, chill: p.statuses.chill ?? 0, noTrip: state.modifiers.noTrip, tripSafe: p.tripSafe, tilt: p.statuses.tilt ?? 0 }, content.constants) };
          }
        }
        let r;
        try { r = dispatch(content, state, action); } catch (e) { errors++; if (process.env.BUST_DEBUG) console.error(e); break; }
        if (r.events[0]?.t === 'rejected') { action = { type: 'cashout' }; r = dispatch(content, state, action); if (r.events[0]?.t === 'rejected') break; }
        state = r.state;
        const record = (inst, sh, evs) => {
          const a = analyzeToss(evs, inst);
          if (!a.toss) return false;
          if (state.pending && !a.check) { openTosses.set(inst, { sh, evs: [...evs] }); return true; }
          const actual = a.check ? a.check.pBust : 0;
          const shownPct = sh.bustPct;
          let cause = '일치';
          if (shownPct !== actual) {
            const f = [...a.factors];
            if (a.over || state.phase === 'over') cause = '전투 종료(판정 전)';
            else if (f.length === 0) cause = '미분류';
            else cause = f.sort().join('+');
          }
          pairs.push({ shown: shownPct, hud: sh.hud, id: a.toss.id, actual, cause, exact: sh.bustExact !== false, unc: !!sh.bustUncertain, min: sh.bustMin ?? shownPct, face: a.toss.face, byFace: sh.bustByFace ?? null });
          return true;
        };
        if (action.type === 'toss') { tosses++; record(action.inst, shown, r.events); }
        else if (action.type === 'choose' && openTosses.size) {
          for (const [inst, o] of [...openTosses]) {
            const evs = [...o.evs, ...r.events];
            if (state.pending && !analyzeToss(evs, inst).check) { o.evs = evs; continue; }
            openTosses.delete(inst);
            record(inst, o.sh, evs);
          }
        }
        for (const ev of r.events) if (ev.t === 'bustCheck') { const c = { pBust: ev.pBust, r: ev.r, bust: ev.bust }; checks.push(c); chain.push(c); }
      }
      rngState = { ...state.rng };
      battlesDone++;
    }
    chains.push(chain);
  }
  return { checks, chains, pairs, tosses, battles: battlesDone, errors };
}

// ---------------------------------------------------------------- 보고

const f2 = (x) => (x < 0.001 ? x.toExponential(1) : x.toFixed(3));
const pc = (x) => `${(x * 100).toFixed(1)}%`;

export function report(sim, label = '') {
  const L = [];
  L.push(`#### ${label} 표본: 런 ${sim.chains.length} · 전투 ${sim.battles} · 토스 ${sim.tosses} · 판정 ${sim.checks.length} · 오류 ${sim.errors}`);
  // (1) 구간별
  L.push('', '| pBust | 판정 수 | 버스트 | 실측 | 95% CI | 이항 p | 판정 |', '|---|---|---|---|---|---|---|');
  const byP = new Map();
  for (const c of sim.checks) { const o = byP.get(c.pBust) ?? { n: 0, k: 0 }; o.n++; if (c.bust) o.k++; byP.set(c.pBust, o); }
  for (const p of [...byP.keys()].sort((a, b) => a - b)) {
    const { n, k } = byP.get(p);
    const ci = wilson(k, n);
    const pv = binomTwoSided(k, n, p / 100);
    L.push(`| ${p}% | ${n} | ${k} | ${pc(k / n)} | ${pc(ci[0])}~${pc(ci[1])} | ${f2(pv)} | ${pv < 0.01 ? '**이상**' : '정상'} |`);
  }
  // 판정 자체가 r < pBust 와 같은지(엔진 내부 일관성)
  const incons = sim.checks.filter((c) => c.bust !== (c.r < c.pBust)).length;
  L.push('', `판정 일관성(bust == r < pBust): 불일치 ${incons}건`);
  // (2) r 균일성
  const bins = new Array(10).fill(0);
  for (const c of sim.checks) bins[Math.floor(c.r / 10)]++;
  const N = sim.checks.length;
  const chi = bins.reduce((s, o) => s + ((o - N / 10) ** 2) / (N / 10), 0);
  const chiP = chiSquareP(chi, 9);
  L.push('', `r 균일성(10구간, df 9): χ²=${chi.toFixed(2)}, p=${f2(chiP)} → ${chiP < 0.01 ? '**이상**' : '정상'}  · 구간 빈도 ${bins.join('/')}`);
  // 연속 r 자기상관(런 안의 판정 순서 = bust 스트림 연속 소비 순서)
  let sxy = 0, sx = 0, sy = 0, sxx = 0, syy = 0, m = 0;
  for (const ch of sim.chains) for (let i = 1; i < ch.length; i++) {
    const x = ch[i - 1].r, y = ch[i].r;
    sx += x; sy += y; sxy += x * y; sxx += x * x; syy += y * y; m++;
  }
  const cov = sxy / m - (sx / m) * (sy / m);
  const rho = cov / Math.sqrt((sxx / m - (sx / m) ** 2) * (syy / m - (sy / m) ** 2));
  const rhoP = normalTwoSided(rho * Math.sqrt(m));
  L.push(`연속 r 자기상관(lag 1, 쌍 ${m}): ρ=${rho.toFixed(4)}, p=${f2(rhoP)} → ${rhoP < 0.01 ? '**이상**' : '정상'}`);
  // (3) 표시 ↔ 실제
  const P = sim.pairs;
  const mism = P.filter((x) => x.shown !== x.actual);
  const higher = mism.filter((x) => x.actual > x.shown);
  const shownPos = P.filter((x) => x.shown > 0 || x.actual > 0);
  L.push('', `표시(토스 직전 bustPct) ↔ 실제 판정 pBust: 짝 ${P.length} · 불일치 ${mism.length} (${pc(mism.length / P.length)}) · 위험 있는 토스(표시나 실제 > 0) ${shownPos.length} 중 불일치 ${pc(mism.length / Math.max(1, shownPos.length))} · 실제가 더 높음 ${higher.length}`);
  const exactPairs = P.filter((x) => x.exact);
  const exactMism = exactPairs.filter((x) => x.shown !== x.actual).length;
  const outOfRange = P.filter((x) => x.actual > x.shown || x.actual < x.min).length;
  L.push(`  · "정확" 표시(면과 무관하게 한 값) ${exactPairs.length} 중 불일치 ${exactMism} · 범위(최소~최대) 밖 ${outOfRange}`);
  const byFaceMism = P.filter((x) => x.byFace && x.byFace[x.face] != null && x.byFace[x.face] !== x.actual).length;
  if (P.some((x) => x.byFace)) {
    const bf = P.filter((x) => x.byFace && x.byFace[x.face] != null && x.byFace[x.face] !== x.actual);
    const unc = bf.filter((x) => x.unc).length;
    L.push(`  · 착지 면 기준 미리보기(byFace[face]) ↔ 실제 불일치 ${byFaceMism} (그중 "불확실" 표시 ${unc}, 전투 종료 ${bf.filter((x) => x.cause.startsWith('전투 종료')).length})`);
    if (process.env.BUST_DEBUG) for (const x of bf.filter((y) => !y.unc).slice(0, 12)) console.error(JSON.stringify(x));
  }
  const hudMism = P.filter((x) => x.hud !== x.actual);
  L.push(`  · 코인 미선택 HUD 값(trip 1·모조 토스 가정) ↔ 실제: 불일치 ${hudMism.length} (${pc(hudMism.length / P.length)}) · 실제가 더 높음 ${hudMism.filter((x) => x.actual > x.hud).length}`);
  // 예전 HUD 가 "배드 n%" 를 보였을 때 실제 판정 확률 분포(사용자가 본 숫자 기준)
  L.push('', '| 예전 HUD 표시 | 토스 | 실제 평균 pBust | 실제 > 표시 | 실제 0(판정 없음) |', '|---|---|---|---|---|');
  for (const h of [0, 20, 40, 60, 80, 95]) {
    const xs = P.filter((x) => x.hud === h);
    if (!xs.length) continue;
    const avg = xs.reduce((a, x) => a + x.actual, 0) / xs.length;
    L.push(`| ${h}% | ${xs.length} | ${avg.toFixed(1)}% | ${pc(xs.filter((x) => x.actual > h).length / xs.length)} | ${pc(xs.filter((x) => x.actual === 0).length / xs.length)} |`);
  }
  const causes = new Map();
  for (const x of mism) {
    const o = causes.get(x.cause) ?? { n: 0, up: 0, down: 0, ids: new Map() };
    o.n++; if (x.actual > x.shown) o.up++; else o.down++;
    o.ids.set(x.id, (o.ids.get(x.id) ?? 0) + 1);
    causes.set(x.cause, o);
  }
  L.push('', '| 불일치 원인 | 건수 | 실제>표시 | 실제<표시 | 주요 코인 |', '|---|---|---|---|---|');
  for (const [k, o] of [...causes].sort((a, b) => b[1].n - a[1].n)) {
    const top = [...o.ids].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => `${id}×${n}`).join(', ');
    L.push(`| ${k} | ${o.n} | ${o.up} | ${o.down} | ${top} |`);
  }
  // (4) 20% 연속 버스트 런
  let n20 = 0, w3 = 0, w4 = 0, win3 = 0, win4 = 0;
  const seqs = [];
  for (const ch of sim.chains) {
    const s = ch.filter((c) => c.pBust === 20).map((c) => c.bust);
    seqs.push(s.length);
    n20 += s.length;
    for (let i = 0; i + 2 < s.length; i++) { win3++; if (s[i] && s[i + 1] && s[i + 2]) w3++; }
    for (let i = 0; i + 3 < s.length; i++) { win4++; if (s[i] && s[i + 1] && s[i + 2] && s[i + 3]) w4++; }
  }
  // 이론 분포: 같은 길이의 독립 베르누이(0.2) 열로 몬테카를로(봇 시드 고정)
  const mc = createRng(deriveSeed(7, 'mc'));
  const REP = 400;
  let ge3 = 0, ge4 = 0, sum3 = 0, sum4 = 0;
  for (let k = 0; k < REP; k++) {
    let a3 = 0, a4 = 0;
    for (const len of seqs) {
      let run = 0;
      for (let i = 0; i < len; i++) {
        if (mc.next() < 0.2) { run++; if (run >= 3) a3++; if (run >= 4) a4++; } else run = 0;
      }
    }
    sum3 += a3; sum4 += a4;
    if (a3 >= w3) ge3++;
    if (a4 >= w4) ge4++;
  }
  L.push('', '| 20% 판정 연속 버스트 | 창 수 | 실측 | 기대(독립) | 몬테카를로 P(≥실측) |', '|---|---|---|---|---|');
  L.push(`| 3연속 | ${win3} | ${w3} | ${(sum3 / REP).toFixed(1)} (=${win3}×0.8%) | ${(ge3 / REP).toFixed(2)} |`);
  L.push(`| 4연속 | ${win4} | ${w4} | ${(sum4 / REP).toFixed(1)} (=${win4}×0.16%) | ${(ge4 / REP).toFixed(2)} |`);
  L.push(`(20% 판정 ${n20}건, 런 안에서 20% 판정만 이어 본 수열 기준)`);
  return L.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = parseArgs(process.argv.slice(2));
  const content = loadContent();
  const t0 = Date.now();
  const sim = simulate(content, o);
  console.log(report(sim, o.md ? '' : `seed ${o.seed}`));
  console.error(`(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
