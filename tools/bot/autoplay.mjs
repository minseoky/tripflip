// 정책 봇 자동 플레이 — 실제 data/*.json 으로 종족 × 시드 런을 끝까지 돌려 승률·평균 층·평균 전투 길이·오류를 출력한다.
// 사용: node tools/bot/autoplay.mjs [--seeds N] [--dose D] [--mode story|challenge] [--species SP_glim,...] [--verbose] [--stats] [--md]
// 정책(단순):
//   전투 = 토스 순서: 즉시 효과(행운·드로우·모조) 코인 → 공격/방어 코인 → "앞 코인" 대상 코인(복제·리토스) 순.
//          콜은 손익이 양수일 때만(적중 면 payout ×1.5 의 이득 > 빗나갈 면 가치 손실, RULES §12-4 손익분기 반영).
//          예지(foresight)가 있으면 다음 굴림을 미리 보고 그 면이 좋은 코인을 골라 그 면을 콜한다.
//          안전선(유효 trip safe)에 닿거나 다음 토스 배드 트립 위험 > 20% 면 정산. 소모품은 회복·폭죽·모조·행운·축복·방어만 단순 사용.
//   보상/상점 = 코인 점수 기반; 휴식 = 체력 낮으면 회복 아니면 강화; 이벤트 = 효과 점수 기반.
// --stats: 콜 수·적중률·푸시/턴·피해 주고받음/턴·사망 막 분포를 추가로 출력한다. --md: 마크다운 표로 출력.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { createContent } from '../../src/shared/content.js';
import { createRun, dispatchRun, legalRunActions, summarizeRun, restoreRun, serializeRun } from '../../src/shared/run.js';
import { tossOdds, foresightPreview } from '../../src/shared/battle.js';
import { eventView } from '../../src/shared/events.js';
import { upgradableFaces } from '../../src/shared/pouch.js';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

export function loadRaw() {
  const raw = {};
  for (const name of readdirSync(DATA)) if (name.endsWith('.json')) raw[name.slice(0, -5)] = JSON.parse(readFileSync(join(DATA, name), 'utf8'));
  return raw;
}

function parseArgs(argv) {
  const o = { seeds: 20, dose: 0, species: null, verbose: false, roundTrip: false, stats: false, md: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--seeds') o.seeds = Number(argv[++i]);
    else if (argv[i] === '--dose') o.dose = Number(argv[++i]);
    else if (argv[i] === '--mode') o.mode = argv[++i]; // DP1: story = 도즈 0(Depth 없음), challenge = Trip Depth(--dose, 기본 1)
    else if (argv[i] === '--species') o.species = argv[++i].split(',');
    else if (argv[i] === '--verbose') o.verbose = true;
    else if (argv[i] === '--trace') globalThis.__trace = true;
    else if (argv[i] === '--roundtrip') o.roundTrip = true;
    else if (argv[i] === '--stats') o.stats = true;
    else if (argv[i] === '--md') o.md = true;
  }
  if (o.mode === 'story') o.dose = 0;
  else if (o.mode === 'challenge') o.dose = Math.max(1, o.dose);
  else if (o.mode !== undefined) throw new Error(`--mode 는 story|challenge: ${o.mode}`);
  return o;
}

// ---------------------------------------------------------------- 점수 휴리스틱

function effectScore(e) {
  if (!e || typeof e !== 'object') return 0;
  const n = e.n ?? 0;
  const times = e.times ?? 1;
  switch (e.op) {
    case 'damage': return (n + (e.scale ? 4 : 0)) * times;
    case 'block': return (n + (e.scale ? 3 : 0)) * 0.9;
    case 'heal': return n * 0.7;
    case 'draw': return 3 * n;
    case 'mojo': return 3 * n;
    case 'if': return Math.max(effectScore({ op: 'x' }), ...(e.then ?? []).map(effectScore), 0);
    case 'repeat': return (e.effects ?? []).reduce((s, x) => s + effectScore(x), 0) * (e.n ?? 1);
    default: return 2;
  }
}

// 콜 ×1.5 가 걸리는 payout 의 damage/block/heal 합(if 는 분기 평균, repeat 는 n배)
function payoutDbh(list) {
  let s = 0;
  for (const e of list ?? []) {
    if (e.op === 'damage') s += (e.n ?? 0) * (e.times ?? 1) + (e.scale ? 3 : 0);
    else if (e.op === 'block') s += ((e.n ?? 0) + (e.scale ? 2 : 0)) * 0.9;
    else if (e.op === 'heal') s += (e.n ?? 0) * 0.7;
    else if (e.op === 'if') s += (payoutDbh(e.then) + payoutDbh(e.else)) / 2;
    else if (e.op === 'repeat') s += payoutDbh(e.effects) * (e.n ?? 1);
  }
  return s;
}

function faceScore(v, f) {
  return (v.faces[f].instant ?? []).concat(v.faces[f].payout ?? []).reduce((s, e) => s + effectScore(e), 0);
}

function coinScore(content, id) {
  const v = content.coinView({ id, up: { H: 0, T: 0 }, merged: false });
  const p = v.heads / 100;
  const rar = { basic: 0, curse: -30, common: 0, uncommon: 2, rare: 4 }[v.rarity] ?? 0;
  return p * faceScore(v, 'H') + (1 - p) * faceScore(v, 'T') - v.cost * 1.5 + rar;
}

function pouchAvg(content, run) {
  if (!run.pouch.cards.length) return 0;
  return run.pouch.cards.reduce((s, c) => s + coinScore(content, c.id), 0) / run.pouch.cards.length;
}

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
      case 'mergeCoin': return s + 6;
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

// ---------------------------------------------------------------- 전투 정책

const INSTANT_UTILITY = new Set(['luck', 'draw', 'mojo', 'foresee', 'calls']);

function hasOp(list, pred) {
  return (list ?? []).some((e) => pred(e) || (e.op === 'if' && (hasOp(e.then, pred) || hasOp(e.else, pred))));
}

// 토스 순서 등급: 0 = 즉시 유틸리티(행운·드로우·모조·냉정·축복), 1 = 보통, 2 = "앞 코인" 대상(복제·리토스·플립 prev)
function orderClass(v) {
  const faces = ['H', 'T'].map((f) => v.faces[f]);
  const util = faces.some((fc) => hasOp(fc.instant, (e) => INSTANT_UTILITY.has(e.op) || (e.op === 'apply' && ['chill', 'blessed'].includes(e.status))));
  const hasPayout = faces.some((fc) => payoutDbh(fc.payout) > 0);
  if (util && !hasPayout) return 0;
  const prev = faces.some((fc) => hasOp(fc.instant, (e) => e.target === 'prev'));
  if (prev) return 2;
  return 1;
}

// 콜 손익: 면 F 를 콜하면 적중 시 payout DBH ×1.5(+0.5배 이득), 빗나가면 반대 면 전체 가치 상실. E 는 항상 적중(무시).
function bestCall(v, pH) {
  const p = { H: pH / 100, T: 1 - pH / 100 };
  const other = { H: 'T', T: 'H' };
  let best = null;
  for (const f of ['H', 'T']) {
    const gain = p[f] * 0.5 * payoutDbh(v.faces[f].payout) - p[other[f]] * faceScore(v, other[f]) - 0.3;
    if (gain > 0 && (!best || gain > best.gain)) best = { face: f, gain };
  }
  return best;
}

function itemAction(content, b, acts) {
  const uses = acts.filter((a) => a.type === 'useItem');
  if (!uses.length) return null;
  const hpPct = b.player.hp / b.player.maxHp;
  const tableEmpty = b.table.length === 0;
  for (const a of uses) {
    const id = b.items[a.slot];
    if (id === 'ITM_heal_jelly' && hpPct <= 0.55) return a;
    if (id === 'ITM_firecracker') return a;
    if (tableEmpty && ['ITM_mojo_soda', 'ITM_luck_drop', 'ITM_bless_incense', 'ITM_bubble_wrap', 'ITM_hype_pepper'].includes(id)) return a;
    if (id === 'ITM_antidote' && (b.player.statuses.hex ?? 0) + (b.player.statuses.jinx ?? 0) + (b.player.statuses.tilt ?? 0) >= 2) return a;
  }
  return null;
}

export function battleAction(content, run, legal) {
  const b = run.battle;
  const acts = legal.filter((a) => a.type === 'battle').map((a) => a.action);
  const choose = acts.find((a) => a.type === 'choose');
  if (choose) return choose;
  const item = itemAction(content, b, acts);
  if (item) return item;
  const tosses = acts.filter((a) => a.type === 'toss');
  const cashout = acts.find((a) => a.type === 'cashout');
  const safe = Math.max(0, b.player.tripSafe - (b.player.statuses.tilt ?? 0));
  const hpLow = b.player.hp <= b.player.maxHp * 0.3;
  const firstAlive = b.enemies.find((e) => e.alive)?.instId;
  const plain = tosses.filter((a) => !a.call && (a.target === undefined || a.target === firstAlive));
  if (plain.length === 0) return cashout;
  // 후보 평가: 위험(배드 트립 %) 최소 → 순서 등급 → 코인 점수
  const cands = plain.map((a) => {
    const o = tossOdds(content, b, a.inst);
    const coin = b.hand.find((c) => c.inst === a.inst);
    const v = content.coinView(coin);
    return { a, o, v, risk: o.bustPct, cls: orderClass(v), score: coinScore(content, coin.id) };
  });
  // 예지(foresight)가 있으면 다음 굴림을 미리 보고 — 그 면이 가장 가치 있는 코인을 고르고, 그 면을 콜한다(글림의 핵심 메커닉).
  const seer = b.player.foresight > 0;
  if (seer) for (const c of cands) { c.peek = foresightPreview(content, b, c.a.inst)?.[0]?.face ?? null; c.peekVal = c.peek ? (c.peek === 'E' ? faceScore(c.v, 'H') + faceScore(c.v, 'T') : faceScore(c.v, c.peek)) : 0; }
  cands.sort((x, y) => x.risk - y.risk || (seer ? y.peekVal - x.peekVal : 0) || x.cls - y.cls || y.score - x.score);
  let best = cands[0];
  // 앞 코인 대상 코인은 테이블이 비었으면 뒤로(불발 방지) — 이미 cls 로 정렬됨. 테이블이 비었고 cls 2 뿐이면 그냥 던진다.
  const tripNow = b.player.trip;
  const wantStop = b.table.length > 0 && (tripNow >= safe - (hpLow ? 1 : 0) || best.risk > 20);
  if (wantStop && cashout) return cashout;
  const action = { type: 'toss', inst: best.a.inst };
  if (b.player.callsLeft > 0) {
    let call = null;
    if (seer && best.peek) {
      const f = best.peek === 'E' ? 'H' : best.peek;
      if (payoutDbh(best.v.faces[f].payout) > 0 || best.peek === 'E') call = { face: f };
    } else call = bestCall(best.v, best.o.pH);
    if (call && acts.some((a) => a.type === 'toss' && a.inst === best.a.inst && a.call === call.face && a.target === best.a.target)) action.call = call.face;
  }
  if (best.a.target !== undefined) action.target = best.a.target;
  return action;
}

export function chooseAction(content, run, legal) {
  const by = (t) => legal.filter((a) => a.type === t);
  if (run.screen === 'battle') return { type: 'battle', action: battleAction(content, run, legal) };
  if (run.pending) {
    const p = run.pending;
    if (p.kind === 'coinChoice') {
      const avg = pouchAvg(content, run);
      let bi = -1;
      let bs = -Infinity;
      p.coins.forEach((id, i) => { const s = coinScore(content, id); if (s > bs) { bs = s; bi = i; } });
      return bs >= avg ? { type: 'choose', index: bi } : { type: 'choose', skip: true };
    }
    if (p.kind === 'removeCoin') {
      const worst = [...p.options].sort((a, b) => {
        const ca = run.pouch.cards.find((c) => c.inst === a);
        const cb = run.pouch.cards.find((c) => c.inst === b);
        return coinScore(content, ca.id) - coinScore(content, cb.id);
      })[0];
      return { type: 'choose', inst: worst };
    }
    if (p.kind === 'itemReplace') return { type: 'choose', skip: true };
    return legal[0];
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
        rw.coins.forEach((id, i) => { const s = coinScore(content, id); if (s > bs) { bs = s; bi = i; } });
        return bs >= avg ? { type: 'takeCoin', index: bi } : { type: 'skipCoins' };
      }
      if (!rw.taken.item && rw.item !== null && run.items.includes(null)) return { type: 'takeItem' };
      return { type: 'proceed' };
    }
    case 'rest': {
      if (run.hp / run.maxHp < 0.65) return { type: 'restHeal' };
      const ups = upgradableFaces(content, run.pouch);
      if (ups.length) {
        const best = [...ups].sort((a, b) => {
          const ca = run.pouch.cards.find((c) => c.inst === a.inst);
          const cb = run.pouch.cards.find((c) => c.inst === b.inst);
          return coinScore(content, cb.id) - coinScore(content, ca.id);
        })[0];
        return { type: 'restUpgrade', inst: best.inst, face: best.face };
      }
      return { type: 'restHeal' };
    }
    case 'shop': {
      const buyRelic = by('buyRelic')[0];
      if (buyRelic) return buyRelic;
      const avg = pouchAvg(content, run);
      const sh = run.shop;
      const coin = by('buyCoin').map((a) => ({ a, s: coinScore(content, sh.coins[a.index].id) })).filter((x) => x.s > avg + 1).sort((x, y) => y.s - x.s)[0];
      if (coin) return coin.a;
      const rm = by('buyRemove').map((a) => ({ a, s: coinScore(content, run.pouch.cards.find((c) => c.inst === a.inst).id) })).sort((x, y) => x.s - y.s)[0];
      if (rm && rm.s < avg - 2) return rm.a;
      const up = by('buyUpgrade')[0];
      if (up && run.gold > 150) return up;
      return { type: 'leaveShop' };
    }
    case 'event': {
      if (run.event.result !== null) return { type: 'proceed' };
      const ev = content.getEvent(run.event.id);
      const view = eventView(content, run, run.event.id);
      const opts = view.choices.map((c, i) => ({ i, c, s: choiceScore(ev.choices[i]) })).filter((x) => x.c.enabled).sort((x, y) => y.s - x.s);
      return { type: 'eventChoice', index: opts[0].i };
    }
    default:
      return legal[0];
  }
}

// ---------------------------------------------------------------- 런 실행

export function playRun(content, { seed, speciesId, dose, roundTrip = false }) {
  let { run } = createRun(content, { seed, speciesId, dose });
  const info = {
    steps: 0, battles: 0, turns: 0, errors: [], summary: null, chooseStreak: 0, softlocks: [],
    calls: 0, callHits: 0, pushes: 0, dealt: 0, taken: 0, busts: 0, tosses: 0, deathAct: 0, deathKind: null, deathEnemy: null,
  };
  let curKind = null;
  let curEnemies = [];
  for (let i = 0; i < 8000 && run.screen !== 'over'; i++) {
    const legal = legalRunActions(content, run);
    const action = chooseAction(content, run, legal);
    if (!action) {
      info.errors.push(`${run.screen}: 합법 행동 없음`);
      break;
    }
    if (action.type === 'battle' && action.action.type === 'choose') {
      if (++info.chooseStreak > 100) {
        // 탈출구 없는 선택 반복(예: UNC_blink 단독 테이블에서 자기 자신만 선택 가능) — 소프트락으로 따로 센다.
        info.softlocks.push(`pending=${JSON.stringify(run.battle.pending)} table=${run.battle.table.map((t) => `${t.id}:${t.face}`).join(',')}`);
        run = dispatchRun(content, run, { type: 'abandon' }).run;
        break;
      }
    } else info.chooseStreak = 0;
    if (globalThis.__trace) console.error(`  [${run.screen}] ${JSON.stringify(action)}`);
    const res = dispatchRun(content, run, action);
    if (res.events[0]?.t === 'rejected') {
      info.errors.push(`거부 ${JSON.stringify(action)} → ${res.events[0].reason}/${res.events[0].detail} (${run.screen})`);
      break;
    }
    for (const e of res.battleEvents) {
      if (e.t === 'battleStart') { curKind = e.kind; curEnemies = e.enemies.map((x) => x.id); }
      else if (e.t === 'toss') {
        info.tosses += 1;
        if (e.mode === 'push') info.pushes += 1;
        if (e.called) { info.calls += 1; if (e.hit) info.callHits += 1; }
      } else if (e.t === 'damage') {
        if (e.target === 'player') info.taken += e.hpLoss ?? 0;
        else info.dealt += e.amount ?? 0;
      } else if (e.t === 'bust') info.busts += 1;
      else if (e.t === 'victory' || e.t === 'defeat') {
        info.battles += 1;
        info.turns += e.turn;
      }
    }
    for (const e of res.events) {
      if (e.t === 'battleEnded' && e.outcome === 'defeat') { info.deathAct = run.act; info.deathKind = curKind; info.deathEnemy = curEnemies.join('+'); }
    }
    run = res.run;
    info.steps += 1;
    if (roundTrip && run.screen !== 'over') run = restoreRun(content, serializeRun(run));
  }
  if (run.screen !== 'over') info.errors.push('8000 행동 안에 끝나지 않음');
  info.summary = summarizeRun(content, run);
  return info;
}

export function runTable(content, opts) {
  const species = opts.species ?? content.listSpecies().map((s) => s.id);
  let totalErrors = 0;
  let totalSoftlocks = 0;
  const rows = [];
  const extra = [];
  for (const speciesId of species) {
    const agg = { wins: 0, floors: 0, acts: 0, battles: 0, turns: 0, score: 0, tosses: 0, busts: 0, errors: 0, softlocks: 0, calls: 0, callHits: 0, pushes: 0, dealt: 0, taken: 0, deathActs: [0, 0, 0, 0, 0], deathKinds: {}, deathEnemies: {} };
    for (let k = 0; k < opts.seeds; k++) {
      let info;
      if (opts.verbose) console.error(`run ${speciesId} seed ${1000 + k}`);
      try {
        info = playRun(content, { seed: 1000 + k, speciesId, dose: opts.dose, roundTrip: opts.roundTrip });
      } catch (e) {
        agg.errors += 1;
        console.error(`CRASH ${speciesId} seed ${1000 + k}: ${e.stack}`);
        continue;
      }
      agg.errors += info.errors.length;
      agg.softlocks += info.softlocks.length;
      if (opts.verbose || info.errors.length) for (const m of info.errors) console.error(`ERR ${speciesId} seed ${1000 + k}: ${m}`);
      for (const m of info.softlocks) console.error(`SOFTLOCK ${speciesId} seed ${1000 + k}: ${m}`);
      const s = info.summary;
      if (s.victory) agg.wins += 1;
      else {
        agg.deathActs[info.deathAct] += 1;
        if (info.deathKind) agg.deathKinds[info.deathKind] = (agg.deathKinds[info.deathKind] ?? 0) + 1;
        if (info.deathEnemy) agg.deathEnemies[info.deathEnemy] = (agg.deathEnemies[info.deathEnemy] ?? 0) + 1;
      }
      agg.floors += s.floors;
      agg.acts += s.act;
      agg.battles += info.battles;
      agg.turns += info.turns;
      agg.score += s.score.total;
      agg.tosses += info.tosses;
      agg.busts += info.busts;
      agg.calls += info.calls;
      agg.callHits += info.callHits;
      agg.pushes += info.pushes;
      agg.dealt += info.dealt;
      agg.taken += info.taken;
    }
    totalErrors += agg.errors;
    totalSoftlocks += agg.softlocks;
    const n = opts.seeds;
    const T = agg.turns || 1;
    rows.push({
      species: speciesId, runs: n, winRate: `${((agg.wins / n) * 100).toFixed(0)}%`,
      avgFloors: (agg.floors / n).toFixed(1), avgAct: (agg.acts / n).toFixed(2),
      avgBattleTurns: agg.battles ? (agg.turns / agg.battles).toFixed(2) : '-', avgScore: Math.round(agg.score / n),
      tossPerTurn: (agg.tosses / T).toFixed(2), bustPerToss: `${((agg.busts / Math.max(1, agg.tosses)) * 100).toFixed(1)}%`, pushPerTurn: (agg.pushes / T).toFixed(2),
      errors: agg.errors, softlocks: agg.softlocks,
    });
    const topEnemies = Object.entries(agg.deathEnemies).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}×${v}`).join(' ');
    extra.push({
      species: speciesId, callsPerTurn: (agg.calls / T).toFixed(2), callHit: agg.calls ? `${((agg.callHits / agg.calls) * 100).toFixed(0)}%` : '-',
      dealtPerTurn: (agg.dealt / T).toFixed(1), takenPerTurn: (agg.taken / T).toFixed(1),
      deathAct: agg.deathActs.slice(1).join('/'), deathKind: Object.entries(agg.deathKinds).map(([k, v]) => `${k[0]}${v}`).join(' '), topKillers: topEnemies,
    });
  }
  return { rows, extra, totalErrors, totalSoftlocks };
}

function mdTable(rows) {
  const keys = Object.keys(rows[0]);
  const lines = [`| ${keys.join(' | ')} |`, `|${keys.map(() => '---').join('|')}|`];
  for (const r of rows) lines.push(`| ${keys.map((k) => r[k]).join(' | ')} |`);
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const content = createContent(loadRaw());
  const { rows, extra, totalErrors, totalSoftlocks } = runTable(content, opts);
  console.log(`autoplay: 종족 ${rows.length} × 시드 ${opts.seeds} (${opts.dose ? `Trip Depth ${opts.dose}` : '스토리'})`);
  if (opts.md) {
    console.log(mdTable(rows));
    if (opts.stats) console.log(mdTable(extra));
  } else {
    console.table(rows);
    if (opts.stats) console.table(extra);
  }
  console.log(`오류 합계(크래시·거부·미종료): ${totalErrors} / 소프트락(탈출구 없는 선택 반복, 런 포기 처리): ${totalSoftlocks}`);
  process.exitCode = totalErrors ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
