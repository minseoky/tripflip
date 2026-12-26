// 정책 봇 자동 플레이 — 실제 data/*.json 으로 종족 × 시드 런을 끝까지 돌려 승률·평균 층·평균 전투 길이·오류를 출력한다.
// 사용: node tools/bot/autoplay.mjs [--seeds N] [--dose D] [--species SP_glim,...] [--verbose]
// 정책(단순): 전투 = 안전선(유효 trip safe)에 닿거나 다음 토스가 배드 트립 위험이면 정산, 아니면 토스(콜은 유리한 면);
//            보상/상점 = 코인 점수 기반; 휴식 = 체력 낮으면 회복 아니면 강화; 이벤트 = 효과 점수 기반.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createContent } from '../../src/shared/content.js';
import { createRun, dispatchRun, legalRunActions, summarizeRun, restoreRun, serializeRun } from '../../src/shared/run.js';
import { tossOdds } from '../../src/shared/battle.js';
import { eventView } from '../../src/shared/events.js';
import { upgradableFaces } from '../../src/shared/pouch.js';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

function loadRaw() {
  const raw = {};
  for (const name of readdirSync(DATA)) if (name.endsWith('.json')) raw[name.slice(0, -5)] = JSON.parse(readFileSync(join(DATA, name), 'utf8'));
  return raw;
}

function parseArgs(argv) {
  const o = { seeds: 20, dose: 0, species: null, verbose: false, roundTrip: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--seeds') o.seeds = Number(argv[++i]);
    else if (argv[i] === '--dose') o.dose = Number(argv[++i]);
    else if (argv[i] === '--species') o.species = argv[++i].split(',');
    else if (argv[i] === '--verbose') o.verbose = true;
    else if (argv[i] === '--trace') globalThis.__trace = true;
    else if (argv[i] === '--roundtrip') o.roundTrip = true;
  }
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

function coinScore(content, id) {
  const v = content.coinView({ id, up: { H: 0, T: 0 }, merged: false });
  const face = (f) => (v.faces[f].instant ?? []).concat(v.faces[f].payout ?? []).reduce((s, e) => s + effectScore(e), 0);
  const p = v.heads / 100;
  const rar = { basic: 0, curse: -30, common: 0, uncommon: 2, rare: 4 }[v.rarity] ?? 0;
  return p * face('H') + (1 - p) * face('T') - v.cost * 1.5 + rar;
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

// ---------------------------------------------------------------- 정책

function battleAction(content, run, legal) {
  const b = run.battle;
  const acts = legal.filter((a) => a.type === 'battle').map((a) => a.action);
  const choose = acts.find((a) => a.type === 'choose');
  if (choose) return choose;
  const tosses = acts.filter((a) => a.type === 'toss');
  const cashout = acts.find((a) => a.type === 'cashout');
  const safe = Math.max(0, b.player.tripSafe - (b.player.statuses.tilt ?? 0));
  const hpLow = b.player.hp <= b.player.maxHp * 0.3;
  const plain = tosses.filter((a) => !a.call && (a.target === undefined || a.target === b.enemies.find((e) => e.alive)?.instId));
  if (plain.length === 0) return cashout;
  // 첫 후보로 위험 판단(트립 증가량은 코인마다 다르므로 가장 위험이 낮은 코인을 고른다)
  let best = null;
  for (const a of plain) {
    const o = tossOdds(content, b, a.inst);
    const risk = o.bustPct;
    if (!best || risk < best.risk) best = { a, o, risk };
  }
  const tripNow = b.player.trip;
  const wantStop = b.table.length > 0 && (tripNow >= safe - (hpLow ? 1 : 0) || best.risk > 20);
  if (wantStop && cashout) return cashout;
  const call = b.player.callsLeft > 0 ? (best.o.pH >= 50 ? 'H' : 'T') : null;
  const action = { type: 'toss', inst: best.a.inst };
  if (call && acts.some((a) => a.type === 'toss' && a.inst === best.a.inst && a.call === call && a.target === best.a.target)) action.call = call;
  if (best.a.target !== undefined) action.target = best.a.target;
  return action;
}

function chooseAction(content, run, legal) {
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

function playRun(content, { seed, speciesId, dose, roundTrip }) {
  let { run } = createRun(content, { seed, speciesId, dose });
  const info = { steps: 0, battles: 0, turns: 0, errors: [], summary: null, chooseStreak: 0, softlocks: [] };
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
      if (e.t === 'victory' || e.t === 'defeat') {
        info.battles += 1;
        info.turns += e.turn;
      }
    }
    run = res.run;
    info.steps += 1;
    if (roundTrip && run.screen !== 'over') run = restoreRun(content, serializeRun(run));
  }
  if (run.screen !== 'over') info.errors.push('8000 행동 안에 끝나지 않음');
  info.summary = summarizeRun(content, run);
  return info;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const content = createContent(loadRaw());
  const species = opts.species ?? content.listSpecies().map((s) => s.id);
  let totalErrors = 0;
  let totalSoftlocks = 0;
  const rows = [];
  for (const speciesId of species) {
    let wins = 0;
    let floors = 0;
    let acts = 0;
    let battles = 0;
    let turns = 0;
    let score = 0;
    let tosses = 0;
    let busts = 0;
    let errors = 0;
    let softlocks = 0;
    for (let k = 0; k < opts.seeds; k++) {
      let info;
      if (opts.verbose) console.error(`run ${speciesId} seed ${1000 + k}`);
      try {
        info = playRun(content, { seed: 1000 + k, speciesId, dose: opts.dose, roundTrip: opts.roundTrip });
      } catch (e) {
        errors += 1;
        console.error(`CRASH ${speciesId} seed ${1000 + k}: ${e.stack}`);
        continue;
      }
      errors += info.errors.length;
      softlocks += info.softlocks.length;
      if (opts.verbose || info.errors.length) for (const m of info.errors) console.error(`ERR ${speciesId} seed ${1000 + k}: ${m}`);
      for (const m of info.softlocks) console.error(`SOFTLOCK ${speciesId} seed ${1000 + k}: ${m}`);
      const s = info.summary;
      if (s.victory) wins += 1;
      floors += s.floors;
      acts += s.act;
      battles += info.battles;
      turns += info.turns;
      score += s.score.total;
      tosses += s.stats.tosses ?? 0;
      busts += s.stats.busts ?? 0;
    }
    totalErrors += errors;
    totalSoftlocks += softlocks;
    rows.push({
      species: speciesId, runs: opts.seeds, winRate: `${((wins / opts.seeds) * 100).toFixed(0)}%`,
      avgFloors: (floors / opts.seeds).toFixed(1), avgAct: (acts / opts.seeds).toFixed(2),
      avgBattleTurns: battles ? (turns / battles).toFixed(2) : '-', avgScore: Math.round(score / opts.seeds),
      tossPerTurn: turns ? (tosses / turns).toFixed(2) : '-', bustPerTurn: turns ? `${((busts / turns) * 100).toFixed(1)}%` : '-', errors, softlocks,
    });
  }
  console.log(`autoplay: 종족 ${species.length} × 시드 ${opts.seeds} (도즈 ${opts.dose})`);
  console.table(rows);
  console.log(`오류 합계(크래시·거부·미종료): ${totalErrors} / 소프트락(탈출구 없는 선택 반복, 런 포기 처리): ${totalSoftlocks}`);
  process.exitCode = totalErrors ? 1 : 0;
}

main();
