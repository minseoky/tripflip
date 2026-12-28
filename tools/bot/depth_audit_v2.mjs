// Rules v2 밸런스·깊이 감사(BAL2) — v2 엔진(src/shared/v2)과 data/v2 콘텐츠(+ data/v2/tuning.json 또는 --tuning)로
// 정책 a·c0·c·d × 종족 6 × 시드 N 런을 끝까지(맵·보상·상점 휴리스틱 포함) 돌려 REDESIGN_V2 §7.2 표 형식으로 출력한다. 엔진·데이터 원본은 건드리지 않는다.
//
// 사용:
//   node tools/bot/depth_audit_v2.mjs [--seeds 30] [--policies a,c0,c,d] [--species SP_glim,..] [--workers 4]
//        [--k1 6 --k2 2](d 표본 수) [--tuning '<JSON>'|--tuningfile <경로>] [--label 이름] [--out out/bal2/<label>.json]
//   node tools/bot/depth_audit_v2.mjs --report out/bal2/<label>.json
// 정책(전투): a 무작위(코인 아무거나·정산 확률 1/(n+1), 소모품 5%) · c0 열기 ≥5 면 정산 · c 안전형 먼저(예상 열기 상승 작은 순) + 열기 ≥5 정산 + 처치 확인 시 정산
//             d 근시안 EV(후보 = 정산 + 손 코인, 난수 표본 2수 앞). 전투 밖: a 는 무작위, 나머지는 휴리스틱.
// 가치 V(s) = 1.5×플레이어 체력 + 0.5×방어 − Σ살아있는 적(체력 + 0.5×방어 + 6), 승리 +500, 패배 −500.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import * as V from '../../src/shared/v2/index.js';
import { gainRelic } from '../../src/shared/v2/run.js';
import { tagShare } from '../../src/shared/v2/jobbias.js';
import { applyToggles } from './bal8_toggles.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT_DIR = join(ROOT, 'out', 'bal2');
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const KO = { SP_glim: '글림', SP_moog: '무그', SP_carapace: '카라파스', SP_zizi: '지지', SP_null: '눌', SP_echo: '에코' };

export function loadRawV2() {
  const dir = join(ROOT, 'data', 'v2');
  const raw = {};
  for (const name of readdirSync(dir)) if (name.endsWith('.json')) raw[name.slice(0, -5)] = JSON.parse(readFileSync(join(dir, name), 'utf8'));
  return raw;
}

export function buildContent(tuningOverride) {
  const raw = loadRawV2();
  if (tuningOverride) raw.tuning = tuningOverride;
  if (process.env.BAL8_TOGGLE) applyToggles(raw); // BAL8: 기능별 토글 실험(tools/bot/bal8_toggles.mjs)
  if (process.env.CUR1_NOCURSE) { // CUR1: 도즈의 시작 저주만 뺀 대조군
    const strip = (o) => { if (o && typeof o === 'object') { delete o.startCurse; Object.values(o).forEach(strip); } };
    strip(raw.acts); strip(raw.constants);
  }
  return V.createContent(raw, { rules: 2 });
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
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

function value(b) {
  if (b.outcome === 'victory') return 500 + 1.5 * b.player.hp;
  if (b.outcome === 'defeat') return -500;
  let v = 1.5 * b.player.hp + 0.5 * b.player.block;
  for (const e of b.enemies) if (e.alive) v -= e.hp + 0.5 * e.block + 6;
  return v;
}

function effVal(e) {
  if (!e || typeof e !== 'object') return 0;
  const n = e.n ?? 0;
  switch (e.op) {
    case 'damage': return (n + (e.scale ? 4 : 0)) * (e.times ?? 1);
    case 'block': return (n + (e.scale ? 3 : 0)) * 0.9;
    case 'heal': return n * 0.7;
    case 'draw': return 3 * n;
    case 'cool': return 2 * n;
    case 'if': return Math.max(0, ...(e.then ?? []).map(effVal));
    case 'repeat': return (e.effects ?? []).reduce((s, x) => s + effVal(x), 0) * (e.n ?? 1);
    default: return 2;
  }
}
const faceVal = (f) => (f ? [...(f.instant ?? []), ...(f.payout ?? [])].reduce((s, e) => s + effVal(e), 0) : 0);
function coinScoreById(content, id) {
  const v = content.coinView({ id, up: { H: 0, T: 0 }, merged: false });
  const p = v.heads / 100;
  const rar = { basic: 0, curse: -30, common: 0, uncommon: 2, rare: 4 }[v.rarity] ?? 0;
  return p * (faceVal(v.faces.H) - v.faces.H.heat * 1.0) + (1 - p) * (faceVal(v.faces.T) - v.faces.T.heat * 1.0) + rar;
}
function coinStatic(content, inst) {
  const v = content.coinView(inst);
  const p = v.heads / 100;
  return p * faceVal(v.faces.H) + (1 - p) * faceVal(v.faces.T);
}

// ════════════════════════════════════════ 전투 정책

function makeBattleCtx(content, { k1 = 6, k2 = 2 } = {}) {
  const B = V;
  const legal = (b) => B.legalActions(content, b);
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
  const keyOf = (c) => `${c.id}|${JSON.stringify(c.up)}|${c.merged ? 1 : 0}|${c.temp ? 1 : 0}`;
  // 같은 코인(같은 id·강화)은 한 번만 평가 — 손의 중복 제거
  function tossOptions(b) {
    const tgt = lowestTarget(b);
    const seen = new Set();
    const out = [];
    if (b.table.length >= content.constants.TABLE_MAX + b.modifiers.tableMax) return out;
    for (const c of b.hand) {
      if (content.getCoin(c.id).rarity === 'curse') continue; // FX22: 저주는 직접 던질 수 없다(첫 토스 직후 저절로)
      const k = keyOf(c);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ type: 'toss', inst: c.inst, ...(tgt ? { target: tgt } : {}) });
    }
    return out;
  }
  function evalToss1(b, a, rng, k) {
    const vals = [];
    for (let i = 0; i < k; i++) vals.push(cashV(resolvePending(B.dispatch(content, reseed(b, rng), a).state)));
    return vals;
  }
  function evalToss2(b, a, rng, k1, k2) {
    const vals = [];
    for (let i = 0; i < k1; i++) {
      const s1 = resolvePending(B.dispatch(content, reseed(b, rng), a).state);
      let best = cashV(s1);
      if (s1.phase === 'toss') for (const a2 of tossOptions(s1)) best = Math.max(best, mean(evalToss1(s1, a2, rng, k2)));
      vals.push(best);
    }
    return vals;
  }
  function evaluate(b, rng, { k1 = 6, k2 = 2 } = {}) {
    const opts = [];
    if (b.table.length > 0) opts.push({ a: { type: 'cashout' }, v: cashV(b) });
    for (const a of tossOptions(b)) opts.push({ a, v: mean(evalToss2(b, a, rng, k1, k2)) });
    return opts;
  }
  const expHeat = (b, a) => {
    const o = B.tossOdds(content, b, { inst: a.inst, target: a.target ?? null, skipCashout: true });
    if (!o) return 99;
    let s = 0;
    for (const f of ['H', 'T', 'J']) if (o.faces[f]) s += (o.odds[f] / 10000) * o.faces[f].heatAdded;
    return s;
  };
  const handCoin = (b, a) => b.hand.find((c) => c.inst === a.inst);

  const stopHeat = 5;
  const stopAt = (b, heat) => {
    if (b.pending !== null) return legal(b)[0];
    const tosses = tossOptions(b);
    if (!tosses.length) return { type: 'cashout' };
    if (b.table.length > 0) {
      if (b.player.heat >= heat) return { type: 'cashout' };
      if (B.cashoutPreview(content, b).lethal) return { type: 'cashout' };
    }
    const cands = tosses.map((a) => ({ a, h: expHeat(b, a), sc: coinStatic(content, handCoin(b, a)) }));
    cands.sort((x, y) => x.h - y.h || y.sc - x.sc);
    return cands[0].a;
  };
  const policies = {
    a(b, rng) {
      const acts = legal(b);
      if (b.pending !== null) return rng.pick(acts);
      const items = acts.filter((x) => x.type === 'useItem');
      if (items.length && rng.next() < 0.05) return rng.pick(items);
      const tosses = acts.filter((x) => x.type === 'toss');
      if (!tosses.length) return { type: 'cashout' };
      if (b.table.length > 0 && rng.next() < 1 / (b.hand.length + 1)) return { type: 'cashout' };
      return rng.pick(tosses);
    },
    c0(b) {
      if (b.pending !== null) return legal(b)[0];
      const tosses = tossOptions(b);
      if (!tosses.length) return { type: 'cashout' };
      if (b.table.length > 0 && b.player.heat >= stopHeat) return { type: 'cashout' };
      return tosses[0];
    },
    c(b) {
      if (b.pending !== null) return legal(b)[0];
      const tosses = tossOptions(b);
      if (!tosses.length) return { type: 'cashout' };
      if (b.table.length > 0) {
        if (b.player.heat >= stopHeat) return { type: 'cashout' };
        if (B.cashoutPreview(content, b).lethal) return { type: 'cashout' };
      }
      const cands = tosses.map((a) => ({ a, h: expHeat(b, a), sc: coinStatic(content, handCoin(b, a)) }));
      cands.sort((x, y) => x.h - y.h || y.sc - x.sc);
      return cands[0].a;
    },
    // BAL7: 안전 고착 점검 — c 와 같은 안전 우선 토스, 정산 열기 임계만 다르다(S 3 · M 5 · R 7)
    S: (b) => stopAt(b, 3),
    M: (b) => stopAt(b, 5),
    R: (b) => stopAt(b, 7),
    d(b, rng) {
      if (b.pending !== null) return legal(b)[0];
      const opts = evaluate(b, rng, { k1, k2 });
      if (!opts.length) return { type: 'cashout' };
      opts.sort((x, y) => y.v - x.v);
      return opts[0].a;
    },
  };
  return { policies };
}

// ════════════════════════════════════════ 전투 밖 휴리스틱(v2 런)

function choiceScore(ch) {
  const walk = (effs) => (effs ?? []).reduce((s, e) => {
    switch (e.op) {
      case 'gold': return s + (e.n ?? 0) * 0.5;
      case 'heal': return s + (e.n ?? 0);
      case 'loseHp': return s - (e.n ?? 0) * 1.5;
      case 'maxHp': return s + (e.n ?? 0) * 2;
      case 'relic': return s + 30;
      case 'item': return s + 8;
      case 'coinChoice': return s + 10;
      case 'upgradeFace': return s + 12;
      case 'removeCoin': return s + 10;
      case 'combat': return s - 10 + (e.rewards?.gold ?? 0) * 0.5;
      case 'addCoin': return s + (String(e.coin).startsWith('CUR_') ? -15 : 6);
      case 'loseRelic': return s - 20 + (e.gold ?? 0) * 0.3;
      case 'modifier': return s + 5;
      default: return s;
    }
  }, 0);
  let sc = walk(ch.effects);
  if (ch.chance) sc += ch.chance.p * walk(ch.chance.effects) + (1 - ch.chance.p) * walk(ch.chance.else);
  return sc;
}

function pouchAvg(content, run) {
  if (!run.pouch.cards.length) return 0;
  return run.pouch.cards.reduce((s, c) => s + coinScoreById(content, c.id), 0) / run.pouch.cards.length;
}

function metaAction(content, run, legalActs) {
  const by = (t) => legalActs.filter((a) => a.type === t);
  if (run.pending) {
    const p = run.pending;
    if (p.kind === 'coinChoice') {
      const avg = pouchAvg(content, run);
      let bi = -1;
      let bs = -Infinity;
      p.coins.forEach((id, i) => { const s = coinScoreById(content, id); if (s > bs) { bs = s; bi = i; } });
      return bs >= avg ? { type: 'choose', index: bi } : { type: 'choose', skip: true };
    }
    if (p.kind === 'removeCoin') {
      const worst = [...p.options].sort((a, b) => coinScoreById(content, run.pouch.cards.find((c) => c.inst === a).id) - coinScoreById(content, run.pouch.cards.find((c) => c.inst === b).id))[0];
      return { type: 'choose', inst: worst };
    }
    if (p.kind === 'itemReplace') return { type: 'choose', skip: true };
    return legalActions0(legalActs);
  }
  switch (run.screen) {
    case 'map': {
      const sel = by('selectNode');
      const hpPct = run.hp / run.maxHp;
      const typeOf = (a) => run.map.nodes.find((n) => n.id === a.node).type;
      const rank = (a) => {
        const t = typeOf(a);
        if (t === 'rest') return hpPct < 0.6 ? 0 : 3;
        if (t === 'shop') return run.gold >= 120 ? 1 : 5;
        if (t === 'elite') return hpPct > 0.75 ? 2 : 6;
        if (t === 'combat') return 4;
        if (t === 'event') return 4;
        return 7;
      };
      return [...sel].sort((x, y) => rank(x) - rank(y))[0];
    }
    case 'reward': {
      const rw = run.reward;
      const relic = by('takeRelic')[0];
      if (relic) return relic;
      if (!rw.taken.coins) {
        const avg = pouchAvg(content, run);
        let bi = -1;
        let bs = -Infinity;
        rw.coins.forEach((id, i) => { const s = coinScoreById(content, typeof id === 'string' ? id : (id.id ?? id.curse)); if (s > bs) { bs = s; bi = i; } });
        return bs >= avg ? { type: 'takeCoin', index: bi } : { type: 'skipCoins' };
      }
      if (!rw.taken.item && rw.item !== null && run.items.includes(null)) return { type: 'takeItem' };
      return { type: 'proceed' };
    }
    case 'rest': {
      if (run.hp / run.maxHp < 0.65) return { type: 'restHeal' };
      const ups = by('restUpgrade');
      if (ups.length) {
        const sc = (a) => coinScoreById(content, run.pouch.cards.find((c) => c.inst === a.inst).id);
        return [...ups].sort((a, b) => sc(b) - sc(a))[0];
      }
      return { type: 'restHeal' };
    }
    case 'shop': {
      const buyRelic = by('buyRelic')[0];
      if (buyRelic) return buyRelic;
      const avg = pouchAvg(content, run);
      const sh = run.shop;
      const coin = by('buyCoin').map((a) => ({ a, s: coinScoreById(content, sh.coins[a.index].id) })).filter((x) => x.s > avg + 1).sort((x, y) => y.s - x.s)[0];
      if (coin) return coin.a;
      const rm = by('buyRemove').filter((a) => a.inst).map((a) => ({ a, s: coinScoreById(content, run.pouch.cards.find((c) => c.inst === a.inst).id) })).sort((x, y) => x.s - y.s)[0];
      if (rm && rm.s < avg - 2) return rm.a;
      const up = by('buyUpgrade')[0];
      if (up && run.gold > 150) return up;
      return { type: 'leaveShop' };
    }
    case 'event': {
      if (run.event.result !== null) return { type: 'proceed' };
      const ev = content.getEvent(run.event.id);
      const opts = by('eventChoice').map((a) => ({ a, s: choiceScore(ev.choices[a.index]) })).sort((x, y) => y.s - x.s);
      return opts[0].a;
    }
    default:
      return legalActs[0];
  }
}
const legalActions0 = (l) => l[0];

function randomMeta(legalActs, rng) {
  const acts = legalActs.filter((a) => a.type !== 'abandon');
  const groups = {};
  for (const a of acts) (groups[a.type] ??= []).push(a);
  return rng.pick(groups[rng.pick(Object.keys(groups))]);
}

// ════════════════════════════════════════ 계측

function newStats() {
  return {
    runs: 0, wins: 0, floors: 0, bossTry: [0, 0, 0, 0, 0], bossKill: [0, 0, 0, 0, 0],
    battles: 0, battleWins: 0, hpPctAfterWin: 0, errors: 0, softlocks: 0,
    tosses: 0, zeroRisk: 0, riskyTosses: 0, busts: 0, bigGain: 0, bustChecks: 0,
    turnsAll: 0, tossTurns: 0, turnsNoCheck: 0, cashouts: 0, cashHeatSum: 0, emptyCashouts: 0,
  };
}

// BAL3: 목표 주머니 덱(spec.decks[])을 런 생성 직후 주입 — 주머니 20장 치환 + 덱 유물 추가(시작 유물 유지)
function applyDeck(run, deck) {
  run.pouch.cards = deck.coins.map((id, i) => ({ inst: `d${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));
  run.pouch.nextInst = deck.coins.length + 1;
  for (const r of deck.relics ?? []) if (!run.relics.includes(r)) run.relics.push(r);
}
const bump = (o, id, k, n = 1) => { const it = (o[id] ??= {}); it[k] = (it[k] ?? 0) + n; };

function playRun(content, ctx, st, { seed, speciesId, policy, deck, extra, relic }) {
  const rng = rngOf(seed * 7919 + policy.charCodeAt(0) * 31 + policy.length);
  const polName = policy;
  const randomMetaOn = policy === 'a';
  let { run } = V.createRun(content, { seed, speciesId, dose: Number(process.env.CUR1_DOSE ?? 0) }); // CUR1: 도즈 지정(저주 시작 시나리오)
  if (deck) applyDeck(run, deck);
  // BAL5 인과 대조: --relic <유물ID,..> 를 시작 보유로 추가(획득 처리 = 최대 체력 등 modifiers 반영)
  for (const id of relic ?? []) if (!run.relics.includes(id)) run = gainRelic(content, run, id).run;
  // BAL3 보유/미보유 대조: --extra <코인ID,..> 를 시작 주머니에 더해 같은 시드로 비교한다
  for (const id of extra ?? []) run.pouch.cards.push({ inst: `x${run.pouch.cards.length + 1}`, id, up: { H: 0, T: 0 }, merged: false });
  st.coin ??= {};
  st.offer ??= {};
  let curKind = null;
  let curAct = 1;
  let hp0 = 0;
  let chooseStreak = 0;
  let turnKey = null;
  let turn = null;
  const flushTurn = () => {
    if (!turn) return;
    st.turnsAll += 1;
    if (turn.tosses > 0) { st.tossTurns += 1; if (!turn.checked) st.turnsNoCheck += 1; }
    turn = null;
    turnKey = null;
  };
  const tv = (b) => V.cashoutPreview(content, b).total;
  const tvSum = (b) => { const t = tv(b); return t.damage + 0.8 * t.block + 0.5 * t.heal; };
  st.runs += 1;
  for (let i = 0; i < 12000 && run.screen !== 'over'; i++) {
    const legal = V.legalRunActions(content, run);
    let action;
    let info = null;
    if (!run.pending && run.screen === 'battle') {
      const b = run.battle;
      const ba = ctx.policies[polName](b, rng);
      if (b.pending === null && b.phase === 'toss') {
        const key = `${run.floor}|${b.turn}`;
        if (key !== turnKey) { flushTurn(); turnKey = key; turn = { tosses: 0, checked: false }; }
        if (ba.type === 'toss') {
          const hc = b.hand.find((c) => c.inst === ba.inst);
          if (hc) bump(st.coin, hc.id, 'toss');
          const o = V.tossOdds(content, b, { inst: ba.inst, target: ba.target ?? null, skipCashout: true });
          info = { bustMax: o ? o.bustMax : 0, pre: tvSum(b), heat: b.player.heat };
        } else if (ba.type === 'cashout') {
          for (const c of b.hand) bump(st.coin, c.id, 'left'); // 손에 와서 안 던진 코인(사용률 분모)
          if (b.table.length > 0) { st.cashouts += 1; st.cashHeatSum += b.player.heat; (st.cashHist ??= {})[Math.min(10, b.player.heat)] = ((st.cashHist ?? {})[Math.min(10, b.player.heat)] ?? 0) + 1; } else st.emptyCashouts += 1;
        }
      }
      action = { type: 'battle', action: ba };
      if (ba.type === 'choose') { if (++chooseStreak > 100) { st.softlocks += 1; console.error(`softlock seed=${seed} species=${speciesId} policy=${policy} floor=${run.floor} pending=${JSON.stringify(b.pending)} table=${JSON.stringify(b.table.map((c) => c.id + ':' + c.face))}`); break; } } else chooseStreak = 0;
    } else {
      action = randomMetaOn ? randomMeta(legal, rng) : metaAction(content, run, legal);
    }
    if (!action) { st.errors += 1; break; }
    if (run.screen === 'reward' && !run.pending && (action.type === 'takeCoin' || action.type === 'skipCoins')) {
      run.reward.coins.forEach((c, i) => { const id = typeof c === 'string' ? c : c.id; bump(st.offer, id, 'seen'); if (action.type === 'takeCoin' && action.index === i) bump(st.offer, id, 'pick'); });
    }
    const res = V.dispatchRun(content, run, action);
    if (res.events[0]?.t === 'rejected') { st.errors += 1; console.error(`rejected ${JSON.stringify(action)} ${JSON.stringify(res.events[0])}`); break; }
    if (info) {
      st.tosses += 1;
      turn.tosses += 1;
      if (info.bustMax === 0) st.zeroRisk += 1; else st.riskyTosses += 1;
      const evs = res.battleEvents;
      if (evs.some((e) => e.t === 'bustCheck')) { turn.checked = true; st.bustChecks += 1; }
      for (const e of evs) if (e.t === 'toss' && e.auto) { st.curseTosses = (st.curseTosses ?? 0) + 1; st.curseHeat = (st.curseHeat ?? 0) + (e.heatAdded ?? 0); } // FX22
      { // BAL7: 토스 직전 열기 구간별 토스·터짐·이득(정산 가치 증가)·손실(터짐 직전 정산 가치)
        const hk = info.heat >= 7 ? '7+' : info.heat >= 4 ? '4-6' : '0-3';
        const hs = ((st.heatBand ??= {})[hk] ??= { n: 0, bust: 0, gain: 0, lost: 0 });
        hs.n += 1;
        if (evs.some((e) => e.t === 'bust')) { hs.bust += 1; hs.lost += info.pre; } else if (res.run.battle) hs.gain += Math.max(0, tvSum(res.run.battle) - info.pre);
      }
      if (evs.some((e) => e.t === 'bust')) st.busts += 1;
      else if (res.run.battle && res.run.battle.phase !== 'over' && res.run.screen === 'battle') {
        if (tvSum(res.run.battle) - info.pre >= Math.max(8, info.pre * 0.5)) st.bigGain += 1;
      }
    }
    for (const e of res.battleEvents) {
      if (e.t === 'battleStart') { curKind = e.kind; curAct = res.run.act; if (curKind === 'boss') st.bossTry[curAct] += 1; hp0 = res.run.hp; }
    }
    for (const e of res.events) {
      if (e.t === 'battleEnded') {
        flushTurn();
        st.battles += 1;
        st.hpLoss = (st.hpLoss ?? 0) + Math.max(0, hp0 - res.run.hp); // BAL7: 전투별 체력 손실
        if (e.outcome === 'victory') {
          st.battleWins += 1;
          st.hpPctAfterWin += res.run.hp / res.run.maxHp;
          if (curKind === 'boss') st.bossKill[curAct] += 1;
        }
      }
    }
    run = res.run;
  }
  flushTurn();
  const s = V.summarizeRun(content, run);
  if (s.victory) st.wins += 1;
  st.floors += s.floors;
  // BAL6: 런 종료 시 태그 점유율 — 최대 점유율 분포(0.05 구간)·지배(≥ dominantShare) 태그별 런 수
  {
    const sh = tagShare(content, run.pouch.cards);
    const top = Object.entries(sh).sort((x, y) => y[1] - x[1])[0];
    const jb = content.jobBias ?? { dominantShare: 0.4 };
    st.tagN = (st.tagN ?? 0) + 1;
    st.tagMaxSum = (st.tagMaxSum ?? 0) + top[1];
    (st.tagHist ??= {})[String(Math.min(19, Math.floor(top[1] * 20)))] = ((st.tagHist ?? {})[String(Math.min(19, Math.floor(top[1] * 20)))] ?? 0) + 1;
    if (top[1] >= jb.dominantShare - 1e-9) { st.tagDom = (st.tagDom ?? 0) + 1; (st.tagDomBy ??= {})[top[0]] = (st.tagDomBy[top[0]] ?? 0) + 1; }
    (st.tagTopBy ??= {})[top[0]] = (st.tagTopBy[top[0]] ?? 0) + 1;
  }
  // FX17: 런 끝 시점 주머니·유물 보유별 (런 수, 승리 수) — 승률 기여 이상치 분석용(tools/bot/fx17_outliers.mjs)
  const own = new Set([...run.pouch.cards.map((c) => `C:${c.id}`), ...run.relics.map((r) => `R:${r}`)]);
  st.items ??= {};
  for (const k of own) { const it = (st.items[k] ??= { n: 0, w: 0 }); it.n += 1; if (s.victory) it.w += 1; }
}

export async function runJob(job) {
  const content = buildContent(job.tuning ?? null);
  const ctx = makeBattleCtx(content, { k1: job.k1, k2: job.k2 });
  const st = newStats();
  for (const seed of job.seeds) {
    try { playRun(content, ctx, st, { seed, speciesId: job.species, policy: job.policy, deck: job.deck, extra: job.extra, relic: job.relic }); } catch (err) { st.errors += 1; console.error(`CRASH ${job.species} ${job.policy} ${seed}: ${err.stack}`); }
  }
  return st;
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

const pctN = (a, b) => (b ? (a / b) * 100 : NaN);
const P = (a, b) => (b ? `${pctN(a, b).toFixed(1)}%` : '-');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

export function metrics(st) {
  const tossTurns = Math.max(1, st.tossTurns);
  return {
    runs: st.runs,
    clear: pctN(st.wins, st.runs),
    floors: st.floors / Math.max(1, st.runs),
    boss1: pctN(st.bossKill[1], st.runs),
    boss2: pctN(st.bossKill[2], st.runs),
    boss3: pctN(st.bossKill[3], st.runs),
    hpAfterWin: pctN(st.hpPctAfterWin, st.battleWins),
    zeroRisk: pctN(st.zeroRisk, st.tosses),
    decisions: st.riskyTosses / tossTurns,
    bust: pctN(st.busts, st.tosses),
    noCheckTurn: pctN(st.turnsNoCheck, st.tossTurns),
    bigGain: pctN(st.bigGain, st.tosses),
    turnsPerBattle: st.turnsAll / Math.max(1, st.battles),
    tossPerTurn: st.tosses / tossTurns,
    cashHeat: st.cashouts ? st.cashHeatSum / st.cashouts : NaN,
    hpLossPerBattle: (st.hpLoss ?? 0) / Math.max(1, st.battles),
    errors: st.errors + st.softlocks,
  };
}

const tick = (ok) => (ok ? '✔' : '✘');
export function report(result) {
  const { agg, meta } = result;
  const M = {};
  for (const p of meta.policies) M[p] = metrics(agg[p].all);
  const out = [];
  out.push(`seeds/종족=${meta.seeds}, 종족 ${meta.species.length}, 정책 ${meta.policies.join(',')}${meta.label ? `, 설정 ${meta.label}` : ''}`);
  out.push('\n| 정책 | 런 | 클리어 | 평균 층 | 막1 보스 | 막2 보스 | 막3 보스 | 승리 후 잔여 체력 | 위험 0 토스 | 결정 지점/턴 | 터짐/토스 | 판정 0회 턴 | 큰 이득/토스 | 전투 턴 | 턴당 토스 | 정산 열기 | 오류 |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const p of meta.policies) {
    const m = M[p];
    out.push(`| ${p} | ${m.runs} | **${f1(m.clear)}%** | ${f1(m.floors)} | ${f1(m.boss1)}% | ${f1(m.boss2)}% | ${f1(m.boss3)}% | ${f1(m.hpAfterWin)}% | ${f1(m.zeroRisk)}% | ${f1(m.decisions)} | ${f1(m.bust)}% | ${f1(m.noCheckTurn)}% | ${f1(m.bigGain)}% | ${f1(m.turnsPerBattle)} | ${f1(m.tossPerTurn)} | ${f1(m.cashHeat)} | ${m.errors} |`);
  }
  out.push('\n종족별 클리어(막1 보스 격파)');
  out.push(`| 종족 | ${meta.policies.join(' | ')} |`);
  out.push(`|---|${meta.policies.map(() => '---').join('|')}|`);
  for (const s of meta.species) out.push(`| ${KO[s] ?? s} | ${meta.policies.map((p) => `${P(agg[p][s].wins, agg[p][s].runs)} (${P(agg[p][s].bossKill[1], agg[p][s].runs)})`).join(' | ')} |`);
  const dsp = meta.policies.includes('d') ? meta.species.map((s) => pctN(agg.d[s].wins, agg.d[s].runs)) : [];
  const gap = dsp.length ? Math.max(...dsp) - Math.min(...dsp) : NaN;
  out.push(`\n종족 격차(d 클리어 최대−최소): ${f1(gap)}%p`);
  const g = (x, y) => (M[x] && M[y] ? f1(M[y].boss1 - M[x].boss1) : '-');
  out.push(`정책 격차(막1 보스 격파): a→c0 ${g('a', 'c0')}%p, c0→c ${g('c0', 'c')}%p, c→d ${g('c', 'd')}%p`);
  if (M.a && M.c0 && M.c && M.d) {
    const d = M.d; const c = M.c;
    out.push('\n목표 대비(§7.2)');
    const rows = [
      ['런 클리어(d) 35~40%', f1(d.clear), d.clear >= 35 && d.clear <= 40],
      ['막1 보스 a ≤ 10%', f1(M.a.boss1), M.a.boss1 <= 10],
      ['막1 보스 c0 55~60%', f1(M.c0.boss1), M.c0.boss1 >= 55 && M.c0.boss1 <= 60],
      ['막1 보스 c 70~75%', f1(c.boss1), c.boss1 >= 70 && c.boss1 <= 75],
      ['막1 보스 d ≥ 90%', f1(d.boss1), d.boss1 >= 90],
      ['막2 보스(d) ≈ 70%', f1(d.boss2), Math.abs(d.boss2 - 70) <= 7],
      ['막3 보스(d) ≈ 50%', f1(d.boss3), Math.abs(d.boss3 - 50) <= 7],
      ['격차 a→c0 ≥ 40%p', g('a', 'c0'), M.c0.boss1 - M.a.boss1 >= 40],
      ['격차 c0→c ≥ 15%p', g('c0', 'c'), c.boss1 - M.c0.boss1 >= 15],
      ['격차 c→d ≥ 15%p', g('c', 'd'), d.boss1 - c.boss1 >= 15],
      ['종족 격차 ≤ 14%p', f1(gap), gap <= 14],
      ['위험 0 토스 d ≤ 25%', f1(d.zeroRisk), d.zeroRisk <= 25],
      ['위험 0 토스 c ≤ 35%', f1(c.zeroRisk), c.zeroRisk <= 35],
      ['결정 지점/턴(d) ≥ 2.5', f1(d.decisions), d.decisions >= 2.5],
      ['터짐/토스(d) 5~7%', f1(d.bust), d.bust >= 5 && d.bust <= 7],
      ['판정 0회 턴(d) ≤ 25%', f1(d.noCheckTurn), d.noCheckTurn <= 25],
      ['큰 이득/토스(d) ≥ 30%', f1(d.bigGain), d.bigGain >= 30],
      ['전투 턴(d) 3.5~4.5', f1(d.turnsPerBattle), d.turnsPerBattle >= 3.5 && d.turnsPerBattle <= 4.5],
      ['턴당 토스(d) 4~5', f1(d.tossPerTurn), d.tossPerTurn >= 4 && d.tossPerTurn <= 5],
      ['정산 평균 열기(d) 2.5~3.5', f1(d.cashHeat), d.cashHeat >= 2.5 && d.cashHeat <= 3.5],
    ];
    out.push('| 지표 | 측정 | 판정 |');
    out.push('|---|---|---|');
    for (const [name, v, ok] of rows) out.push(`| ${name} | ${v} | ${tick(ok)} |`);
  }
  return out.join('\n');
}

// BAL3: 덱 고정 런 보고 — 덱 × 정책 지표 + 핵심 코인 사용률(토스/손에 온 수)
export function deckReport(result) {
  const { agg, meta } = result;
  const out = [`seeds/덱=${meta.seeds}, 정책 ${meta.policies.join(',')}${meta.label ? `, 설정 ${meta.label}` : ''}`];
  for (const p of meta.policies) {
    out.push(`\n정책 ${p}\n| 덱 | 클리어 | 평균 층 | 막1 | 막2 | 막3 | 위험 0 토스 | 터짐/토스 | 정산 열기 | 오류 | 코인 사용률(토스/(토스+정산 때 손에 남김), 비기본 상위 3) |\n|---|---|---|---|---|---|---|---|---|---|---|`);
    for (const k of meta.species) {
      const st = agg[p][k];
      const m = metrics(st);
      const use = Object.entries(st.coin ?? {}).filter(([id]) => !id.startsWith('BAS_')).sort((x, y) => (y[1].toss ?? 0) + (y[1].left ?? 0) - (x[1].toss ?? 0) - (x[1].left ?? 0)).slice(0, 3).map(([id, v]) => `${id.slice(4)} ${P(v.toss ?? 0, (v.toss ?? 0) + (v.left ?? 0))}`).join(', ');
      out.push(`| ${k} | **${f1(m.clear)}%** | ${f1(m.floors)} | ${f1(m.boss1)}% | ${f1(m.boss2)}% | ${f1(m.boss3)}% | ${f1(m.zeroRisk)}% | ${f1(m.bust)}% | ${f1(m.cashHeat)} | ${m.errors} | ${use} |`);
    }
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
    process.stdout.write(JSON.stringify(await runJob(JSON.parse(arg('--job')))));
    return;
  }
  if (process.argv.includes('--report')) { const r = JSON.parse(readFileSync(arg('--report'), 'utf8')); console.log(r.meta.decks ? deckReport(r) : report(r)); return; }
  // --rounds <파일>: { "라벨": <tuning JSON>, ... } 를 순서대로 실행(결과는 out/bal2/<라벨>.md·.json)
  if (arg('--rounds')) {
    const rounds = JSON.parse(readFileSync(arg('--rounds'), 'utf8'));
    for (const [label, tuning] of Object.entries(rounds)) {
      const text = await audit({ label, tuning, outPath: join(OUT_DIR, `${label}.json`) });
      writeFileSync(join(OUT_DIR, `${label}.md`), text);
    }
    return;
  }
  let tuning = null;
  const jbOn = arg('--jobbias');
  const jbSet = arg('--jbset');
  if (jbOn || jbSet) { // BAL6: tuning.json 의 jobBias 만 덮기(on|off · --jbset '{"A":1.2}')
    tuning = loadRawV2().tuning;
    tuning.jobBias = { ...tuning.jobBias, ...(jbOn ? { enabled: jbOn === 'on' } : {}), ...(jbSet ? JSON.parse(jbSet) : {}) };
  } else if (arg('--tuning')) tuning = JSON.parse(arg('--tuning'));
  else if (arg('--tuningfile')) tuning = JSON.parse(readFileSync(arg('--tuningfile'), 'utf8'));
  const label = arg('--label', 'base');
  console.log(await audit({ label, tuning, outPath: arg('--out', join(OUT_DIR, `${label}.json`)) }));
}

async function audit({ label, tuning, outPath }) {
  const seeds = Number(arg('--seeds', 30));
  const seed0 = Number(arg('--seed0', 1000));
  const policies = arg('--policies', 'a,c0,c,d').split(',');
  const species = arg('--species', SPECIES.join(',')).split(',');
  const workers = Number(arg('--workers', 4));
  const chunk = Number(arg('--chunk', 5));
  const jobs = [];
  // BAL3: --deck all|<이름,..>|#<번호,..> — spec.decks[] 의 목표 주머니로 고정한 런(집계 키 = 덱 이름)
  let decks = null;
  if (arg('--deck')) {
    const all = JSON.parse(readFileSync(join(ROOT, 'data', 'v2', 'coin_pool_spec.json'), 'utf8')).decks;
    const want = arg('--deck');
    decks = want === 'all' ? all : want.startsWith('@') ? [JSON.parse(readFileSync(want.slice(1), 'utf8'))].flat() : want.startsWith('{') ? [JSON.parse(want)] : want.startsWith('#') ? want.slice(1).split(',').map((n) => all[Number(n) - 1]) : all.filter((d) => want.split(',').includes(d.name));
  }
  const keys = decks ? decks.map((d) => ({ key: d.name, species: d.species, deck: d })) : species.map((sp) => ({ key: sp, species: sp }));
  for (const policy of policies) for (const kk of keys) {
    for (let k = 0; k < seeds; k += chunk) jobs.push({ policy, species: kk.species, deck: kk.deck, key: kk.key, extra: arg('--extra') ? arg('--extra').split(',') : undefined, relic: arg('--relic') ? arg('--relic').split(',') : undefined, tuning, k1: Number(arg('--k1', 6)), k2: Number(arg('--k2', 2)), seeds: Array.from({ length: Math.min(chunk, seeds - k) }, (_, i) => seed0 + k + i) });
  }
  jobs.sort((x, y) => (y.policy === 'd' ? 1 : 0) - (x.policy === 'd' ? 1 : 0));
  const agg = {};
  let done = 0;
  const t0 = Date.now();
  let idx = 0;
  async function worker() {
    while (idx < jobs.length) {
      const job = jobs[idx++];
      const st = await runChild(job);
      const slot = (agg[job.policy] ??= {});
      const key = job.key ?? job.species;
      slot[key] = slot[key] ? merge(slot[key], st) : st;
      slot.all = slot.all ? merge(slot.all, st) : st;
      done += 1;
      console.error(`[${done}/${jobs.length}] ${job.policy} ${job.species} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  const result = { meta: { seeds, seed0, label, policies, species: decks ? decks.map((d) => d.name) : species, decks, tuning, at: new Date().toISOString() }, agg };
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(result));
  console.error(`저장: ${outPath}`);
  return decks ? deckReport(result) : report(result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exitCode = 1; });
