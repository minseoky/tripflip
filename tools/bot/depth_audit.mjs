// 전략 깊이·스릴 정량 진단(BOT2) — 실제 엔진(battle.js/run.js)으로 정책 5종 × 종족 6종 × 시드 다수 런을 돌려
// ① 정책 간 격차(런 클리어·도달 층·막별 보스 격파·잔여 체력) ② 결정 지점의 EV 격차 ③ 토스별 스릴 지표
// ④ 복잡도 인벤토리 ⑤ 규칙 변경 실험(메모리 패치 / 엔진 복사본)을 측정한다. 엔진·데이터 원본은 건드리지 않는다.
//
// 사용:
//   node tools/bot/depth_audit.mjs [--seeds 30] [--exps base,E1,...|all] [--policies a,b,c,d,e] [--workers 4]
//        [--bench 40] [--out out/depth_audit/result.json] [--md]     ← 전체(작업을 자식 프로세스로 병렬 실행)
//   node tools/bot/depth_audit.mjs --static                          ← 복잡도·효과 유사도 인벤토리만
//   node tools/bot/depth_audit.mjs --report out/depth_audit/result.json  ← 저장된 결과를 마크다운 표로
//
// 정책(전투 / 전투 밖):
//   a 무작위   : 던질 수 있는 아무 코인(콜 25%·대상 무작위), 모조 토스가 없으면 50% 푸시·아니면 정산, 소모품 5%  / 전투 밖도 무작위
//   b 단순     : 모조로 던질 수 있는 아무 코인, 없으면 정산(푸시·콜 없음)                                      / 무작위
//   c 안전선   : 코인 점수 최고부터, 그 토스의 배드 트립 위험이 0% 일 때만 던짐(푸시 포함), 아니면 정산       / autoplay 휴리스틱
//   d EV 탐색  : 후보(정산·코인×콜) 마다 난수를 바꿔 K 회 표본 → 2수 앞(다음 토스까지) 정산+적 턴 결과 가치 최대 / autoplay 휴리스틱
//   e 기존 봇  : tools/bot/autoplay.mjs battleAction(참고 기준)                                                 / autoplay 휴리스틱
//   a+ / b+ / d- : 전투·전투 밖 기여 분리용 교차(a·b 전투 + 휴리스틱 메타 / d 전투 + 무작위 메타)
// 가치 V(s) = 1.5×플레이어 체력 + 0.5×방어 − Σ살아있는 적(체력 + 0.5×방어 + 6), 승리 +500, 패배 −500 (정산 후 적 턴까지 실제 엔진으로 진행한 상태).
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { loadRaw, chooseAction, battleAction } from './autoplay.mjs';
import { OPS } from '../../src/shared/constants.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT_DIR = join(ROOT, 'out', 'depth_audit');
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const T_MEANINGFUL = 3; // 가치 단위 3 ≈ 플레이어 체력 2 ≈ 적 체력 3

// ════════════════════════════════════════ 실험 정의(원본 수정 없음)

function walk(o, fn) {
  if (Array.isArray(o)) { for (const x of o) walk(x, fn); return; }
  if (o && typeof o === 'object') { fn(o); for (const v of Object.values(o)) walk(v, fn); }
}

// 코인 면 가치(대략) — autoplay 와 같은 감각의 정적 점수
function effVal(e) {
  if (!e || typeof e !== 'object') return 0;
  const n = e.n ?? 0;
  switch (e.op) {
    case 'damage': return (n + (e.scale ? 4 : 0)) * (e.times ?? 1);
    case 'block': return (n + (e.scale ? 3 : 0)) * 0.9;
    case 'heal': return n * 0.7;
    case 'draw': case 'mojo': return 3 * n;
    case 'if': return Math.max(0, ...(e.then ?? []).map(effVal));
    case 'repeat': return (e.effects ?? []).reduce((s, x) => s + effVal(x), 0) * (e.n ?? 1);
    default: return 2;
  }
}
const faceVal = (f) => (f ? [...(f.instant ?? []), ...(f.payout ?? [])].reduce((s, e) => s + effVal(e), 0) : 0);

export const EXPERIMENTS = {
  base: { label: '현행', patch: () => {} },
  E1: {
    label: '① 모든 토스에 위험(안전선 0, 단계 8%)',
    patch: (raw) => { raw.constants.TRIP_SAFE = 0; raw.constants.BUST_STEP = 8; },
  },
  E2: {
    label: '② 면별 위험(강한 면 즉시 트립 +1·약한 면 −1, 안전선 3)',
    patch: (raw) => {
      raw.constants.TRIP_SAFE = 3;
      for (const c of raw.coins.coins) {
        if (!c.faces?.H || !c.faces?.T || c.rarity === 'curse') continue;
        const strong = faceVal(c.faces.H) >= faceVal(c.faces.T) ? 'H' : 'T';
        const weak = strong === 'H' ? 'T' : 'H';
        const add = (face, n) => {
          for (const tgt of [c.faces[face], c.up?.[face]]) {
            if (!tgt) continue;
            if ((tgt.instant ?? []).some((e) => e.op === 'vision')) continue; // vision 은 instant 단독이어야 함
            tgt.instant = [...(tgt.instant ?? []), { op: 'trip', n }];
          }
        };
        add(strong, 1);
        add(weak, -1);
      }
    },
  },
  E3: {
    label: '③ 모조 제거(턴당 손패 5장 전부 무료, 푸시 없음)',
    patch: (raw) => { raw.constants.BASE_MOJO = 99; },
  },
  E4: {
    label: '④ 콜·공명·가장자리 제거',
    patch: (raw) => {
      raw.constants.CALLS_PER_TURN = 0;
      raw.constants.STREAK_BONUS = 0;
      raw.constants.EDGE_BASE = 0;
      for (const c of raw.coins.coins) c.edge = 0;
    },
    engine: { 'toss.js': [['draw: streak >= 3 ? 1 : 0', 'draw: 0'], ['mojo: streak >= 4 ? 1 : 0', 'mojo: 0'], ['calls: streak >= 5 ? 1 : 0', 'calls: 0']] },
  },
  E5: {
    label: '⑤ 적 피해 ×1.5',
    patch: (raw) => {
      const bump = (o) => { if (o.op === 'damage' && typeof o.n === 'number') o.n = Math.ceil(o.n * 1.5); };
      walk(raw.enemies.enemies, bump);
      walk(raw.bosses.bosses, bump);
    },
  },
  E6: {
    label: '②+③+⑤ 결합',
    patch: (raw) => { EXPERIMENTS.E2.patch(raw); EXPERIMENTS.E3.patch(raw); EXPERIMENTS.E5.patch(raw); },
  },
};

async function loadEngine(expName) {
  const exp = EXPERIMENTS[expName];
  let dir = join(ROOT, 'src', 'shared');
  if (exp.engine) {
    // 엔진 복사본: src/shared 를 out/depth_audit/engine_<exp>/ 로 복사한 뒤 문자열 치환(원본 불변)
    dir = join(OUT_DIR, `engine_${expName}`);
    mkdirSync(OUT_DIR, { recursive: true });
    cpSync(join(ROOT, 'src', 'shared'), dir, { recursive: true });
    for (const [file, reps] of Object.entries(exp.engine)) {
      let src = readFileSync(join(dir, file), 'utf8');
      for (const [a, b] of reps) {
        if (!src.includes(a)) throw new Error(`엔진 복사본 치환 실패: ${file} «${a}»`);
        src = src.replace(a, b);
      }
      writeFileSync(join(dir, file), src);
    }
  }
  const imp = (f) => import(pathToFileURL(join(dir, f)).href);
  const [contentM, runM, battleM] = await Promise.all([imp('content.js'), imp('run.js'), imp('battle.js')]);
  const raw = loadRaw();
  exp.patch(raw);
  const content = contentM.createContent(raw);
  return { content, R: runM, B: battleM };
}

// ════════════════════════════════════════ 보조

function rngOf(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n), pick: (arr) => arr[Math.floor(next() * arr.length)], u32: () => Math.floor(next() * 4294967296) >>> 0 };
}

const alive = (b) => b.enemies.filter((e) => e.alive);
const lowestTarget = (b) => {
  const live = alive(b);
  if (live.length < 2) return undefined;
  return [...live].sort((x, y) => x.hp + x.block - (y.hp + y.block))[0].instId;
};

function value(b) {
  if (b.outcome === 'victory') return 500 + 1.5 * b.player.hp;
  if (b.outcome === 'defeat') return -500;
  let v = 1.5 * b.player.hp + 0.5 * b.player.block;
  for (const e of b.enemies) if (e.alive) v -= e.hp + 0.5 * e.block + 6;
  return v;
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

// ════════════════════════════════════════ 전투 정책

function coinStatic(content, coin) {
  const v = content.coinView(coin);
  const p = v.heads / 100;
  return p * faceVal(v.faces.H) + (1 - p) * faceVal(v.faces.T) - v.cost * 1.5;
}

function makeBattleCtx(E, content) {
  const { B } = E;
  const safeOdds = (b, inst, opts) => { try { return B.tossOdds(content, b, inst, opts); } catch { return null; } };
  const mode = (b, inst) => B.canToss(content, b, inst).mode;
  const legal = (b) => B.legalActions(content, b);

  // 패배 직전까지 가는 pending 은 정책 공통으로 0번(기존 봇과 같음), 무작위 정책만 무작위
  function resolvePending(b, rng) {
    let s = b;
    for (let i = 0; i < 20 && s.pending !== null && s.phase !== 'over'; i++) {
      const acts = legal(s);
      const a = rng ? rng.pick(acts) : acts[0];
      s = B.dispatch(content, s, a).state;
    }
    return s;
  }
  const cashV = (b) => {
    if (b.phase === 'over') return value(b);
    const r = B.dispatch(content, b, { type: 'cashout' });
    if (r.events[0]?.t === 'rejected') return value(b);
    return value(resolvePending(r.state));
  };
  const reseed = (b, rng) => {
    const s = structuredClone(b);
    s.rng = { ...s.rng, toss: rng.u32(), bust: rng.u32() };
    return s;
  };
  function tossOptions(b, withCalls) {
    const tgt = lowestTarget(b);
    const out = [];
    for (const a of legal(b)) {
      if (a.type !== 'toss') continue;
      if ((a.target ?? undefined) !== tgt) continue;
      if (a.call && !withCalls) continue;
      out.push(a);
    }
    return out;
  }
  // 1수: 토스 후 바로 정산
  function evalToss1(b, a, rng, k) {
    const vals = [];
    for (let i = 0; i < k; i++) {
      const r = B.dispatch(content, reseed(b, rng), a);
      vals.push(cashV(resolvePending(r.state)));
    }
    return vals;
  }
  // 2수: 토스 후 max(정산, 다음 토스(콜 없음) 1수 평균)
  function evalToss2(b, a, rng, k1, k2) {
    const vals = [];
    for (let i = 0; i < k1; i++) {
      const s1 = resolvePending(B.dispatch(content, reseed(b, rng), a).state);
      let best = cashV(s1);
      if (s1.phase === 'toss') for (const a2 of tossOptions(s1, false)) best = Math.max(best, mean(evalToss1(s1, a2, rng, k2)));
      vals.push(best);
    }
    return vals;
  }
  function evaluate(b, rng, { depth = 2, k1 = 6, k2 = 2 } = {}) {
    const opts = [{ a: { type: 'cashout' }, v: cashV(b), samples: null }];
    for (const a of tossOptions(b, true)) {
      const samples = depth >= 2 ? evalToss2(b, a, rng, k1, k2) : evalToss1(b, a, rng, k1);
      opts.push({ a, v: mean(samples), samples });
    }
    return opts;
  }

  const policies = {
    a(b, rng) {
      const acts = legal(b);
      if (b.pending !== null) return rng.pick(acts);
      const items = acts.filter((x) => x.type === 'useItem');
      if (items.length && rng.next() < 0.05) return rng.pick(items);
      const tosses = acts.filter((x) => x.type === 'toss');
      const normal = tosses.filter((x) => mode(b, x.inst) !== 'push');
      if (normal.length) {
        const pool = rng.next() < 0.25 ? normal : normal.filter((x) => !x.call);
        return rng.pick(pool.length ? pool : normal);
      }
      if (tosses.length && rng.next() < 0.5) return rng.pick(tosses.filter((x) => !x.call));
      return { type: 'cashout' };
    },
    b(b, rng) {
      const acts = legal(b);
      if (b.pending !== null) return acts[0];
      const normal = acts.filter((x) => x.type === 'toss' && !x.call && mode(b, x.inst) !== 'push' && (x.target ?? undefined) === lowestTarget(b));
      return normal.length ? rng.pick(normal) : { type: 'cashout' };
    },
    c(b) {
      const acts = legal(b);
      if (b.pending !== null) return acts[0];
      const cands = tossOptions(b, false)
        .map((a) => ({ a, sc: coinStatic(content, b.hand.find((c) => c.inst === a.inst)), o: safeOdds(b, a.inst, { target: a.target }) }))
        .filter((x) => x.o && x.o.bustPct === 0)
        .sort((x, y) => y.sc - x.sc);
      return cands.length ? cands[0].a : { type: 'cashout' };
    },
    d(b, rng, rec) {
      const acts = legal(b);
      if (b.pending !== null) return acts[0];
      const opts = evaluate(b, rng);
      opts.sort((x, y) => y.v - x.v);
      if (rec) rec.decision(b, opts, policies.c(b));
      return opts[0].a;
    },
    e(b, rng, rec, run) {
      return battleAction(content, run, acts2run(legal(b)));
    },
  };
  return { policies, safeOdds, mode, legal, cashV, reseed, resolvePending, evaluate };
}
const acts2run = (acts) => acts.map((action) => ({ type: 'battle', action }));

// ════════════════════════════════════════ 계측기

function newStats() {
  return {
    runs: 0, wins: 0, floors: 0, actReached: [0, 0, 0, 0, 0], bossTry: [0, 0, 0, 0, 0], bossKill: [0, 0, 0, 0, 0],
    battles: 0, battleWins: 0, turns: 0, hpPctAfterWin: 0, errors: 0, softlocks: 0,
    // 스릴(토스 단위)
    tosses: 0, riskyTosses: 0, pushTosses: 0, riskyPushTosses: 0, busts: 0, tableLoss: 0, bigGain: 0, streak3: 0,
    spreadSum: 0, spreadN: 0, flatTosses: 0, bustPctSum: 0,
    // 결정 지점(턴 단위)
    decisionPts: 0, riskyDecisionPts: 0, pushRiskPts: 0,
    tossTurns: 0, turnsAll: 0, turnsNoCheck: 0, turnsRiskyChoice: 0, turnsPushRisk: 0, tossHist: {},
    // EV 결정 분석(d 정책)
    dec: { n: 0, trivial: 0, obvious: 0, deep: 0, meaningful: 0, coinGapSum: 0, coinGapN: 0, stopGapSum: 0, bestMinusMean: 0, cMatch: 0, cLossSum: 0, singleOpt: 0, sens: { 1.5: 0, 3: 0, 6: 0 }, perTurn: 0 },
  };
}

function makeRecorder(E, content, ctx, st, rng) {
  const { B } = E;
  const tv = (b) => B.cashoutPreview(content, b).reduce((s, x) => s + x.damage + 0.8 * x.block + 0.5 * x.heal, 0);
  let turnKey = null;
  let turn = null;
  const flushTurn = () => {
    if (!turn) return;
    st.turnsAll += 1;
    if (turn.tosses > 0) {
      st.tossTurns += 1;
      st.tossHist[Math.min(turn.tosses, 8)] = (st.tossHist[Math.min(turn.tosses, 8)] ?? 0) + 1;
      if (!turn.checked) st.turnsNoCheck += 1;
    }
    if (turn.risky) st.turnsRiskyChoice += 1;
    if (turn.pushRisk) st.turnsPushRisk += 1;
    turn = null;
    turnKey = null;
  };
  return {
    flushTurn,
    // 정책 행동 직전(토스 단계·pending 없음)
    before(b, action) {
      const key = `${b.turn}`;
      if (key !== turnKey) { flushTurn(); turnKey = key; turn = { tosses: 0, checked: false, risky: false, pushRisk: false }; }
      st.decisionPts += 1;
      let risky = false;
      let pushRisk = false;
      for (const c of b.hand) {
        const chk = B.canToss(content, b, c.inst);
        if (!chk.ok) continue;
        const o = ctx.safeOdds(b, c.inst);
        if (o && o.bustPct > 0) { risky = true; if (chk.mode === 'push') pushRisk = true; }
      }
      if (risky) { st.riskyDecisionPts += 1; turn.risky = true; }
      if (pushRisk) { st.pushRiskPts += 1; turn.pushRisk = true; }
      if (action.type !== 'toss') return null;
      const o = ctx.safeOdds(b, action.inst, { call: action.call, target: action.target });
      const pre = tv(b);
      // 결과 분산: 같은 토스를 난수만 바꿔 6회 → 테이블 가치 변화(배드 트립이면 −잃은 테이블 −자해×1.5)
      const deltas = [];
      for (let i = 0; i < 6; i++) {
        const r = B.dispatch(content, ctx.reseed(b, rng), action);
        const bust = r.events.find((e) => e.t === 'bust');
        deltas.push(bust ? -pre - 1.5 * (bust.selfDamage ?? 0) : tv(r.state) - pre);
      }
      return { o, pre, spread: std(deltas), push: B.canToss(content, b, action.inst).mode === 'push' };
    },
    after(info, res, bAfter) {
      if (!info) return;
      st.tosses += 1;
      turn.tosses += 1;
      const bp = info.o ? info.o.bustExpected ?? info.o.bustPct : 0;
      st.bustPctSum += bp;
      if (bp > 0) st.riskyTosses += 1;
      if (info.push) { st.pushTosses += 1; if (bp > 0) st.riskyPushTosses += 1; }
      st.spreadSum += info.spread;
      st.spreadN += 1;
      if (info.spread < 2) st.flatTosses += 1;
      const evs = res.events ?? [];
      if (evs.some((e) => e.t === 'bustCheck')) turn.checked = true;
      const bust = evs.find((e) => e.t === 'bust');
      if (bust) { st.busts += 1; if (info.pre >= 8) st.tableLoss += 1; }
      if (evs.some((e) => e.t === 'streak' && e.streakAt >= 3)) st.streak3 += 1;
      if (!bust && bAfter && bAfter.phase !== 'over') {
        const gain = tv(bAfter) - info.pre;
        if (gain >= Math.max(8, info.pre * 0.5)) st.bigGain += 1;
      }
    },
    decision(b, opts, cAct) {
      const D = st.dec;
      D.n += 1;
      // 승패가 걸린 결정은 ±500 단위라 평균을 왜곡하므로 격차는 30 에서 자른다(분포는 sens 로 본다)
      const C = (x) => Math.min(30, x);
      const vs = opts.map((o) => o.v);
      const best = vs[0];
      const m = mean(vs);
      const spread = best - Math.min(...vs);
      D.bestMinusMean += C(best - m);
      if (opts.length <= 1) D.singleOpt += 1;
      for (const t of [1.5, 3, 6]) if (best - m >= t) D.sens[t] += 1;
      const tossOpts = opts.filter((o) => o.a.type === 'toss');
      if (tossOpts.length >= 2) { D.coinGapSum += C(tossOpts[0].v - mean(tossOpts.map((o) => o.v))); D.coinGapN += 1; }
      const cash = opts.find((o) => o.a.type === 'cashout');
      if (tossOpts.length) D.stopGapSum += C(Math.abs(tossOpts[0].v - cash.v));
      const keyOf = (a) => (a.type === 'cashout' ? 'cash' : `${a.inst}|${a.call ?? ''}`);
      const cOpt = opts.find((o) => keyOf(o.a) === keyOf(cAct)) ?? cash;
      const cLoss = best - cOpt.v;
      D.cLossSum += C(cLoss);
      if (cLoss < T_MEANINGFUL) D.cMatch += 1;
      if (spread < T_MEANINGFUL) D.trivial += 1;
      else if (cLoss < T_MEANINGFUL) D.obvious += 1;
      else D.deep += 1;
      if (best - m >= T_MEANINGFUL) D.meaningful += 1;
    },
  };
}

// ════════════════════════════════════════ 런 실행

function randomMeta(legalActs, rng) {
  const acts = legalActs.filter((a) => a.type !== 'abandon');
  const groups = {};
  for (const a of acts) (groups[a.type] ??= []).push(a);
  const keys = Object.keys(groups);
  return rng.pick(groups[rng.pick(keys)]);
}

const POLICY_DEF = {
  a: { battle: 'a', meta: 'random' },
  b: { battle: 'b', meta: 'random' },
  c: { battle: 'c', meta: 'heur' },
  d: { battle: 'd', meta: 'heur' },
  e: { battle: 'e', meta: 'heur' },
  'a+': { battle: 'a', meta: 'heur' },
  'b+': { battle: 'b', meta: 'heur' },
  'd-': { battle: 'd', meta: 'random' },
};

function playRun(E, content, ctx, st, { seed, speciesId, policy }) {
  const { R } = E;
  const def = POLICY_DEF[policy];
  const rng = rngOf(seed * 7919 + policy.charCodeAt(0));
  const rec = makeRecorder(E, content, ctx, st, rng);
  let { run } = R.createRun(content, { seed, speciesId, dose: 0 });
  let curKind = null;
  let curAct = 1;
  let chooseStreak = 0;
  st.runs += 1;
  st.actReached[1] += 1;
  let maxAct = 1;
  for (let i = 0; i < 12000 && run.screen !== 'over'; i++) {
    const legal = R.legalRunActions(content, run);
    let action;
    let info = null;
    if (!run.pending && run.screen === 'battle') {
      const b = run.battle;
      const ba = ctx.policies[def.battle](b, rng, def.battle === 'd' ? rec : null, run);
      if (b.pending === null && b.phase === 'toss') info = rec.before(b, ba);
      action = { type: 'battle', action: ba };
      if (ba.type === 'choose') { if (++chooseStreak > 100) { st.softlocks += 1; break; } } else chooseStreak = 0;
    } else {
      action = def.meta === 'random' ? randomMeta(legal, rng) : chooseAction(content, run, legal);
    }
    if (!action) { st.errors += 1; break; }
    const res = R.dispatchRun(content, run, action);
    if (res.events[0]?.t === 'rejected') { st.errors += 1; break; }
    if (info) rec.after(info, { events: res.battleEvents }, res.run.battle);
    for (const e of res.battleEvents) {
      if (e.t === 'battleStart') { curKind = e.kind; curAct = res.run.act; if (curKind === 'boss') st.bossTry[curAct] += 1; }
      else if (e.t === 'victory' || e.t === 'defeat') { st.battles += 1; st.turns += e.turn ?? 0; }
    }
    for (const e of res.events) {
      if (e.t === 'battleEnded') {
        rec.flushTurn();
        if (e.outcome === 'victory') {
          st.battleWins += 1;
          st.hpPctAfterWin += res.run.hp / res.run.maxHp;
          if (curKind === 'boss') st.bossKill[curAct] += 1;
        }
      }
    }
    run = res.run;
    if (run.act > maxAct && run.act <= 4) { for (let k = maxAct + 1; k <= run.act; k++) st.actReached[k] += 1; maxAct = run.act; }
  }
  rec.flushTurn();
  const s = R.summarizeRun(content, run);
  if (s.victory) st.wins += 1;
  st.floors += s.floors;
}

async function runJob(job) {
  const E = await loadEngine(job.exp);
  const ctx = makeBattleCtx(E, E.content);
  const st = newStats();
  for (const seed of job.seeds) {
    try { playRun(E, E.content, ctx, st, { seed, speciesId: job.species, policy: job.policy }); } catch (err) { st.errors += 1; console.error(`CRASH ${job.exp} ${job.species} ${job.policy} ${seed}: ${err.stack}`); }
  }
  return st;
}

// ════════════════════════════════════════ 정적 인벤토리(복잡도·효과 유사도)

function staticInventory() {
  const raw = loadRaw();
  const coins = raw.coins.coins;
  const opCount = {};
  let effTotal = 0;
  let faceN = 0;
  const sig = (list) => JSON.stringify(list ?? [], (k, v) => (typeof v === 'number' && !['times'].includes(k) ? 0 : v));
  const scalarOnly = (f) => [...(f.instant ?? []), ...(f.payout ?? [])].every((e) => ['damage', 'block', 'heal'].includes(e.op) && !e.scale && !e.ignoreBlock);
  let scalarFaces = 0;
  const coinSigs = {};
  const play = coins.filter((c) => c.rarity !== 'curse');
  for (const c of play) {
    for (const fk of Object.keys(c.faces)) {
      const f = c.faces[fk];
      faceN += 1;
      const list = [...(f.instant ?? []), ...(f.payout ?? [])];
      effTotal += list.length;
      walk(list, (o) => { if (o.op && OPS[o.op]) opCount[o.op] = (opCount[o.op] ?? 0) + 1; });
      if (fk !== 'E' && scalarOnly(f)) scalarFaces += 1;
    }
    const s = `${sig(c.faces.H?.instant)}${sig(c.faces.H?.payout)}|${sig(c.faces.T?.instant)}${sig(c.faces.T?.payout)}`;
    (coinSigs[s] ??= []).push(c.id);
  }
  const hFaces = play.reduce((n, c) => n + (c.faces.H ? 1 : 0) + (c.faces.T ? 1 : 0), 0);
  const dupCoins = Object.values(coinSigs).filter((g) => g.length >= 2).reduce((n, g) => n + g.length, 0);
  const bothScalar = play.filter((c) => c.faces.H && c.faces.T && scalarOnly(c.faces.H) && scalarOnly(c.faces.T)).length;
  // 앞/뒷면이 같은 종류(op 집합) 효과에 수치만 다른 코인 = "토스 결과가 크기만 다름"
  const opsOf = (f) => [...new Set([...(f?.instant ?? []), ...(f?.payout ?? [])].map((e) => e.op))].sort().join(',');
  const sameKindFaces = play.filter((c) => c.faces.H && c.faces.T && opsOf(c.faces.H) === opsOf(c.faces.T)).length;
  const relicOps = {};
  walk(raw.relics.relics, (o) => { if (o.op && OPS[o.op]) relicOps[o.op] = 1; });
  const triggers = {};
  walk([raw.relics.relics, raw.coins.coins], (o) => { if (o.on) triggers[o.on] = 1; });
  return {
    coins: coins.length, playCoins: play.length, relics: raw.relics.relics.length, items: raw.items.items.length,
    enemies: raw.enemies.enemies.length, bosses: raw.bosses.bosses.length, events: raw.events.events.length, species: raw.species.species.length,
    keywords: raw.keywords.keywords.length, statuses: Object.keys(raw.constants.STATUS_RANGE).length,
    coinOps: Object.keys(opCount).length, opCount, effPerFace: effTotal / faceN, effPerCoin: effTotal / play.length,
    faces: hFaces, scalarFaces, bothScalar, sameKindFaces, dupCoins, dupGroups: Object.values(coinSigs).filter((g) => g.length >= 2),
    triggerKinds: Object.keys(triggers).length, relicOpKinds: Object.keys(relicOps).length,
    coinEffectTagsEdgeFace: play.filter((c) => c.faces.E).length,
  };
}

// ════════════════════════════════════════ 집계·보고

function merge(a, b) {
  const out = structuredClone(a);
  const add = (x, y) => {
    for (const [k, v] of Object.entries(y)) {
      if (typeof v === 'number') x[k] = (x[k] ?? 0) + v;
      else if (Array.isArray(v)) x[k] = v.map((n, i) => (x[k]?.[i] ?? 0) + n);
      else if (v && typeof v === 'object') { x[k] ??= {}; add(x[k], v); }
    }
  };
  add(out, b);
  return out;
}

const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

function rowOf(st) {
  return {
    runs: st.runs,
    clear: pct(st.wins, st.runs),
    floors: f1(st.floors / st.runs),
    boss1: pct(st.bossKill[1], st.runs),
    boss2: pct(st.bossKill[2], st.runs),
    boss3: pct(st.bossKill[3], st.runs),
    battleWin: pct(st.battleWins, st.battles),
    hpAfterWin: pct(st.hpPctAfterWin, st.battleWins),
    turnsPerBattle: f1(st.turns / Math.max(1, st.battles)),
    tossPerTurn: f1(st.tosses / Math.max(1, st.tossTurns)),
    riskyToss: pct(st.riskyTosses, st.tosses),
    avgBust: `${f1(st.bustPctSum / Math.max(1, st.tosses))}%`,
    spread: f1(st.spreadSum / Math.max(1, st.spreadN)),
    flatToss: pct(st.flatTosses, st.tosses),
    pushToss: pct(st.pushTosses, st.tosses),
    pushRiskTurn: pct(st.turnsPushRisk, st.turnsAll || st.tossTurns),
    riskChoiceTurn: pct(st.turnsRiskyChoice, st.turnsAll || st.tossTurns),
    safeOnlyTurn: pct(st.turnsNoCheck, st.tossTurns),
    bust: pct(st.busts, st.tosses),
    tableLoss: pct(st.tableLoss, st.tosses),
    bigGain: pct(st.bigGain, st.tosses),
    streak3: pct(st.streak3, st.tosses),
    errors: st.errors + st.softlocks,
  };
}

function mdTable(rows, cols, head) {
  const lines = [`| ${head ?? ''} | ${cols.join(' | ')} |`, `|---|${cols.map(() => '---').join('|')}|`];
  for (const [name, r] of rows) lines.push(`| ${name} | ${cols.map((c) => r[c]).join(' | ')} |`);
  return lines.join('\n');
}

function report(result) {
  const out = [];
  const { agg, meta } = result;
  out.push(`seeds/종족=${meta.seeds}, 종족 ${meta.species.length}, 정책 ${meta.policies.join(',')}, 실험 ${meta.exps.join(',')}`);
  for (const exp of meta.exps) {
    out.push(`\n### ${exp} — ${EXPERIMENTS[exp].label}`);
    const rows = meta.policies.filter((p) => agg[exp]?.[p]).map((p) => [p, rowOf(agg[exp][p].all)]);
    out.push(mdTable(rows, ['runs', 'clear', 'floors', 'boss1', 'boss2', 'boss3', 'battleWin', 'hpAfterWin', 'turnsPerBattle', 'errors'], '정책'));
    out.push('');
    out.push(mdTable(rows, ['tossPerTurn', 'riskyToss', 'avgBust', 'bust', 'spread', 'flatToss', 'pushToss', 'pushRiskTurn', 'riskChoiceTurn', 'safeOnlyTurn', 'tableLoss', 'bigGain', 'streak3'], '정책'));
    const d = agg[exp]?.d?.all?.dec;
    if (d && d.n) {
      out.push(`\nEV 결정(d): 결정 ${d.n}, 사소(선택지 차<${T_MEANINGFUL}) ${pct(d.trivial, d.n)}, 뻔함(단순휴리스틱c와 같은 답) ${pct(d.obvious, d.n)}, 깊음 ${pct(d.deep, d.n)}; 의미있음(최선−평균≥${T_MEANINGFUL}) ${pct(d.meaningful, d.n)} (임계 1.5: ${pct(d.sens[1.5], d.n)}, 6: ${pct(d.sens[6], d.n)}); 최선−평균 ${f1(d.bestMinusMean / d.n)}, 코인선택 최선−평균 ${f1(d.coinGapSum / Math.max(1, d.coinGapN))}, 정지/계속 차 ${f1(d.stopGapSum / d.n)}, c 대비 손실 ${f1(d.cLossSum / d.n)}, c 일치 ${pct(d.cMatch, d.n)}, 결정/턴 ${f1(d.n / Math.max(1, agg[exp].d.all.tossTurns))}`);
    }
    // 종족별 클리어(d,a)
    const sp = meta.species.map((s) => [s, Object.fromEntries(meta.policies.filter((p) => agg[exp]?.[p]).map((p) => [p, `${pct(agg[exp][p][s].wins, agg[exp][p][s].runs)} / ${pct(agg[exp][p][s].bossKill[1], agg[exp][p][s].runs)}`]))]);
    out.push(`\n종족별 클리어 / 막1 보스 격파`);
    out.push(mdTable(sp, meta.policies.filter((p) => agg[exp]?.[p]), '종족'));
  }
  return out.join('\n');
}

// ════════════════════════════════════════ 메인(병렬)

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}

function runChild(job) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [fileURLToPath(import.meta.url), '--job', JSON.stringify(job)], { maxBuffer: 64 << 20, timeout: 7200000 }, (err, stdout, stderr) => {
      if (stderr) process.stderr.write(stderr);
      if (err) return reject(err);
      resolve(JSON.parse(stdout));
    });
  });
}

async function main() {
  if (process.argv.includes('--job')) {
    const job = JSON.parse(arg('--job'));
    process.stdout.write(JSON.stringify(await runJob(job)));
    return;
  }
  if (process.argv.includes('--static')) { console.log(JSON.stringify(staticInventory(), null, 1)); return; }
  if (process.argv.includes('--report')) { console.log(report(JSON.parse(readFileSync(arg('--report'), 'utf8')))); return; }
  const seeds = Number(arg('--seeds', 30));
  const seed0 = Number(arg('--seed0', 1000));
  const exps = arg('--exps', 'base') === 'all' ? Object.keys(EXPERIMENTS) : arg('--exps', 'base').split(',');
  const policies = arg('--policies', 'a,b,c,d,e').split(',');
  const species = arg('--species', SPECIES.join(',')).split(',');
  const workers = Number(arg('--workers', 4));
  const chunk = Number(arg('--chunk', 10));
  const outPath = arg('--out', join(OUT_DIR, `result_${exps.join('-')}.json`));
  const jobs = [];
  for (const exp of exps) for (const policy of policies) for (const sp of species) {
    for (let k = 0; k < seeds; k += chunk) jobs.push({ exp, policy, species: sp, seeds: Array.from({ length: Math.min(chunk, seeds - k) }, (_, i) => seed0 + k + i) });
  }
  // d 가 가장 느리므로 먼저 시작
  jobs.sort((x, y) => (y.policy.startsWith('d') ? 1 : 0) - (x.policy.startsWith('d') ? 1 : 0));
  const agg = {};
  let done = 0;
  const t0 = Date.now();
  let idx = 0;
  async function worker() {
    while (idx < jobs.length) {
      const job = jobs[idx++];
      const st = await runChild(job);
      const slot = ((agg[job.exp] ??= {})[job.policy] ??= {});
      slot[job.species] = slot[job.species] ? merge(slot[job.species], st) : st;
      slot.all = slot.all ? merge(slot.all, st) : st;
      done += 1;
      console.error(`[${done}/${jobs.length}] ${job.exp} ${job.policy} ${job.species} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  const result = { meta: { seeds, seed0, exps, policies, species, at: new Date().toISOString() }, agg };
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(result));
  console.log(report(result));
  console.error(`저장: ${outPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exitCode = 1; });
