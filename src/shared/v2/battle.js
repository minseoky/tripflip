// Rules v2 전투 엔진 — REDESIGN_V2 §4.3~§4.10, API_CONTRACT_V2 §7~§10. 순수·결정론(난수는 상태의 rng 스트림만).
// 구조(v1 battle.js 와 같다): 상태는 JSON. 모든 공개 함수는 입력을 복제한 draft(`env.s`)를 고쳐 {state, events} 를 돌려준다.
// 효과 해석은 `runEffects`(프레임 스택). 선택 대기(pending)가 생기면 남은 일(`env.active`)을 `state.queue` 에 저장하고
// `choose` 에서 이어 간다. 트리거는 FIFO 큐(`env.trigQ`)에 넣고 효과 목록이 끝난 뒤(`drain`) 처리한다.
import {
  BATTLE_VERSION_V2, RULES_VERSION, PLAYER_ONLY_STATUSES, PLAYER_DECAY, ENEMY_DECAY, DEBUFF_STATUSES, STATUS_KEYS, MODIFIER_DEFAULTS,
} from './constants.js';
import { createRng, deriveSeed } from '../rng.js';
import {
  headsChance, jackpotChance, faceOdds, rollFace, bustChance, rollBust, multPct, addHeat, carryHeat, bustSelfDamage,
  streakAt as tossStreakAt, faceString,
} from './toss.js';
import { evalCond, computeAmount, attackDamage, blockGain, clampStatus, battleVar } from './dsl.js';
import { initAiState, chooseMove, advancePhase } from '../enemyai.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ACTION_TYPES = ['toss', 'cashout', 'useItem', 'useRelic', 'choose'];
const DEFAULT_SCALE = { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false };
const zeroTurn = () => ({ busts: 0, tosses: 0, heads: 0, tails: 0, jackpots: 0, curseAuto: 0, curseCapped: 0 });
const MAX_REPEAT = 99;

function fail(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

const ent = (s, id) => (id === 'player' ? s.player : s.enemies.find((e) => e.instId === id) ?? null);
const aliveEnemies = (s) => s.enemies.filter((e) => e.alive);
const firstAlive = (s) => s.enemies.find((e) => e.alive) ?? null;
const stat = (e, k) => e.statuses[k] ?? 0;
// RS1: 런 통계 중 이벤트에서 바로 나오는 것(코인별 사용 횟수·누적 피해·누적 방어)은 이 한 곳에서 집계한다.
const tally = (st, ev) => {
  if (ev.t === 'toss') { const u = (st.coinUses ??= {}); u[ev.id] = (u[ev.id] ?? 0) + 1; } // ??= — 옛 저장 전투(키 없음)도 이어진다
  else if (ev.t === 'damage' && ev.target !== 'player') st.damageDealt = (st.damageDealt ?? 0) + ev.amount;
  else if (ev.t === 'block' && ev.target === 'player' && ev.delta > 0) st.blockGained = (st.blockGained ?? 0) + ev.delta;
  else if (ev.t === 'cashoutStart') st.maxMult = Math.max(st.maxMult ?? 0, ev.mult);
};
const emit = (env, ev) => { env.events.push(ev); tally(env.s.stats, ev); };

// ═════════════════════════ 환경·문맥 ═════════════════════════

function makeEnv(content, s) {
  return {
    content, K: content.constants, s, events: [], over: s.outcome !== null,
    rngs: { toss: createRng(s.rng.toss), bust: createRng(s.rng.bust), combat: createRng(s.rng.combat) },
    trigQ: [], active: [], curDepth: 0, coinDepth: 0, chainDepth: 0, bustFlags: null, uncertain: false,
  };
}

function writeRng(env) {
  env.s.rng = { toss: env.rngs.toss.getState(), bust: env.rngs.bust.getState(), combat: env.rngs.combat.getState() };
}

const playerCtx = (source, o = {}) => ({
  subject: 'player', owner: 'player', target: o.target ?? null, coin: o.coin ?? null, source,
  allowChoice: o.allowChoice ?? false,
});
const enemyCtx = (e, source) => ({
  subject: e.instId, owner: e.instId, target: 'player', coin: null, source, allowChoice: false,
});
const getVarOf = (env, ctx) => (name) => battleVar(env.s, ctx, name, env.content);
const facesOf = (env) => () => faceString(env.s.table);

function coinViewOf(content, s, c) {
  return content.coinView(c, { swapAll: s.modifiers.swapAllFaces });
}

function enemyPredicate(env, e) {
  const ctx = enemyCtx(e, { kind: 'enemy', id: e.id, inst: null });
  return (cond) => evalCond(cond, getVarOf(env, ctx), facesOf(env));
}

// ═════════════════════════ 값 변경 헬퍼(이벤트 포함) ═════════════════════════

// 열기 상한(heatCap 수정자, BAL5). 오르는 쪽(면 가산·heat op·잔열)만 막고, 이미 상한을 넘은 열기를 깎지는 않는다.
const capHeat = (s, K, v) => Math.min(v, s.modifiers.heatCap ?? K.HEAT_MAX);

// 열기 가감(clamp 0..10). noHeat 면 오르지 않는다(D18). 변화가 있을 때만 heat 이벤트.
function changeHeat(env, delta, cause) {
  const { s, K } = env;
  const p = s.player;
  if (delta > 0 && s.modifiers.noHeat) return 0;
  const nv = delta > 0 ? Math.max(p.heat, capHeat(s, K, addHeat(p.heat, delta, K))) : addHeat(p.heat, delta, K);
  const d = nv - p.heat;
  p.heat = nv;
  if (d !== 0) emit(env, { t: 'heat', value: nv, delta: d, cause });
  return d;
}

// 상태 스택 가감(면역 검사 없음). 0 이면 키 삭제.
function addStatus(env, id, key, delta) {
  const e = ent(env.s, id);
  if (!e || delta === 0) return 0;
  const old = stat(e, key);
  const nv = clampStatus(key, old + delta);
  const d = nv - old;
  if (d === 0) return 0;
  if (nv === 0) delete e.statuses[key];
  else e.statuses[key] = nv;
  emit(env, { t: 'status', target: id, status: key, delta: d, value: nv });
  return d;
}

function applyStatus(env, id, key, n) {
  const { s, content } = env;
  const tid = PLAYER_ONLY_STATUSES.includes(key) ? 'player' : id;
  const tgt = ent(s, tid);
  if (!tgt || tgt.alive === false) return;
  if (n > 0) {
    if (tid !== 'player') {
      if ((content.getEnemy(tgt.id).immune ?? []).includes(key)) {
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'immune' });
        return;
      }
    } else {
      if (key === 'ember' && s.modifiers.emberImmune) {
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'immune' });
        return;
      }
      if (key === 'jinx' && s.player.jinxShield > 0) {
        s.player.jinxShield -= 1;
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'jinxShield' });
        return;
      }
    }
  }
  addStatus(env, tid, key, n);
}

function gainBlockRaw(env, id, b, inst) {
  const e = ent(env.s, id);
  if (!e || b <= 0) return;
  e.block += b;
  emit(env, { t: 'block', target: id, delta: b, value: e.block, inst: inst ?? null });
}

function healRaw(env, id, amount, inst) {
  const e = ent(env.s, id);
  if (!e || e.alive === false) return 0;
  const actual = Math.max(0, Math.min(e.maxHp - e.hp, amount));
  if (actual > 0) {
    e.hp += actual;
    emit(env, { t: 'heal', target: id, amount: actual, hp: e.hp, inst: inst ?? null });
  }
  return actual;
}

// ═════════════════════════ 피해·사망·승패 ═════════════════════════

function onDeath(env, e) {
  const { s, content } = env;
  e.alive = false;
  e.hp = 0;
  e.intent = null;
  emit(env, { t: 'death', target: e.instId, id: e.id });
  s.stats.killed.push({ id: e.id, kind: content.getEnemy(e.id).kind });
  fire(env, 'death', { enemy: e.instId });
  fire(env, 'enemyKilled', { enemy: e.instId });
  fire(env, 'allyKilled', { enemy: e.instId });
  // FX28: 소환형 보스는 본체를 쓰러뜨리면 부하가 함께 소멸하고 전투에 이긴다. 동등한 구성원(party)은 소환 표식이 없어 영향 없음.
  if (content.getEnemy(e.id).kind === 'boss') {
    for (const m of s.enemies) {
      if (!m.alive || m.summoner !== e.instId) continue;
      m.alive = false;
      m.hp = 0;
      m.intent = null;
      emit(env, { t: 'death', target: m.instId, id: m.id, reason: 'bodyDown' });
    }
  }
}

// 흡수·체력 감소 적용. amount = 흡수 전. 반환 hpLoss.
function hurt(env, tgtId, amount, kind, o = {}) {
  const tgt = ent(env.s, tgtId);
  if (!tgt || tgt.alive === false) return 0;
  const absorbed = o.ignoreBlock ? 0 : Math.min(tgt.block, amount);
  tgt.block -= absorbed;
  const hpLoss = amount - absorbed;
  tgt.hp = Math.max(0, tgt.hp - hpLoss);
  emit(env, {
    t: 'damage', source: o.src ?? tgtId, target: tgtId, amount, blocked: absorbed, hpLoss, hp: tgt.hp, kind,
    hits: o.hits ?? 1, inst: o.inst ?? null,
  });
  if (tgt.hp <= 0) {
    if (tgtId === 'player') tgt.alive = false;
    else onDeath(env, tgt);
  }
  return hpLoss;
}

function checkOutcome(env) {
  const s = env.s;
  if (s.outcome === null) {
    if (s.player.hp <= 0) {
      s.player.alive = false;
      s.outcome = 'defeat';
    } else if (!s.enemies.some((e) => e.alive)) {
      s.outcome = 'victory';
    }
  }
  if (s.outcome !== null) {
    env.over = true;
    env.trigQ.length = 0;
    s.pending = null;
  }
  return env.over;
}

function afterOp(env) {
  if (checkOutcome(env)) return;
  checkPhases(env);
  checkOutcome(env);
}

// ═════════════════════════ 트리거 ═════════════════════════

// 행동이 직접 일으킨 트리거의 효과 = 깊이 1, 깊이 d 의 효과가 일으킨 트리거 = d+1. d > MAX 면 실행하지 않는다(D12).
function fire(env, on, payload = {}) {
  if (env.over) return;
  const depth = env.curDepth + 1;
  if (depth > env.K.MAX_TRIGGER_DEPTH) {
    emit(env, { t: 'triggerDepth', on });
    return;
  }
  env.trigQ.push({ on, payload, depth });
}

function drain(env) {
  while (env.trigQ.length > 0 && !env.over && env.s.pending === null) {
    const it = env.trigQ.shift();
    const prev = env.curDepth;
    env.curDepth = it.depth;
    runTriggers(env, it.on, it.payload);
    env.curDepth = prev;
  }
  if (env.over) env.trigQ.length = 0;
}

function playerSideOwners(env, only) {
  const { s, content } = env;
  const out = [];
  const use = (name) => only === undefined || only === null || only.includes(name);
  if (use('relic')) {
    for (const id of s.relics) {
      if (s.sealed.includes(id)) continue;
      out.push({ subject: 'player', source: 'relic', id, key: `r:${id}`, triggers: content.getRelic(id).triggers ?? [] });
    }
  }
  if (use('species') && s.speciesId) {
    out.push({ subject: 'player', source: 'species', id: s.speciesId, key: `s:${s.speciesId}`, triggers: content.getSpecies(s.speciesId).triggers ?? [] });
  }
  return out;
}

function enemyOwner(env, e) {
  return { subject: e.instId, source: 'enemy', id: e.id, key: `e:${e.instId}`, triggers: env.content.getEnemy(e.id).triggers ?? [] };
}

const PLAYER_EVENTS = new Set(['curseFired', 'tossed', 'streak', 'jackpot', 'cloned', 'beforeCashout', 'afterCashout', 'beforeBust', 'afterBust', 'shuffle', 'enemyKilled', 'combatEnd']);

function triggerOwners(env, on, payload) {
  const { s } = env;
  if (on === 'turnStart' || on === 'turnEnd' || on === 'combatStart') {
    if (payload.enemy) {
      const e = ent(s, payload.enemy);
      return e ? [enemyOwner(env, e)] : [];
    }
    return playerSideOwners(env, payload.only);
  }
  if (on === 'damageTaken') {
    if (payload.target === 'player') return playerSideOwners(env, ['relic']);
    const e = ent(s, payload.target);
    return e && e.alive ? [enemyOwner(env, e)] : [];
  }
  if (on === 'death') {
    const e = ent(s, payload.enemy);
    return e ? [enemyOwner(env, e)] : [];
  }
  if (on === 'allyKilled') return aliveEnemies(s).filter((e) => e.instId !== payload.enemy).map((e) => enemyOwner(env, e));
  if (on === 'playerBust' || on === 'playerJackpot' || on === 'playerCashout') return aliveEnemies(s).map((e) => enemyOwner(env, e));
  if (PLAYER_EVENTS.has(on)) return playerSideOwners(env, payload.only);
  return [];
}

function passFilter(f, p) {
  if (!f) return true;
  for (const [k, v] of Object.entries(f)) {
    if (k === 'face' && p.face !== v) return false;
    if (k === 'min' && (p.streakAt ?? 0) < v) return false;
    if (k === 'tag' && !(p.tags ?? []).includes(v)) return false;
    if (k === 'timing' && p.timing !== v) return false;
  }
  return true;
}

function useCounter(s, key, t) {
  const x = s.x;
  const once = (x.trigOnce ??= {});
  const turn = (x.trigTurn ??= {});
  if (t.once && once[key]) return false;
  if (t.oncePerTurn && (turn[key] ?? 0) >= 1) return false;
  if (t.perTurn !== undefined && t.perTurn !== null && (turn[key] ?? 0) >= t.perTurn) return false;
  if (t.once) once[key] = true;
  if (t.oncePerTurn || (t.perTurn !== undefined && t.perTurn !== null)) turn[key] = (turn[key] ?? 0) + 1;
  return true;
}

function runTriggers(env, on, payload) {
  for (const o of triggerOwners(env, on, payload)) {
    for (let idx = 0; idx < o.triggers.length; idx++) {
      if (env.over) return;
      const t = o.triggers[idx];
      if (t.on !== on || !passFilter(t.filter, payload)) continue;
      if (!useCounter(env.s, `${o.key}#${idx}`, t)) continue;
      emit(env, { t: 'trigger', owner: o.subject, source: o.source, id: o.id, on });
      const src = { kind: o.source === 'enemy' ? 'enemyTrigger' : o.source, id: o.id, inst: null };
      const ctx = o.subject === 'player' ? playerCtx(src) : enemyCtx(ent(env.s, o.subject), src);
      runEffects(env, t.effects ?? [], ctx);
      if (env.s.pending !== null) return;
    }
  }
}

// ═════════════════════════ 효과 실행기 ═════════════════════════

function runEffects(env, effects, ctx) {
  const act = { k: 'fx', frames: [{ e: effects, i: 0 }], ctx };
  env.active.push(act);
  runAct(env, act);
  if (env.s.pending === null) env.active.pop();
}

function runAct(env, act) {
  const { frames, ctx } = act;
  while (frames.length > 0 && !env.over && env.s.pending === null) {
    const fr = frames[frames.length - 1];
    if (fr.i >= fr.e.length) {
      frames.pop();
      continue;
    }
    const ef = fr.e[fr.i];
    fr.i += 1;
    execOp(env, ef, ctx, act);
    if (env.s.pending === null) afterOp(env);
  }
}

// 정산·keepTable 의 payout 에서만: 첫 damage|block|heal 의 n 에 보너스를 더한다(한 번만).
function takeBonus(ctx) {
  if (!ctx.coin || ctx.coin.stage !== 'P') return 0;
  const b = ctx.coin.bonusLeft ?? 0;
  ctx.coin.bonusLeft = 0;
  return b;
}

function withBonus(ef, ctx) {
  const b = takeBonus(ctx);
  return b === 0 ? ef : { ...ef, n: (ef.n ?? 0) + b };
}

function amountOf(env, ef, ctx) {
  const amt = computeAmount(ef, getVarOf(env, ctx));
  if (amt.consume.length > 0) doConsume(env, ctx, amt.consume);
  return amt;
}

function doConsume(env, ctx, list) {
  const { s } = env;
  for (const src of list) {
    if (src === 'heat') {
      const a = s.player.heat;
      if (a > 0) { emit(env, { t: 'consume', src, amount: a }); changeHeat(env, 0 - a, 'op'); }
    } else if (src === 'block') {
      const e = ent(s, ctx.subject);
      if (e && e.block > 0) {
        const a = e.block;
        emit(env, { t: 'consume', src, amount: a });
        e.block = 0;
        emit(env, { t: 'block', target: ctx.subject, delta: 0 - a, value: 0, inst: null });
      }
    } else if (src.startsWith('targetStatus:')) {
      const key = src.slice(13);
      const tid = resolveTargets(env, 'enemy', ctx)[0];
      const e = tid ? ent(s, tid) : null;
      if (e && stat(e, key) > 0) {
        emit(env, { t: 'consume', src, amount: stat(e, key) });
        addStatus(env, tid, key, 0 - stat(e, key));
      }
    }
  }
}

function resolveTargets(env, spec, ctx) {
  const { s } = env;
  const byPlayer = ctx.subject === 'player';
  switch (spec) {
    case 'self': return [ctx.subject];
    case 'owner': return [ctx.owner ?? ctx.subject];
    case 'player': return ['player'];
    case 'enemy': {
      if (!byPlayer) return ['player'];
      const t = ctx.target && ctx.target !== 'player' ? ent(s, ctx.target) : null;
      if (t && t.alive) return [t.instId];
      const f = firstAlive(s);
      return f ? [f.instId] : [];
    }
    case 'allEnemies': return byPlayer ? aliveEnemies(s).map((e) => e.instId) : ['player'];
    case 'randomEnemy': {
      if (!byPlayer) return ['player'];
      const a = aliveEnemies(s);
      env.uncertain = true;
      return a.length ? [env.rngs.combat.pick(a).instId] : [];
    }
    case 'allAllies': return byPlayer ? ['player'] : aliveEnemies(s).map((e) => e.instId);
    default: return [];
  }
}

const defaultTarget = (ctx, op) => {
  if (['damage', 'apply'].includes(op)) return ctx.subject === 'player' ? 'enemy' : 'player';
  return 'self';
};

function execOp(env, ef, ctx, act) {
  const { s } = env;
  const getVar = getVarOf(env, ctx);
  switch (ef.op) {
    case 'damage': opDamage(env, ef, ctx); break;
    case 'block': {
      const amt = amountOf(env, withBonus(ef, ctx), ctx);
      const n = ctx.coin?.half ? Math.floor(amt.n / 2) : amt.n;
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        const e = ent(s, t);
        if (!e || e.alive === false) continue;
        // FX51: 플레이어 정산(payout)의 방어만 열기 배수를 받는다 — 즉시 효과·적 행동·소모품은 배수 없음
        const mult = ctx.coin && ctx.coin.stage === 'P' && ctx.subject === 'player' && t === 'player' ? ctx.coin.mult : null;
        const g = blockGain(n, { weak: stat(e, 'weak'), mult });
        if (env.trace && mult != null && ctx.coin.inst) env.trace.push({ kind: 'block', inst: ctx.coin.inst, base: n, mult, weak: stat(e, 'weak'), amount: g });
        gainBlockRaw(env, t, g, ctx.coin?.inst);
      }
      break;
    }
    case 'heal': {
      const amt = amountOf(env, withBonus(ef, ctx), ctx);
      const h = Math.max(0, ctx.coin?.half ? Math.floor(amt.n / 2) : amt.n);
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) healRaw(env, t, h, ctx.coin?.inst);
      break;
    }
    case 'loseHp': {
      const n = amountOf(env, ef, ctx).n;
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        hurt(env, t, n, 'loseHp', { src: ctx.subject, ignoreBlock: true });
        if (checkOutcome(env)) break;
      }
      break;
    }
    case 'maxHp': {
      const n = amountOf(env, ef, ctx).n;
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        const e = ent(s, t);
        if (!e || e.alive === false) continue;
        e.maxHp = Math.max(1, e.maxHp + n);
        e.hp = clamp(e.hp + (n > 0 ? n : 0), 1, e.maxHp);
        emit(env, { t: 'maxHp', target: t, delta: n, maxHp: e.maxHp, hp: e.hp });
      }
      break;
    }
    case 'apply': {
      const n = amountOf(env, ef, ctx).n;
      for (const t of resolveTargets(env, ef.target ?? defaultTarget(ctx, 'apply'), ctx)) applyStatus(env, t, ef.status, n);
      break;
    }
    case 'cleanse': {
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        const e = ent(s, t);
        if (!e) continue;
        const keys = ef.status === 'debuffs' ? Object.keys(e.statuses).filter((k) => DEBUFF_STATUSES.includes(k)) : [ef.status];
        for (const k of keys) if (stat(e, k) !== 0) addStatus(env, t, k, 0 - stat(e, k));
      }
      break;
    }
    case 'draw': {
      const n = amountOf(env, ef, ctx).n;
      if (n > 0) drawCards(env, n);
      break;
    }
    case 'heat': changeHeat(env, amountOf(env, ef, ctx).n, ctx.source?.kind === 'enemy' ? 'enemy' : 'op'); break; // 적 행동의 heat = 달아오름(DIFF1): 플레이어 열기 상승
    case 'cool': changeHeat(env, 0 - amountOf(env, ef, ctx).n, 'op'); break;
    case 'flip': opFlip(env, ef, ctx); break;
    case 'clone': opClone(env, ef, ctx); break;
    case 'vanishCoin': opVanish(env, ef, ctx); break;
    case 'addCoin': opAddCoin(env, ef); break;
    case 'summon': opSummon(env, ef, ctx.subject); break;
    case 'gold': {
      const n = amountOf(env, ef, ctx).n;
      s.goldDelta += n;
      emit(env, { t: 'gold', delta: n });
      break;
    }
    case 'item': opItem(env, ef); break;
    case 'cancelBust': if (env.bustFlags) { env.bustFlags.cancel = true; env.bustFlags.by ??= ctx.source.id; } break;
    case 'keepTable': if (env.bustFlags) env.bustFlags.keep = true; break;
    case 'rewindTurn': opRewind(env); break;
    case 'if': {
      const branch = evalCond(ef.cond, getVar, facesOf(env)) ? ef.then : (ef.else ?? []);
      if (branch.length > 0) act.frames.push({ e: branch, i: 0 });
      break;
    }
    case 'repeat': {
      const n = Math.min(MAX_REPEAT, Math.max(0, amountOf(env, { n: ef.n ?? 1, scale: ef.scale }, ctx).n));
      for (let k = 0; k < n; k++) act.frames.push({ e: ef.effects, i: 0 });
      break;
    }
    default: emit(env, { t: 'ignored', op: ef.op });
  }
}

// ── damage ──────────────────────────────────────────────

// 적이 주는 피해의 전역 배율(ENEMY_DMG_PCT, 보스는 도즈 bossDmgPct 까지) — 1 이상이면 최소 1
function scaleEnemyDamage(env, def, base) {
  const { s, K } = env;
  let b = base;
  if (K.ENEMY_DMG_PCT !== 100 && b >= 1) b = Math.max(1, Math.floor((b * K.ENEMY_DMG_PCT) / 100));
  if (def.kind === 'boss' && s.enemyScale.bossDmgPct !== 100 && b >= 1) b = Math.max(1, Math.floor((b * s.enemyScale.bossDmgPct) / 100));
  return b;
}

function opDamage(env, ef, ctx) {
  const { s, content } = env;
  const amt = amountOf(env, withBonus(ef, ctx), ctx);
  let base = amt.n;
  if (ctx.coin?.half) base = Math.floor(base / 2);
  const subj = ent(s, ctx.subject);
  if (ctx.subject !== 'player') base = scaleEnemyDamage(env, content.getEnemy(subj.id), base);
  const spec = ef.target ?? defaultTarget(ctx, 'damage');
  const times = amt.times;
  const inst = ctx.coin?.inst ?? null;
  const isPay = Boolean(ctx.coin && ctx.coin.stage === 'P');
  const strike = (tid) => {
    const tgt = ent(s, tid);
    if (!tgt || tgt.alive === false || subj.alive === false) return false;
    if (ef.nonAttack) {
      hurt(env, tid, base, 'nonAttack', { src: ctx.subject, ignoreBlock: Boolean(ef.ignoreBlock), hits: times, inst });
    } else {
      const toPlayer = tid === 'player';
      const d = attackDamage(base, {
        strength: stat(subj, 'strength'), mult: isPay ? ctx.coin.mult : null,
        weak: stat(subj, 'weak'), vulnerable: stat(tgt, 'vulnerable'),
        takenPct: toPlayer ? 100 : (content.getEnemy(tgt.id).modifiers?.damageTakenPct ?? 100),
        flat: toPlayer ? s.modifiers.damageTakenFlat : 0, toPlayer,
      });
      const loss = hurt(env, tid, d, 'attack', { src: ctx.subject, ignoreBlock: Boolean(ef.ignoreBlock), hits: times, inst });
      if (env.trace && isPay && inst) env.trace.push({ inst, base, strength: stat(subj, 'strength'), mult: ctx.coin.mult, weak: stat(subj, 'weak'), vulnerable: stat(tgt, 'vulnerable'), amount: d, blocked: d - loss });
      if (loss > 0) fire(env, 'damageTaken', { target: tid });
      const spikes = stat(tgt, 'spikes');
      if (spikes > 0 && tgt.alive !== false && subj.alive !== false && tid !== ctx.subject) {
        hurt(env, ctx.subject, spikes, 'spikes', { src: tid });
      }
    }
    afterOp(env);
    return !env.over;
  };
  if (spec === 'randomEnemy' && ctx.subject === 'player') {
    for (let k = 1; k <= times; k++) {
      const a = aliveEnemies(s);
      if (a.length === 0) break;
      env.uncertain = true;
      if (!strike(env.rngs.combat.pick(a).instId)) return;
    }
    return;
  }
  for (const tid of resolveTargets(env, spec, ctx)) {
    for (let k = 1; k <= times; k++) {
      const t = ent(s, tid);
      if (!t || t.alive === false || subj.alive === false) break;
      if (!strike(tid)) return;
    }
  }
}

// ── 드로우 ──────────────────────────────────────────────

function reshuffle(env) {
  const s = env.s;
  const pile = s.discardPile;
  s.discardPile = [];
  s.drawPile = env.rngs.combat.shuffle(pile);
  emit(env, { t: 'shuffle', count: s.drawPile.length, initial: false });
  fire(env, 'shuffle', {});
}

function drawCards(env, n) {
  const { s, K } = env;
  const max = K.HAND_MAX + s.modifiers.handMax;
  for (let i = 0; i < n; i++) {
    if (s.hand.length >= max) {
      emit(env, { t: 'drawStop', reason: 'handFull', remaining: n - i });
      return;
    }
    if (s.drawPile.length === 0 && s.discardPile.length > 0) reshuffle(env);
    if (s.drawPile.length === 0) {
      emit(env, { t: 'drawStop', reason: 'empty', remaining: n - i });
      return;
    }
    const c = s.drawPile.pop();
    s.hand.push(c);
    emit(env, { t: 'draw', inst: c.inst, id: c.id });
  }
}

// 공격 수단 = 어느 면의 instant/payout 에 적 대상 damage 가 있는 코인(FX17: 시작 손패 공격 보장)
function hasAttackEffect(list) {
  return (list ?? []).some((e) => (e.op === 'damage' && (e.target ?? 'enemy') !== 'player')
    || (e.op === 'if' && (hasAttackEffect(e.then) || hasAttackEffect(e.else))) || (e.op === 'repeat' && hasAttackEffect(e.effects)));
}

function isAttackCoin(env, c) {
  const v = coinViewOf(env.content, env.s, c);
  return ['H', 'T'].some((f) => hasAttackEffect(v.faces[f].instant) || hasAttackEffect(v.faces[f].payout));
}

// 턴 시작 손 보충 뒤 손에 공격 코인이 0장이면, 뽑을 더미에서 가장 먼저 뽑힐 공격 코인 1장을 마지막 보충 코인과 맞바꾼다.
// 난수 소비 없음. 기존 draw 이벤트의 inst/id 를 바꿔 클라이언트가 새 이벤트 없이 따라가게 한다.
function ensureAttackInHand(env) {
  const { s } = env;
  if (env.K.ATTACK_HAND_GUARANTEE === false || s.hand.length === 0 || s.hand.some((c) => isAttackCoin(env, c))) return;
  const last = s.hand[s.hand.length - 1];
  let ev = null;
  for (let i = env.events.length - 1; i >= 0; i--) {
    const e = env.events[i];
    if (e.t === 'draw' && e.inst === last.inst) { ev = e; break; }
    if (e.t === 'turnStart') break;
  }
  if (ev === null) return;
  for (let i = s.drawPile.length - 1; i >= 0; i--) {
    if (!isAttackCoin(env, s.drawPile[i])) continue;
    const pick = s.drawPile[i];
    s.drawPile[i] = last;
    s.hand[s.hand.length - 1] = pick;
    ev.inst = pick.inst;
    ev.id = pick.id;
    return;
  }
}

// ── 판 코인 조작 ───────────────────────────────────────

function tableCoin(s, inst) {
  return s.table.find((c) => c.inst === inst) ?? null;
}

function coinTargets(env, spec, ctx) {
  const { table } = env.s;
  const selfIdx = ctx.coin ? table.findIndex((c) => c.inst === ctx.coin.inst) : table.length - 1;
  if (spec === 'last' || spec === 'prev') {
    const c = spec === 'last' ? table[selfIdx] : table[selfIdx - 1];
    if (!c || selfIdx < 0 || (spec === 'prev' && selfIdx - 1 < 0)) return { fizzle: 'noTarget' };
    return { list: [c] };
  }
  if (spec === 'choose') return { choose: table.map((c) => c.inst) };
  let list = table;
  if (spec === 'allTails') list = table.filter((c) => c.face === 'T');
  else if (spec === 'allHeads') list = table.filter((c) => c.face === 'H');
  return list.length === 0 ? { fizzle: 'noTarget' } : { list: list.slice() };
}

// 선택: 코인 inst 배열을 즉시 돌려주거나(무작위·자동), pending 을 만들고 null.
function selectCoins(env, kind, options, n, ctx, mode, from) {
  if (options.length === 0) {
    emit(env, { t: 'fizzle', op: kind === 'vanish' ? 'vanishCoin' : kind, reason: 'noOptions' });
    return [];
  }
  if (kind === 'vanish' && options.length <= n) return options.slice();
  // 자기 자신만 고를 수 있는 flip 선택은 자동 해소(무한 pending 방지)
  if (mode === 'choose' && ctx.allowChoice && kind === 'flip' && options.length === 1 && options[0] === ctx.source?.inst) {
    emit(env, { t: 'fizzle', op: kind, reason: 'selfOnly' });
    return [];
  }
  // flip 선택이 flip 선택을 낳는 연쇄(UNC_blink 2장 등)는 선택마다 coinDepth 가 초기화되므로 pending.chain 으로 이어 세어 끊는다(FX17 소프트락)
  const chain = kind === 'flip' ? env.chainDepth : 0;
  if (mode === 'choose' && ctx.allowChoice && chain >= env.K.MAX_TRIGGER_DEPTH) {
    emit(env, { t: 'fizzle', op: kind, reason: 'chainDepth' });
    return [];
  }
  if (mode === 'choose' && ctx.allowChoice) {
    env.s.pending = { kind, options: options.slice(), source: { ...ctx.source }, remaining: n, from: from ?? null };
    if (chain > 0) env.s.pending.chain = chain;
    emit(env, { t: 'choiceRequest', kind, options: options.slice() });
    return null;
  }
  env.uncertain = true;
  const pool = options.slice();
  const out = [];
  for (let i = 0; i < n && pool.length > 0; i++) out.push(...pool.splice(Math.floor(env.rngs.combat.next() * pool.length), 1));
  return out;
}

function opFlip(env, ef, ctx) {
  const r = coinTargets(env, ef.target, ctx);
  if (r.fizzle) { emit(env, { t: 'fizzle', op: 'flip', reason: r.fizzle }); return; }
  let list = r.list;
  if (r.choose) {
    const sel = selectCoins(env, 'flip', r.choose, 1, ctx, 'choose');
    if (sel === null || sel.length === 0) return;
    list = sel.map((i) => tableCoin(env.s, i));
  }
  for (const c of list) {
    if (env.over || env.s.pending !== null) return;
    if (tableCoin(env.s, c.inst)) flipCoin(env, c, ctx.allowChoice);
  }
}

// 면 뒤집기(H↔T, J→H). 열기·heatAdded 는 다시 계산하지 않는다(V17). 새 면의 instant 발동, 연속 재기록.
function flipCoin(env, c, allowChoice) {
  if (env.coinDepth >= env.K.MAX_TRIGGER_DEPTH) return;
  const from = c.face;
  c.face = from === 'H' ? 'T' : 'H';
  emit(env, { t: 'flip', inst: c.inst, from, to: c.face });
  env.coinDepth += 1;
  noteStreak(env, c);
  runCoinInstant(env, c, allowChoice);
  env.coinDepth -= 1;
}

// 판의 코인 하나의 현재 연속을 기록(maxStreak)하고, 2 이상이면 streak 이벤트·트리거
function noteStreak(env, c) {
  const { s } = env;
  const sa = tossStreakAt(s.table.map((t) => t.face), s.table.indexOf(c));
  s.stats.maxStreak = Math.max(s.stats.maxStreak, sa);
  if (sa >= 2) {
    emit(env, { t: 'streak', inst: c.inst, streakAt: sa });
    fire(env, 'streak', { streakAt: sa, inst: c.inst, tags: coinViewOf(env.content, s, c).tags });
  }
  return sa;
}

function faceLists(env, c) {
  const v = coinViewOf(env.content, env.s, c);
  if (c.face === 'J') return { instant: [...v.faces.H.instant, ...v.faces.T.instant], payout: [...v.faces.H.payout, ...v.faces.T.payout] };
  return { instant: v.faces[c.face].instant, payout: v.faces[c.face].payout };
}

function coinCtx(env, c, stage, extra = {}) {
  return playerCtx({ kind: 'coin', id: c.id, inst: c.inst }, {
    target: c.target, allowChoice: extra.allowChoice ?? false,
    coin: { inst: c.inst, face: c.face, stage, bonusLeft: extra.bonusLeft ?? 0, half: extra.half ?? false, mult: extra.mult ?? null },
  });
}

function runCoinInstant(env, c, allowChoice) {
  if (env.over) return;
  const lists = faceLists(env, c);
  if (lists.instant.length === 0) return;
  runEffects(env, lists.instant, coinCtx(env, c, 'I', { allowChoice }));
}

function opClone(env, ef, ctx) {
  const { s, K } = env;
  const r = coinTargets(env, ef.target ?? 'last', ctx);
  if (r.fizzle || !r.list) { emit(env, { t: 'fizzle', op: 'clone', reason: r.fizzle ?? 'noTarget' }); return; }
  const src = r.list[0];
  const n = ef.n ?? 1;
  for (let k = 0; k < n; k++) {
    if (s.table.length >= K.TABLE_MAX + s.modifiers.tableMax) {
      emit(env, { t: 'fizzle', op: 'clone', reason: 'tableFull' });
      return;
    }
    s.counters.temp += 1;
    s.counters.order += 1;
    const c = {
      inst: `t${s.counters.temp}`, id: src.id, up: { ...src.up }, merged: src.merged, temp: true,
      ...(src.swapped ? { swapped: true } : {}), ...(src.faceFrom ? { faceFrom: { ...src.faceFrom } } : {}),
      face: src.face, heatAdded: 0, bonus: 0, order: s.counters.order, target: src.target,
    };
    s.table.push(c);
    emit(env, { t: 'clone', inst: c.inst, from: src.inst, face: c.face, tableIndex: s.table.length - 1 });
    noteStreak(env, c);
    fire(env, 'cloned', { inst: c.inst });
  }
}

function pileCoin(c) {
  const o = { inst: c.inst, id: c.id, up: c.up, merged: c.merged, temp: c.temp };
  if (c.swapped) o.swapped = true;
  if (c.faceFrom) o.faceFrom = c.faceFrom;
  return o;
}

function moveToVanish(env, c, from, reason) {
  const { s } = env;
  const to = c.temp ? 'gone' : 'vanish';
  if (!c.temp) s.vanishPile.push(pileCoin(c));
  emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from, to, reason });
}

function removeFrom(list, inst) {
  const i = list.findIndex((c) => c.inst === inst);
  return i < 0 ? null : list.splice(i, 1)[0];
}

function opVanish(env, ef, ctx) {
  const { s } = env;
  const from = ef.from ?? 'hand';
  if (from === 'self') {
    const c = ctx.coin ? removeFrom(s.table, ctx.coin.inst) : null;
    if (c) moveToVanish(env, c, 'table', 'vanish');
    return;
  }
  const pile0 = from === 'table' ? s.table : s.hand;
  const pile = ef.tag === 'curse' ? pile0.filter((c) => env.content.getCoin(c.id).rarity === 'curse') : pile0;
  const sel = selectCoins(env, 'vanish', pile.map((c) => c.inst), ef.n ?? 1, ctx, ef.select ?? 'choose', from);
  if (sel === null) return;
  for (const inst of sel) applyVanish(env, inst, from);
}

function applyVanish(env, inst, from) {
  const { s } = env;
  const c = removeFrom(from === 'table' ? s.table : s.hand, inst);
  if (c) moveToVanish(env, c, from, 'vanish');
}

// 'randomCurse': 시점 4종을 균등하게 고른 뒤 그 시점의 저주 중 하나(rng.combat). 저주가 없으면 null.
function pickRandomCurse(env) {
  const all = env.content.listCoins({ rarity: 'curse' });
  const timings = [...new Set(all.map((c) => c.curse.timing))].sort();
  if (timings.length === 0) return null;
  const t = env.rngs.combat.pick(timings);
  return env.rngs.combat.pick(all.filter((c) => c.curse.timing === t)).id;
}

function opAddCoin(env, ef) {
  const { s, content, K } = env;
  const coinId = ef.coin === 'randomCurse' ? pickRandomCurse(env) : ef.coin;
  if (coinId === null || !content.hasCoin(coinId)) { emit(env, { t: 'ignored', op: 'addCoin' }); return; }
  const to = ef.to === 'draw' || ef.to === 'discard' ? ef.to : 'hand';
  const temp = ef.temp ?? true;
  for (let k = 0; k < (ef.n ?? 1); k++) {
    s.counters.temp += 1;
    const c = { inst: `t${s.counters.temp}`, id: coinId, up: { H: ef.up?.H ? 1 : 0, T: ef.up?.T ? 1 : 0 }, merged: false, temp };
    let dest = to;
    if (to === 'hand' && s.hand.length >= K.HAND_MAX + s.modifiers.handMax) dest = 'discard';
    if (dest === 'hand') s.hand.push(c);
    else if (dest === 'discard') s.discardPile.push(c);
    else s.drawPile.splice(env.rngs.combat.int(0, s.drawPile.length), 0, c);
    if (!temp) s.pouchAdds.push({ id: c.id, up: { ...c.up } });
    emit(env, { t: 'coinAdded', inst: c.inst, id: c.id, to: dest, temp });
  }
}

function opItem(env, ef) {
  const { s, content } = env;
  env.uncertain = env.uncertain || ef.id === undefined;
  const id = ef.id ?? env.rngs.combat.pick(content.listItems()).id;
  const slot = s.items.indexOf(null);
  if (slot < 0) { emit(env, { t: 'itemLost', slot: null, id }); return; }
  s.items[slot] = id;
  emit(env, { t: 'itemGained', slot, id });
}

function opRewind(env) {
  const { s } = env;
  if (!s.rewind) { emit(env, { t: 'fizzle', op: 'rewindTurn', reason: 'noTarget' }); return; }
  const keep = { rng: s.rng, relicUses: s.relicUses, rewind: s.rewind, stats: s.stats, counters: s.counters, x: s.x };
  const snap = structuredClone(s.rewind);
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, snap, keep);
  emit(env, { t: 'rewind', turn: s.turn });
}

// ── 소환 ────────────────────────────────────────────────

/** 적 한 종의 전투 시작 최대 체력(막·도즈 보정 포함). 전투 생성과 지도·도감 표시가 같은 함수를 쓴다(FX24-4). */
export function enemyMaxHp(content, id, scale = null) {
  const K = content.constants;
  const sc = { ...DEFAULT_SCALE, ...(scale ?? {}) };
  const def = content.getEnemy(id);
  let hp = def.hp;
  if (def.kind === 'boss') {
    hp = id === 'BOSS_the_house' && Number.isInteger(sc.houseHp) ? sc.houseHp : Math.floor((Math.floor((hp * K.BOSS_HP_PCT) / 100) * sc.bossHpPct) / 100);
  } else hp = Math.floor((Math.floor((hp * K.ENEMY_HP_PCT) / 100) * sc.hpPct) / 100);
  return Math.max(1, hp);
}

/** 전투 한 칸(적 id 하나 — party 보스면 구성원 합계)의 시작 최대 체력. createBattle 이 party 를 펼치는 방식과 같다. */
export function encounterMaxHp(content, id, scale = null) {
  const d = content.getEnemy(id);
  return d.party ? d.party.reduce((n, m) => n + enemyMaxHp(content, m, scale), 0) : enemyMaxHp(content, id, scale);
}

function makeEnemy(env, id, instId, slot, spawnedTurn) {
  const { s, content } = env;
  const def = content.getEnemy(id);
  const sc = s.enemyScale;
  const hp = enemyMaxHp(content, id, sc);
  return {
    instId, id, slot, hp, maxHp: hp, block: 0, statuses: sc.strength !== 0 ? { strength: sc.strength } : {}, intent: null,
    aiState: initAiState(def.ai), alive: true, spawnedTurn,
  };
}

function opSummon(env, ef, summoner = null) {
  const { s, K } = env;
  for (let k = 0; k < (ef.n ?? 1); k++) {
    const live = aliveEnemies(s);
    if (live.length >= K.ENEMY_MAX) {
      emit(env, { t: 'summonFailed', id: ef.enemy, reason: 'full' });
      continue;
    }
    let slot = 0;
    while (live.some((e) => e.slot === slot)) slot += 1;
    const e = makeEnemy(env, ef.enemy, `e${s.counters.enemy}`, slot, s.turn);
    if (summoner && summoner !== 'player') e.summoner = summoner; // FX28: 본체가 쓰러지면 부하도 사라진다
    s.counters.enemy += 1;
    s.enemies.push(e);
    emit(env, { t: 'summon', instId: e.instId, id: e.id, slot, hp: e.hp, maxHp: e.maxHp });
    fire(env, 'combatStart', { enemy: e.instId });
    drain(env);
    if (!env.over) pickIntent(env, e, 'summon');
  }
}

// ── 적 의도 ─────────────────────────────────────────────

function pickIntent(env, e, reason) {
  const def = env.content.getEnemy(e.id);
  const r = chooseMove(def.ai, e.aiState, env.rngs.combat, enemyPredicate(env, e));
  e.aiState = r.aiState;
  e.intent = r.move === null || r.move === undefined ? null : { move: r.move };
  emit(env, { t: 'intent', instId: e.instId, move: e.intent ? e.intent.move : null, view: intentViewOf(env.content, env.s, e), reason });
}

const UNKNOWN_VIEW = () => ({ icon: 'unknown', secondary: null, damage: null, times: null, total: null, hidden: false, label: '?', parts: [] });

function flatEffects(env, effects, ctx, out = []) {
  for (const ef of effects) {
    if (ef.op === 'if') {
      const ok = evalCond(ef.cond, getVarOf(env, ctx), facesOf(env));
      flatEffects(env, ok ? ef.then : (ef.else ?? []), ctx, out);
    } else if (ef.op === 'repeat') {
      const n = Math.min(MAX_REPEAT, Math.max(0, computeAmount({ n: ef.n ?? 1, scale: ef.scale }, getVarOf(env, ctx)).n));
      for (let k = 0; k < n; k++) flatEffects(env, ef.effects ?? [], ctx, out);
    } else out.push(ef);
  }
  return out;
}

const STATUS_NAME = { strength: '힘', weak: '약화', vulnerable: '취약', melt: '용해', spikes: '가시', blessed: '축복', jinx: '징크스', ember: '불씨' };
const clip = (str) => [...str].slice(0, 10).join('');

// 적 행동 분류: attack / defend / buff / hinder / summon
function categoriesOf(effects) {
  const cats = new Set();
  for (const e of effects) {
    const toSelf = (e.target ?? 'self') === 'self' || e.target === 'allAllies' || e.target === 'owner';
    switch (e.op) {
      case 'damage': cats.add('attack'); break;
      case 'block': cats.add('defend'); break;
      case 'heal': if (toSelf) cats.add('buff'); break;
      case 'summon': cats.add('summon'); break;
      case 'addCoin': if (e.coin === 'randomCurse' || String(e.coin).startsWith('CUR_')) cats.add('hinder'); break;
      case 'heat': if ((e.n ?? 0) > 0) cats.add('hinder'); break; // 적의 달아오름(플레이어 열기 상승)
      case 'apply': {
        const t = e.target ?? 'player';
        if (t === 'self' || t === 'allAllies' || t === 'owner') cats.add('buff');
        else cats.add('hinder');
        break;
      }
      default: break;
    }
  }
  return cats;
}

function classifyEffects(effects) {
  const cats = categoriesOf(effects);
  if (cats.has('attack')) return { icon: 'attack', secondary: ['defend', 'hinder', 'buff'].find((c) => cats.has(c)) ?? null };
  const present = ['summon', 'hinder', 'defend', 'buff'].filter((c) => cats.has(c));
  if (present.length === 0) return { icon: 'unknown', secondary: null };
  return { icon: present[0], secondary: present[1] ?? null };
}

function intentLabel(icon, flat, first, times, final = new Map()) {
  if (icon === 'attack') return first === null ? '?' : times > 1 ? `${first}×${times}` : `${first}`;
  if (icon === 'defend') {
    const b = flat.find((e) => e.op === 'block');
    return b ? `방어 ${final.has(b) ? final.get(b) : (b.n ?? 0)}` : '방어';
  }
  if (icon === 'summon') {
    const sm = flat.find((e) => e.op === 'summon');
    return `부하 ${sm?.n ?? 1}`;
  }
  if (icon === 'hinder') {
    const cu = flat.filter((e) => e.op === 'addCoin' && (e.coin === 'randomCurse' || String(e.coin).startsWith('CUR_'))).reduce((n, e) => n + (e.n ?? 1), 0);
    if (cu > 0) return `저주 ${cu}`;
    const ht = flat.filter((e) => e.op === 'heat').reduce((n, e) => n + (e.n ?? 0), 0);
    if (ht > 0) return `달아오름 +${ht}`;
    const a = flat.find((e) => e.op === 'apply' && (e.target ?? 'player') !== 'self' && e.target !== 'allAllies' && e.target !== 'owner');
    return a ? `${STATUS_NAME[a.status] ?? '방해'} ${a.n ?? 1}` : '방해';
  }
  if (icon === 'buff') {
    const a = flat.find((e) => e.op === 'apply');
    if (a) return a.status === 'strength' ? `힘 +${a.n ?? 1}` : `${STATUS_NAME[a.status] ?? '강화'} ${a.n ?? 1}`;
    const h = flat.find((e) => e.op === 'heal');
    return h ? `회복 ${h.n ?? 0}` : '강화';
  }
  return '?';
}

// 열기 상승이 실제로 들어갈 값(changeHeat 와 같은 산식: noHeat 면 0, heatCap·HEAT_MAX 로 막힌다) — 달아오름 예고(DIFF1)
function projectHeat(s, K, heat, n) {
  if (n <= 0 || s.modifiers.noHeat) return heat;
  return Math.max(heat, capHeat(s, K, addHeat(heat, n, K)));
}

// 적이 행동하기 전에 일어나는 변화를 예고에 미리 넣는다(FX28): 정산 때 플레이어 약화·취약 1 감소 · 앞선 적의 취약 부여·아군 힘 ·
// 같은 행동 안에서 앞 효과(취약 부여 → 피해)의 영향. 실행 경로(opDamage/opBlock)와 같은 산식(attackDamage·blockGain)만 쓴다.
function projectIntent(env, s, e, opts) {
  const proj = { vuln: stat(s.player, 'vulnerable'), str: stat(e, 'strength'), weak: stat(e, 'weak'), heat: s.player.heat };
  if (opts.decay !== false && proj.vuln > 0) proj.vuln -= 1;
  const idx = s.enemies.indexOf(e);
  for (const p of s.enemies.slice(0, Math.max(0, idx))) {
    if (!p.alive || !p.intent || p.spawnedTurn === s.turn) continue;
    const pm = env.content.getEnemy(p.id).moves[p.intent.move];
    if (!pm || pm.hidden) continue;
    const pctx = enemyCtx(p, { kind: 'enemy', id: p.id, inst: null });
    for (const ef of flatEffects(env, pm.effects ?? [], pctx)) {
      if (ef.op === 'heat') { proj.heat = projectHeat(s, env.content.constants, proj.heat, computeAmount(ef, getVarOf(env, pctx)).n); continue; }
      if (ef.op !== 'apply') continue;
      const n = computeAmount(ef, getVarOf(env, pctx)).n;
      const tg = ef.target ?? 'player';
      if (tg === 'player' && ef.status === 'vulnerable' && n > 0) proj.vuln += n;
      if (tg === 'allAllies' && ef.status === 'strength') proj.str += n;
    }
  }
  return proj;
}

// phaseSkip: 이 적은 이번 턴 행동을 건너뛴다(FX28) — 예고된 행동은 다음 턴에 실행된다.
function intentViewOf(content, s, e, opts = {}) {
  const v = intentViewBase(content, s, e, opts);
  return e.phaseSkip ? { ...v, phaseSkip: true } : v;
}

function intentViewBase(content, s, e, opts = {}) {
  const def = content.getEnemy(e.id);
  const mv = e.intent ? def.moves[e.intent.move] : null;
  if (!mv) return UNKNOWN_VIEW();
  const env = { s, content, K: content.constants };
  const ctx = enemyCtx(e, { kind: 'enemy', id: e.id, inst: null });
  const flat = flatEffects(env, mv.effects ?? [], ctx);
  const cls = classifyEffects(flat);
  if (mv.hidden) {
    const real = cls.icon === 'hinder' || cls.secondary === 'hinder';
    return { icon: 'unknown', secondary: s.modifiers.hinderReveal && real ? 'hinder' : null, damage: null, times: null, total: null, hidden: true, label: '?', parts: [] };
  }
  const proj = projectIntent(env, s, e, opts);
  const final = new Map();
  const gains = new Map(); // 달아오름: 효과 → 실제로 오를 열기(상한·noHeat 반영)
  let first = null;
  let firstTimes = null;
  let total = 0;
  for (const ef of flat) {
    const amt = computeAmount(ef, getVarOf(env, ctx));
    if (ef.op === 'apply') {
      const toSelf = ['self', 'allAllies', 'owner'].includes(ef.target ?? 'player');
      if (toSelf && ef.status === 'strength') proj.str += amt.n;
      if (toSelf && ef.status === 'weak') proj.weak += amt.n;
      if (!toSelf && ef.status === 'vulnerable' && amt.n > 0) proj.vuln += amt.n;
    } else if (ef.op === 'heat') {
      const nh = projectHeat(s, env.K, proj.heat, amt.n);
      gains.set(ef, nh - proj.heat);
      proj.heat = nh;
    } else if (ef.op === 'block') {
      final.set(ef, blockGain(amt.n, { weak: proj.weak }));
    } else if (ef.op === 'damage' && (ef.target ?? 'player') === 'player') {
      const base = scaleEnemyDamage(env, def, amt.n);
      const d = ef.nonAttack ? base : attackDamage(base, {
        strength: proj.str, weak: proj.weak, vulnerable: proj.vuln, flat: s.modifiers.damageTakenFlat, toPlayer: true,
      });
      final.set(ef, d);
      if (first === null) { first = d; firstTimes = amt.times; }
      total += d * amt.times;
    }
  }
  return {
    icon: cls.icon, secondary: cls.secondary, damage: first, times: firstTimes, total: first === null ? null : total, hidden: false,
    label: clip(intentLabel(cls.icon, flat, first, firstTimes, final)),
    parts: intentParts(flat, (ef) => (final.has(ef) ? final.get(ef) : computeAmount(ef, getVarOf(env, ctx)).n), first, firstTimes, total, gains),
  };
}

/**
 * 의도의 모든 구성요소(FX24-5): 칩이 한 줄에 아이콘+숫자로 전부 보여 주도록 행동 효과를 한 목록으로 낸다.
 * kind: attack(피해 n×times) · defend · buff(자신·아군 상태) · debuff(플레이어 상태) · heal · summon · curse(저주 코인). 같은 종류·상태는 합산한다.
 */
function intentParts(flat, amountOf, first, firstTimes, total, gains = new Map()) {
  const parts = [];
  const add = (kind, status, n, extra = {}) => {
    const hit = parts.find((p) => p.kind === kind && p.status === status && kind !== 'attack');
    if (hit) hit.n += n; else parts.push({ kind, status, n, ...extra });
  };
  let attackDone = false;
  for (const ef of flat) {
    const t = ef.target ?? 'player';
    const toSelf = t === 'self' || t === 'allAllies' || t === 'owner';
    switch (ef.op) {
      case 'damage':
        if (t === 'player' && !attackDone) { attackDone = true; parts.push({ kind: 'attack', status: null, n: first, times: firstTimes, total }); }
        break;
      case 'block': add('defend', null, amountOf(ef)); break;
      case 'heal': if (toSelf) add('heal', null, amountOf(ef)); break;
      case 'summon': add('summon', null, ef.n ?? 1); break;
      case 'addCoin': if (ef.coin === 'randomCurse' || String(ef.coin).startsWith('CUR_')) add('curse', null, ef.n ?? 1); break;
      case 'heat': {
        const n = amountOf(ef);
        if (n <= 0) break;
        const hit = parts.find((p) => p.kind === 'heat'); // n = 적힌 수치, gain = 실제로 오를 열기(상한·noHeat 반영)
        if (hit) { hit.n += n; hit.gain += gains.get(ef) ?? 0; } else parts.push({ kind: 'heat', status: null, n, gain: gains.get(ef) ?? 0 });
        break;
      }
      case 'apply': add(toSelf ? 'buff' : 'debuff', ef.status, amountOf(ef)); break;
      default: break;
    }
  }
  const RANK = { attack: 0, defend: 1, summon: 2, curse: 3, heat: 3, debuff: 4, buff: 5, heal: 6 };
  return parts.sort((a, b) => RANK[a.kind] - RANK[b.kind]); // 피해가 맨 앞 — 읽는 순서가 고정된다
}

// ── 단계 전환 ───────────────────────────────────────────

function phasedOf(ai) {
  if (ai.type === 'phased') return ai;
  if (ai.type === 'reactive') return phasedOf(ai.fallback);
  return null;
}

function checkPhases(env) {
  const { s, content } = env;
  for (const e of [...s.enemies]) {
    if (!e.alive) continue;
    const def = content.getEnemy(e.id);
    const ph = phasedOf(def.ai);
    if (!ph) continue;
    if (e.phaseSkip) continue; // 전환 턴이 끝나기 전에는 다음 단계로 못 간다 — 연속 전환은 턴마다 하나씩(FX28)
    const r = advancePhase(def.ai, e.aiState, enemyPredicate(env, e), 1);
    if (r.entered.length === 0) continue;
    e.aiState = r.aiState;
    for (const idx of r.entered) {
      const pd = ph.phases[idx];
      emit(env, { t: 'phase', instId: e.instId, phase: idx, phaseId: pd.id });
      if (e.id === 'BOSS_the_house' && s.enemyScale.sealRelic && idx >= 2) sealRelic(env);
      if (pd.onEnter) runEffects(env, pd.onEnter, enemyCtx(e, { kind: 'phase', id: e.id, inst: null }));
      if (checkOutcome(env) || !e.alive) break;
    }
    if (env.over) return;
    if (e.alive) {
      // FX28: 전환한 턴에는 그 턴 행동을 건너뛴다. 새 단계의 첫 행동은 바로 예고하되 다음 턴부터 실행된다.
      e.phaseSkip = true;
      pickIntent(env, e, 'phase');
    }
  }
}

function sealRelic(env) {
  const { s, content } = env;
  for (let i = s.relics.length - 1; i >= 0; i--) {
    const id = s.relics[i];
    if (content.getRelic(id).kind !== 'starter' && !s.sealed.includes(id)) {
      s.sealed.push(id);
      emit(env, { t: 'relicSealed', id });
      return;
    }
  }
}

// ═════════════════════════ 토스 ═════════════════════════

function tossCheck(content, s, inst) {
  if (!s.hand.some((c) => c.inst === inst)) return { ok: false, reason: 'noCoin' };
  if (s.table.length >= content.constants.TABLE_MAX + s.modifiers.tableMax) return { ok: false, reason: 'tableFull' };
  return { ok: true, reason: null };
}

function tossChances(env, c) {
  const { s, K } = env;
  const v = coinViewOf(env.content, s, c);
  const st = s.player.statuses;
  const pH = headsChance({ heads: v.heads, merged: c.merged }, { blessed: st.blessed ?? 0, jinx: st.jinx ?? 0, headsBonus: s.modifiers.headsBonus }, K);
  const pJ = jackpotChance({ jackpot: v.jackpot, merged: c.merged }, { jackpotBonus: s.modifiers.jackpotBonus }, K);
  return { pH, pJ, view: v };
}

// 토스 절차 1~5 단계(REDESIGN §4.4): 면 결정 → 열기 가산 → 연속 → 즉시 효과. 선택 대기가 끼면 여기서 멈춘다.
function actToss(env, action, auto = false, opt = {}) {
  const { s, K } = env;
  const p = s.player;
  const handIdx = s.hand.findIndex((c) => c.inst === action.inst);
  const coin = s.hand[handIdx];
  const { pH, pJ, view: v } = tossChances(env, coin);
  const target = action.target ?? firstAlive(s)?.instId ?? null;
  const roll = rollFace({ pH, pJ }, env.rngs.toss);
  const face = roll.face;
  const heatBefore = p.heat;
  const curseDef = v.rarity === 'curse' ? v.curse : null;
  const faceHeat = face === 'J' ? 0 : curseDef ? Math.max(0, v.faces[face].heat + s.modifiers.curseHeat) : v.faces[face].heat;
  const heatAdded = face === 'J' || s.modifiers.noHeat ? 0 : Math.max(heatBefore, capHeat(s, K, addHeat(heatBefore, faceHeat, K))) - heatBefore;

  s.hand.splice(handIdx, 1);
  s.counters.order += 1;
  const entry = { ...pileCoin(coin), face, heatAdded, bonus: 0, order: s.counters.order, target };
  s.table.push(entry);
  p.heat = heatBefore + heatAdded;

  s.stats.tosses += 1;
  s.turnStats.tosses += 1;
  const key = face === 'H' ? 'heads' : face === 'T' ? 'tails' : 'jackpots';
  s.stats[key] += 1;
  s.turnStats[key] += 1;
  const sa = tossStreakAt(s.table.map((c) => c.face), s.table.length - 1);
  s.stats.maxStreak = Math.max(s.stats.maxStreak, sa);

  emit(env, {
    t: 'toss', inst: entry.inst, id: entry.id, handIndex: handIdx, tableIndex: s.table.length - 1, order: entry.order, target, face, pH, pJ,
    r1: roll.r1, r2: roll.r2, heatBefore, heatAdded, heatAfter: p.heat, streakAt: sa, bonus: entry.bonus, ...(auto ? { auto: true, timing: opt.timing ?? curseDef?.timing ?? null } : {}),
  });
  if (heatAdded !== 0) emit(env, { t: 'heat', value: p.heat, delta: heatAdded, cause: 'face' });
  if (face === 'J') emit(env, { t: 'jackpot', inst: entry.inst, id: entry.id });
  if (sa >= 2) emit(env, { t: 'streak', inst: entry.inst, streakAt: sa });

  const frame = { k: 'toss', inst: entry.inst, face, tags: v.tags, streakAt: sa };
  if (curseDef) frame.curse = { id: entry.id, timing: curseDef.timing, mode: curseDef.mode, auto };
  if (opt.noBust) frame.noBust = true;
  env.active.push(frame);
  runCoinInstant(env, entry, opt.allowChoice ?? true);
  if (s.pending !== null || env.over) return;
  env.active.pop();
  runTossRest(env, frame);
}

// ── 저주 자동 발동(CURSE_V2 §1) ─────────────────────────────────────────
// 시점 4종: firstToss(첫 토스 뒤) · cashoutEnd(정산 끝) · onBust(터질 때) · endTurnHeld(손에 남으면).
// 한 턴 자동 발동 합계는 K.CURSE_AUTO_CAP. 같은 순간엔 손 앞쪽부터. 선택 대기는 저주 효과에 없다(로더 CURSE_CHOOSE).
const curseDefOf = (content, c) => {
  const d = content.getCoin(c.id);
  return d.rarity === 'curse' ? d.curse : null;
};
const curseHand = (env, timing) => env.s.hand.filter((c) => curseDefOf(env.content, c)?.timing === timing);

// 상한에 걸렸으면 true(턴당 한 번 curseCapped). remaining = 이 시점에서 손에 남은 후보 수.
function curseCapBlocked(env, remaining) {
  const { s, K } = env;
  if ((s.turnStats.curseAuto ?? 0) < K.CURSE_AUTO_CAP) return false;
  if (!s.turnStats.curseCapped) {
    s.turnStats.curseCapped = 1;
    emit(env, { t: 'curseCapped', turn: s.turn, remaining });
  }
  return true;
}

function autoTossCurse(env, c, timing, o = {}) {
  env.s.turnStats.curseAuto = (env.s.turnStats.curseAuto ?? 0) + 1;
  actToss(env, { inst: c.inst }, true, { timing, noBust: o.noBust ?? false, allowChoice: o.allowChoice ?? false });
}

// 고정형(또는 endTurnHeld 의 "남기면" 효과): 손에서 빠져 효과를 실행하고 버린 더미(임시는 소멸)로 간다.
function runCurseFixed(env, c, def, timing, held) {
  const { s } = env;
  env.s.turnStats.curseAuto = (s.turnStats.curseAuto ?? 0) + 1;
  removeFrom(s.hand, c.inst);
  if (c.temp) emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'hand', to: 'gone', reason: 'curseFixed' });
  else {
    s.discardPile.push(pileCoin(c));
    emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'hand', to: 'discard', reason: 'curseFixed' });
  }
  runEffects(env, def.effects ?? [], playerCtx({ kind: 'curse', id: c.id, inst: c.inst }));
  drain(env);
  if (env.over) return;
  s.stats.cursesFired += 1;
  if (held) s.stats.cursesHeld += 1;
  const info = { inst: c.inst, id: c.id, timing, mode: def.mode, auto: true };
  emit(env, { t: 'curseFired', ...info });
  fire(env, 'curseFired', info);
  drain(env);
}

// 첫 토스 뒤(FX22): 판에 코인이 있을 때 손의 firstToss 저주를 손 앞쪽부터 던진다(고정형은 판과 무관).
// 판이 비면 기다린다. 단 손에 저주가 아닌 코인이 하나도 없으면 소프트락 방지로 빈 판에도 던진다.
function flushCurses(env) {
  const { s, content } = env;
  while (!env.over && s.pending === null && s.phase === 'toss') {
    const cands = curseHand(env, 'firstToss');
    if (cands.length === 0) return;
    if (s.table.length === 0 && s.hand.some((h) => content.getCoin(h.id).rarity !== 'curse')) return;
    const c = cands.find((x) => curseDefOf(content, x).mode === 'fixed' || tossCheck(content, s, x.inst).ok);
    if (!c) return;
    if (curseCapBlocked(env, cands.length)) return;
    const def = curseDefOf(content, c);
    if (def.mode === 'fixed') runCurseFixed(env, c, def, 'firstToss', false);
    else autoTossCurse(env, c, 'firstToss', { allowChoice: true });
    drain(env);
    checkOutcome(env);
  }
}

// 정산 끝: 판 정리·cashoutEnd 뒤, 턴 종료 앞. 토스형은 터짐 판정 없이 빈 판에 던진 뒤 한꺼번에 정리한다.
function fireCashoutEndCurses(env) {
  const { s, content } = env;
  while (!env.over) {
    const cands = curseHand(env, 'cashoutEnd');
    if (cands.length === 0) break;
    if (curseCapBlocked(env, cands.length)) break;
    const c = cands[0];
    const def = curseDefOf(content, c);
    if (def.mode === 'fixed') runCurseFixed(env, c, def, 'cashoutEnd', false);
    else {
      if (!tossCheck(content, s, c.inst).ok) break;
      autoTossCurse(env, c, 'cashoutEnd', { noBust: true });
      drain(env);
    }
    checkOutcome(env);
  }
  if (!env.over && s.table.length > 0) clearTable(env, 'curseEnd');
}

// 터질 때: 실제 터짐(취소 아님)이 끝나 판·열기가 비워진 직후. 토스형은 일반 토스 1~8 단계라 연쇄 터짐이 가능하다.
function fireBustCurses(env) {
  const { s, content } = env;
  while (!env.over && s.pending === null) {
    const cands = curseHand(env, 'onBust');
    if (cands.length === 0) return;
    if (curseCapBlocked(env, cands.length)) return;
    const c = cands[0];
    const def = curseDefOf(content, c);
    if (def.mode === 'fixed') runCurseFixed(env, c, def, 'onBust', false);
    else {
      if (!tossCheck(content, s, c.inst).ok) return;
      autoTossCurse(env, c, 'onBust');
      drain(env);
    }
    checkOutcome(env);
  }
}

// 손에 남으면: 턴 종료 트리거 뒤 손 버림 앞. 남은 endTurnHeld 저주의 curse.effects 를 손 앞쪽부터 실행한다.
function fireHeldCurses(env) {
  const { content } = env;
  while (!env.over) {
    const cands = curseHand(env, 'endTurnHeld');
    if (cands.length === 0) return;
    if (curseCapBlocked(env, cands.length)) return;
    runCurseFixed(env, cands[0], curseDefOf(content, cands[0]), 'endTurnHeld', true);
    checkOutcome(env);
  }
}

// 토스 절차 6~8 단계: 트리거 → 터짐 판정 → 터짐 절차
function runTossRest(env, fr) {
  const { s, K } = env;
  drain(env);
  if (env.over || s.pending !== null) return;
  fire(env, 'tossed', { face: fr.face, tags: fr.tags, inst: fr.inst, streakAt: fr.streakAt });
  drain(env);
  if (env.over || s.pending !== null) return;
  if (fr.curse) {
    s.stats.cursesFired += 1;
    const info = { inst: fr.inst, id: fr.curse.id, timing: fr.curse.timing, mode: fr.curse.mode, face: fr.face, auto: fr.curse.auto };
    emit(env, { t: 'curseFired', ...info });
    fire(env, 'curseFired', info);
    drain(env);
    if (env.over || s.pending !== null) return;
  }
  if (fr.streakAt >= 2) {
    fire(env, 'streak', { streakAt: fr.streakAt, inst: fr.inst, tags: fr.tags });
    drain(env);
  }
  if (fr.face === 'J') {
    fire(env, 'jackpot', { inst: fr.inst, tags: fr.tags });
    fire(env, 'playerJackpot', {});
    drain(env);
  }
  if (env.over || s.pending !== null) return;
  if (fr.face === 'J' || fr.noBust) return;
  const p = s.player;
  const safeHeat = s.modifiers.safeHeat;
  const pBust = bustChance(p.heat, safeHeat, K);
  if (pBust <= 0) return;
  const r = rollBust(pBust, env.rngs.bust);
  s.stats.bustChecks += 1;
  s.stats.bustOdds += pBust;
  emit(env, { t: 'bustCheck', inst: fr.inst, heat: p.heat, safeHeat, pBust, r: r.r, bust: r.bust });
  if (r.bust) bustProcedure(env, fr.inst);
}

function clearTable(env, reason) {
  const { s } = env;
  const list = s.table;
  s.table = [];
  for (const c of list) {
    const v = coinViewOf(env.content, s, c);
    if (c.temp) emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'table', to: 'gone', reason });
    else if (v.vanish) {
      s.vanishPile.push(pileCoin(c));
      emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'table', to: 'vanish', reason });
    } else {
      s.discardPile.push(pileCoin(c));
      emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'table', to: 'discard', reason });
    }
  }
}

// 터짐 절차(순서 고정, §7.7)
function bustProcedure(env, inst) {
  const { s } = env;
  const m = s.modifiers;
  env.bustFlags = { cancel: false, keep: false, by: null };
  fire(env, 'beforeBust', {});
  drain(env);
  const flags = env.bustFlags;
  env.bustFlags = null;
  if (env.over) return;
  if (flags.cancel) {
    emit(env, { t: 'bustCancelled', by: flags.by ?? '' });
    return;
  }
  if (flags.keep) {
    settleTable(env, true);
    if (env.over) return;
  }
  const insts = s.table.map((c) => c.inst);
  const lost = insts.length;
  const selfDamage = bustSelfDamage(lost, m.bustDamagePct, env.K);
  emit(env, { t: 'bust', inst, lost, insts, selfDamage, kept: flags.keep });
  clearTable(env, 'bust');
  if (selfDamage > 0) {
    hurt(env, 'player', selfDamage, 'bust', { src: 'player', ignoreBlock: true });
    if (checkOutcome(env)) return;
  }
  changeHeat(env, 0 - s.player.heat, 'bust');
  s.stats.busts += 1;
  s.turnStats.busts += 1;
  fire(env, 'afterBust', {});
  fire(env, 'playerBust', {});
  drain(env);
  if (env.over || s.pending !== null) return;
  fireBustCurses(env);
}

// ═════════════════════════ 정산·턴 ═════════════════════════

function targetFor(env, c) {
  const t = c.target ? ent(env.s, c.target) : null;
  if (t && t.alive) return t.instId;
  return firstAlive(env.s)?.instId ?? null;
}

function payoutBonus(s, c) {
  const m = s.modifiers;
  return c.bonus + m.payoutBonus + (c.face === 'H' ? m.headsPayoutBonus : c.face === 'T' ? m.tailsBonus : 0);
}

function settleTable(env, half) {
  const { s, K } = env;
  const mult = multPct(s.player.heat, s.modifiers.multBonus, K);
  for (const inst of s.table.map((c) => c.inst)) {
    if (env.over) return;
    const c = tableCoin(s, inst);
    if (!c) continue;
    emit(env, { t: 'payout', inst: c.inst, id: c.id, face: c.face, mult, half });
    const lists = faceLists(env, c);
    if (lists.payout.length > 0) {
      const ctx = coinCtx(env, c, 'P', { bonusLeft: payoutBonus(s, c), half, mult });
      ctx.target = targetFor(env, c);
      runEffects(env, lists.payout, ctx);
    }
    drain(env);
  }
}

function actCashout(env) {
  const { s, K } = env;
  const p = s.player;
  const m = s.modifiers;
  env.viewSigs = new Map(aliveEnemies(s).filter((e) => e.intent).map((e) => [e.instId, JSON.stringify(intentViewOf(env.content, s, e))]));
  if (s.table.length > 0) {
    emit(env, { t: 'cashoutStart', heat: p.heat, mult: multPct(p.heat, m.multBonus, K), coins: s.table.length });
    fire(env, 'beforeCashout', {});
    drain(env);
    if (env.over) return;
    s.stats.cashouts += 1;
    s.stats.maxHeat = Math.max(s.stats.maxHeat, p.heat);
    settleTable(env, false);
    if (env.over) return;
    fire(env, 'afterCashout', {});
    fire(env, 'playerCashout', {});
    drain(env);
    if (env.over) return;
    if (s.table.length >= 5 && s.table.every((c) => c.face === 'H')) s.stats.allHeads5 += 1;
    if (s.table.length >= 5 && s.table.every((c) => c.face === 'T')) s.stats.allTails5 += 1;
    clearTable(env, 'cashout');
    emit(env, { t: 'cashoutEnd', heat: p.heat, mult: multPct(p.heat, m.multBonus, K) });
    fireCashoutEndCurses(env);
    if (env.over) return;
  }
  endPlayerTurn(env);
  if (env.over) return;
  refreshIntents(env);
  enemyTurn(env);
  if (env.over) return;
  startPlayerTurn(env);
}

function endPlayerTurn(env) {
  const { s } = env;
  const p = s.player;
  emit(env, { t: 'turnEnd', side: 'player', turn: s.turn });
  fire(env, 'turnEnd', {});
  drain(env);
  if (env.over) return;
  fireHeldCurses(env);
  if (env.over) return;
  for (const c of [...s.hand]) {
    removeFrom(s.hand, c.inst);
    s.discardPile.push(c);
    emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'hand', to: 'discard', reason: 'endTurn' });
  }
  for (const k of PLAYER_DECAY) if (stat(p, k) > 0) addStatus(env, 'player', k, -1);
  s.lastTurn = { ...s.turnStats };
  reactReeval(env);
}

function reactReeval(env) {
  const { s, content } = env;
  for (const e of aliveEnemies(s)) {
    const ai = content.getEnemy(e.id).ai;
    if (ai.type !== 'reactive') continue;
    const pred = enemyPredicate(env, e);
    const rule = ai.rules.find((r) => pred(r.when));
    if (rule && e.intent?.move !== rule.move) {
      e.intent = { move: rule.move };
      emit(env, { t: 'intent', instId: e.instId, move: rule.move, view: intentViewOf(content, s, e, { decay: false }), reason: 'react' });
    }
  }
}

// FX28: 정산·턴 종료 처리(죽음 트리거로 생긴 힘 등) 뒤 적이 실제로 행동하기 직전의 예고 — 달라진 칸만 다시 알린다.
function refreshIntents(env) {
  const { s, content } = env;
  for (const e of aliveEnemies(s)) {
    if (!e.intent) continue;
    const view = intentViewOf(content, s, e, { decay: false });
    if (env.viewSigs && env.viewSigs.get(e.instId) === JSON.stringify(view)) continue;
    emit(env, { t: 'intent', instId: e.instId, move: e.intent.move, view, reason: 'settle' });
  }
}

function enemyTurn(env) {
  const { s, content } = env;
  s.phase = 'enemy';
  const order = s.enemies.filter((e) => e.alive && e.spawnedTurn !== s.turn).map((e) => e.instId);
  for (const id of order) {
    const e = ent(s, id);
    if (!e || !e.alive) continue;
    emit(env, { t: 'turnStart', side: 'enemy', turn: s.turn, instId: id });
    if (e.block > 0) {
      emit(env, { t: 'blockReset', target: id, from: e.block, to: 0 });
      e.block = 0;
    }
    const melt = stat(e, 'melt');
    if (melt > 0) {
      hurt(env, id, melt, 'melt', { src: id, ignoreBlock: true });
      if (checkOutcome(env)) return;
      if (!e.alive) continue;
      addStatus(env, id, 'melt', -1);
      checkPhases(env);
      if (checkOutcome(env)) return;
    }
    fire(env, 'turnStart', { enemy: id });
    drain(env);
    if (env.over) return;
    if (!e.alive) continue;
    let keepIntent = false;
    if (e.phaseSkip) {
      // FX28: 전환한 턴 — 행동은 건너뛰고, 이미 예고된 새 단계 행동이 다음 턴에 실행된다.
      emit(env, { t: 'phaseSkip', instId: id, move: e.intent ? e.intent.move : null });
      keepIntent = true;
    } else if (e.intent) {
      const mv = content.getEnemy(e.id).moves[e.intent.move];
      emit(env, { t: 'enemyMove', instId: id, move: e.intent.move, name: mv.name });
      runEffects(env, mv.effects ?? [], enemyCtx(e, { kind: 'enemy', id: e.id, inst: null }));
      drain(env);
      if (e.phaseSkip) keepIntent = true; // 행동 도중 전환 — 이미 행동했으니 건너뛸 것은 없고 새 패턴은 다음 턴부터
    }
    if (env.over) return;
    if (!e.alive) continue;
    fire(env, 'turnEnd', { enemy: id });
    drain(env);
    if (env.over) return;
    if (!e.alive) continue;
    for (const k of ENEMY_DECAY) if (stat(e, k) > 0) addStatus(env, id, k, -1);
    if (keepIntent) {
      delete e.phaseSkip;
      emit(env, { t: 'intent', instId: id, move: e.intent ? e.intent.move : null, view: intentViewOf(content, s, e), reason: 'phaseDone' });
    } else pickIntent(env, e, 'next');
  }
  emit(env, { t: 'turnEnd', side: 'enemy', turn: s.turn });
}

function startPlayerTurn(env) {
  const { s, K } = env;
  const p = s.player;
  const m = s.modifiers;
  s.turn += 1;
  s.phase = 'toss';
  emit(env, { t: 'turnStart', side: 'player', turn: s.turn, instId: null });
  s.table = [];
  s.turnStats = zeroTurn();
  delete s.x.trigTurn;
  // 2. 열기 3 감소(RULE1) + 불씨(턴 1 은 불씨만 — 열기 0 에서 시작하므로 같은 식). noHeat 면 항상 0.
  const nh = m.noHeat ? 0 : capHeat(s, K, carryHeat(s.turn === 1 ? 0 : p.heat, stat(p, 'ember'), K));
  if (nh !== p.heat) {
    const d = nh - p.heat;
    p.heat = nh;
    emit(env, { t: 'heat', value: nh, delta: d, cause: 'carry' });
  }
  // 3. 방어
  const nb = Math.floor((p.block * clamp(m.keepBlockPct, 0, 100)) / 100);
  if (nb !== p.block) {
    emit(env, { t: 'blockReset', target: 'player', from: p.block, to: nb });
    p.block = nb;
  }
  // 4. 용해 틱
  const melt = stat(p, 'melt');
  if (melt > 0) {
    hurt(env, 'player', melt, 'melt', { src: 'player', ignoreBlock: true });
    if (checkOutcome(env)) return;
    addStatus(env, 'player', 'melt', -1);
  }
  checkPhases(env); // FX28: 밀려 있던 연속 전환은 한 턴에 하나씩
  if (checkOutcome(env)) return;
  // 5. turnStart 트리거 → 6. 손 보충
  fire(env, 'turnStart', {});
  drain(env);
  if (env.over) return;
  drawCards(env, Math.max(0, K.HAND_SIZE + m.drawPerTurn + (s.turn === 1 ? m.firstTurnDraw : 0)));
  ensureAttackInHand(env);
  drain(env);
  if (env.over) return;
  flushCurses(env);
  if (env.over) return;
  s.rewind = null;
  if (s.relics.some((id) => (env.content.getRelic(id).manual?.effects ?? []).some((e) => e.op === 'rewindTurn'))) s.rewind = structuredClone(s);
}

// ═════════════════════════ 행동 ═════════════════════════

function actUseItem(env, action) {
  const { s, content } = env;
  const id = s.items[action.slot];
  emit(env, { t: 'itemUsed', slot: action.slot, id });
  s.items[action.slot] = null;
  env.active.push({ k: 'drain' });
  runEffects(env, content.getItem(id).effects ?? [], playerCtx({ kind: 'item', id, inst: null }, { target: action.target ?? null, allowChoice: true }));
  if (s.pending !== null || env.over) return;
  env.active.pop();
  drain(env);
}

function actUseRelic(env, action) {
  const { s, content } = env;
  const id = action.relicId;
  s.relicUses[id] = (s.relicUses[id] ?? 0) + 1;
  emit(env, { t: 'relicUsed', id, uses: s.relicUses[id] });
  env.active.push({ k: 'drain' });
  runEffects(env, content.getRelic(id).manual.effects ?? [], playerCtx({ kind: 'manual', id, inst: null }, { allowChoice: true }));
  if (s.pending !== null || env.over) return;
  env.active.pop();
  drain(env);
}

function actChoose(env, action) {
  const { s } = env;
  const pend = s.pending;
  const skipped = action.skip === true;
  const inst = skipped ? null : pend.options[action.index];
  emit(env, skipped ? { t: 'choiceSkipped', kind: pend.kind } : { t: 'choiceMade', kind: pend.kind, inst });
  s.pending = null;
  const frames = s.queue;
  s.queue = [];
  const tq = frames[0] && frames[0].k === 'tq' ? frames.shift() : { items: [] };
  env.trigQ = tq.items;
  env.active = frames;
  if (skipped) {
    // 건너뛰기: 선택 효과를 취소(남은 선택 횟수도 포기)하고 나머지 효과를 이어 간다.
  } else if (pend.kind === 'flip') {
    const c = tableCoin(s, inst);
    env.chainDepth = (pend.chain ?? 0) + 1;
    if (c) flipCoin(env, c, true);
  } else {
    applyVanish(env, inst, pend.from ?? 'hand');
    const left = pend.remaining - 1;
    if (left > 0) {
      const rest = pend.options.filter((i) => i !== inst);
      const ctx = playerCtx(pend.source, { allowChoice: true });
      const sel = selectCoins(env, pend.kind, rest, left, ctx, 'choose', pend.from);
      if (sel !== null) for (const i of sel) applyVanish(env, i, pend.from ?? 'hand');
    }
  }
  if (s.pending === null) afterOp(env);
  resume(env);
}

function resume(env) {
  while (env.active.length > 0 && !env.over && env.s.pending === null) {
    const act = env.active[env.active.length - 1];
    if (act.k === 'fx') {
      runAct(env, act);
      if (env.s.pending !== null || env.over) return;
      env.active.pop();
    } else if (act.k === 'toss') {
      env.active.pop();
      runTossRest(env, act);
    } else if (act.k === 'drain') {
      env.active.pop();
      drain(env);
    } else env.active.pop();
  }
  if (!env.over && env.s.pending === null) drain(env);
}

// ═════════════════════════ 종료·결과 ═════════════════════════

function buildResult(s) {
  const victory = s.outcome === 'victory';
  return {
    outcome: s.outcome, kind: s.kind, hp: s.player.hp, maxHp: s.player.maxHp, turns: s.turn, goldDelta: s.goldDelta,
    items: [...s.items], pouchAdds: structuredClone(s.pouchAdds), killed: structuredClone(s.stats.killed), stats: structuredClone(s.stats),
    rng: { ...s.rng }, oneTurnBoss: s.kind === 'boss' && victory && s.turn === 1,
    fullHpBoss: s.kind === 'boss' && victory && s.player.hp === s.player.maxHp,
  };
}

function finalizeOver(env) {
  const { s } = env;
  s.phase = 'over';
  s.pending = null;
  s.queue = [];
  env.trigQ.length = 0;
  env.active.length = 0;
  if (s.outcome === 'victory') {
    env.over = false;
    fire(env, 'combatEnd', {});
    drain(env);
    env.over = true;
    env.trigQ.length = 0;
    const drop = (list) => list.filter((c) => !c.temp);
    s.discardPile = drop([...s.discardPile, ...s.table]);
    s.table = [];
    s.hand = drop(s.hand);
    s.drawPile = drop(s.drawPile);
    s.vanishPile = drop(s.vanishPile);
    s.player.statuses = {};
    s.player.block = 0;
    s.player.heat = 0;
  }
  writeRng(env);
  s.result = buildResult(s);
  emit(env, { t: s.outcome === 'victory' ? 'victory' : 'defeat', turn: s.turn });
}

function conclude(env) {
  const { s } = env;
  if (!env.over && s.pending === null) drain(env);
  checkOutcome(env);
  flushCurses(env);
  if (env.over) {
    finalizeOver(env);
  } else {
    writeRng(env);
    s.queue = s.pending !== null ? structuredClone([{ k: 'tq', items: env.trigQ }, ...env.active]) : [];
  }
  return { state: s, events: env.events };
}

// ═════════════════════════ 생성 ═════════════════════════

export function createBattle(content, setup) {
  if (!setup || typeof setup !== 'object') throw fail('BAD_ARG', 'setup 필요');
  const K = content.constants;
  let rng;
  if (setup.rng) rng = { toss: setup.rng.toss, bust: setup.rng.bust, combat: setup.rng.combat };
  else if (setup.seed !== undefined && setup.seed !== null) rng = { toss: deriveSeed(setup.seed, 'toss'), bust: deriveSeed(setup.seed, 'bust'), combat: deriveSeed(setup.seed, 'combat') };
  else throw fail('BAD_ARG', 'seed 또는 rng 필요');
  const speciesId = setup.speciesId ?? null;
  if (speciesId !== null) content.getSpecies(speciesId);
  const relics = [...(setup.relics ?? [])];
  for (const id of relics) content.getRelic(id);
  let modifiers = setup.modifiers ? { ...MODIFIER_DEFAULTS, ...setup.modifiers } : content.modifiersFor({ speciesId, relics });
  if ((setup.extraModifiers ?? []).length > 0) modifiers = content.aggregateModifiers([modifiers, ...setup.extraModifiers]);
  modifiers = structuredClone(modifiers);
  const playerStatus = setup.playerStatus ?? {};
  for (const k of Object.keys(playerStatus)) if (!STATUS_KEYS.includes(k)) throw fail('BAD_ARG', `v2 에 없는 상태: ${k}`);

  const pouch = setup.pouch ?? [];
  const seen = new Set();
  for (const c of pouch) {
    if (seen.has(c.inst)) throw fail('BAD_ARG', `주머니 inst 중복: ${c.inst}`);
    seen.add(c.inst);
    content.getCoin(c.id);
  }
  const slots = K.ITEM_SLOTS + modifiers.itemSlots;
  const items = [...(setup.items ?? [])];
  if (items.length > slots) throw fail('BAD_ARG', '소모품 슬롯 초과');
  while (items.length < slots) items.push(null);
  for (const id of items) if (id !== null) content.getItem(id);

  const enemyIds = [];
  for (const id of setup.enemies ?? []) {
    const d = content.getEnemy(id);
    if (d.party) enemyIds.push(...d.party);
    else enemyIds.push(id);
  }
  for (const id of enemyIds) content.getEnemy(id);
  if (enemyIds.length < 1 || enemyIds.length > K.ENEMY_MAX) throw fail('BAD_ARG', '적은 1~3명');

  const maxHp = setup.player?.maxHp ?? (speciesId ? content.getSpecies(speciesId).maxHp : 70);
  const hp = clamp(setup.player?.hp ?? maxHp, 1, maxHp);
  const s = {
    v: BATTLE_VERSION_V2, rulesVersion: RULES_VERSION, kind: setup.kind ?? 'normal', turn: 0, phase: 'toss', outcome: null, rng, speciesId,
    player: { hp, maxHp, block: 0, heat: 0, statuses: {}, jinxShield: modifiers.ignoreFirstJinx, alive: true },
    enemies: [], drawPile: [], hand: [], discardPile: [], vanishPile: [], table: [],
    items, relics, relicUses: {}, sealed: [], modifiers,
    enemyScale: { ...DEFAULT_SCALE, ...(setup.enemyScale ?? {}) }, flags: [...(setup.flags ?? [])],
    pending: null, queue: [], counters: { temp: 0, enemy: enemyIds.length, order: 0 },
    turnStats: zeroTurn(), lastTurn: zeroTurn(),
    stats: {
      tosses: 0, heads: 0, tails: 0, jackpots: 0, busts: 0, bustChecks: 0, bustOdds: 0, maxHeat: 0, maxStreak: 0, cashouts: 0,
      allHeads5: 0, allTails5: 0, cursesFired: 0, cursesHeld: 0, killed: [],
      coinUses: {}, damageDealt: 0, blockGained: 0, maxMult: 0,
    },
    goldDelta: 0, pouchAdds: [], rewind: null, result: null, x: {},
  };
  const env = makeEnv(content, s);
  s.enemies = enemyIds.map((id, i) => makeEnemy(env, id, `e${i}`, i, 0));

  emit(env, {
    t: 'battleStart', kind: s.kind, player: { hp: s.player.hp, maxHp: s.player.maxHp },
    enemies: s.enemies.map((e) => ({ instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp })),
  });
  for (const e of s.enemies) { fire(env, 'combatStart', { enemy: e.instId }); drain(env); }
  for (const [k, v] of Object.entries(playerStatus)) addStatus(env, 'player', k, v);
  if (modifiers.startSpikes > 0) addStatus(env, 'player', 'spikes', modifiers.startSpikes);
  s.drawPile = env.rngs.combat.shuffle(pouch.map((c) => ({ ...pileCoin(c), temp: false })));
  emit(env, { t: 'shuffle', count: s.drawPile.length, initial: true });
  fire(env, 'combatStart', { only: ['relic'] });
  drain(env);
  fire(env, 'combatStart', { only: ['species'] });
  drain(env);
  if (!checkOutcome(env)) {
    for (const e of s.enemies) if (e.alive) pickIntent(env, e, 'init');
    checkPhases(env);
    startPlayerTurn(env);
  }
  return conclude(env);
}

// ═════════════════════════ dispatch ═════════════════════════

function reject(state, action, reason) {
  return { state, events: [{ t: 'rejected', action: action && typeof action.type === 'string' ? action.type : null, code: 'BAD_ACTION', reason }] };
}

const validTarget = (s, t) => {
  if (t === undefined || t === null) return true;
  const e = t === 'player' ? null : ent(s, t);
  return Boolean(e && e.alive);
};

function validateAction(content, s, a) {
  if (s.phase === 'over') return 'wrongPhase';
  if (typeof a.type !== 'string' || !ACTION_TYPES.includes(a.type)) return 'unknownAction';
  if (s.pending !== null && a.type !== 'choose') return 'pendingChoice';
  switch (a.type) {
    case 'choose':
      if (s.pending === null) return 'noPending';
      if (a.skip === true) return null;
      if (!Number.isInteger(a.index)) return 'badArg';
      if (a.index < 0 || a.index >= s.pending.options.length) return 'badChoice';
      return null;
    case 'toss': {
      if (typeof a.inst !== 'string' || 'call' in a) return 'badArg';
      if (!s.hand.some((c) => c.inst === a.inst)) return 'noCoin';
      if (!validTarget(s, a.target)) return 'badTarget';
      const chk = canToss(content, s, a.inst);
      return chk.ok ? null : chk.reason;
    }
    case 'useItem': {
      if (!Number.isInteger(a.slot)) return 'badArg';
      if (a.slot < 0 || a.slot >= s.items.length || s.items[a.slot] === null) return 'noItem';
      if (!validTarget(s, a.target)) return 'badTarget';
      return null;
    }
    case 'useRelic': {
      if (typeof a.relicId !== 'string') return 'badArg';
      if (!s.relics.includes(a.relicId) || !content.getRelic(a.relicId).manual) return 'noManual';
      if (s.sealed.includes(a.relicId)) return 'relicSealed';
      if ((s.relicUses[a.relicId] ?? 0) >= content.getRelic(a.relicId).manual.perCombat) return 'relicUsedUp';
      return null;
    }
    default: return null; // cashout
  }
}

export function dispatch(content, state, action) {
  if (!action || typeof action !== 'object') return reject(state, null, 'unknownAction');
  const why = validateAction(content, state, action);
  if (why) return reject(state, action, why);
  const s = structuredClone(state);
  const env = makeEnv(content, s);
  switch (action.type) {
    case 'toss': actToss(env, action); break;
    case 'cashout': actCashout(env); break;
    case 'useItem': actUseItem(env, action); break;
    case 'useRelic': actUseRelic(env, action); break;
    default: actChoose(env, action);
  }
  return conclude(env);
}

// 테스트용 공개 창구: 효과 목록을 상태 사본에 해결한다(API_CONTRACT_V2 §5.6).
export function resolveEffects(content, state, effects, ctx = {}) {
  const s = structuredClone(state);
  const env = makeEnv(content, s);
  const c = {
    subject: ctx.subject ?? 'player', owner: ctx.owner ?? 'player', target: ctx.target ?? firstAlive(s)?.instId ?? null,
    coin: ctx.coin ?? null, source: ctx.source ?? { kind: 'system', id: null, inst: null }, allowChoice: ctx.allowChoice ?? false,
  };
  env.active.push({ k: 'drain' });
  runEffects(env, effects, c);
  if (s.pending === null && !env.over) {
    env.active.pop();
    drain(env);
  }
  const res = conclude(env);
  return { state: res.state, events: res.events, pending: res.state.pending };
}

// ═════════════════════════ 질의 ═════════════════════════

function itemNeedsEnemy(items) {
  const walk = (list) => list.some((e) => (['damage', 'apply'].includes(e.op) && (e.target ?? 'enemy') === 'enemy' && !['blessed', 'jinx', 'ember'].includes(e.status))
    || (e.op === 'if' && (walk(e.then ?? []) || walk(e.else ?? []))) || (e.op === 'repeat' && walk(e.effects ?? [])));
  return walk(items);
}

export function legalActions(content, state) {
  const s = state;
  if (s.phase === 'over') return [];
  if (s.pending !== null) return [...s.pending.options.map((_, index) => ({ type: 'choose', index })), { type: 'choose', skip: true }];
  const out = [];
  const live = aliveEnemies(s);
  const targets = live.length >= 2 ? live.map((e) => e.instId) : [null];
  if (s.table.length < content.constants.TABLE_MAX + s.modifiers.tableMax) {
    for (const c of s.hand) {
      if (isAutoCurseInHand(content, s, c.inst)) continue;
      for (const t of targets) out.push({ type: 'toss', inst: c.inst, ...(t ? { target: t } : {}) });
    }
  }
  s.items.forEach((id, slot) => {
    if (id === null) return;
    if (live.length >= 2 && itemNeedsEnemy(content.getItem(id).effects ?? [])) for (const e of live) out.push({ type: 'useItem', slot, target: e.instId });
    else out.push({ type: 'useItem', slot });
  });
  for (const rid of s.relics) {
    const man = content.getRelic(rid).manual;
    if (man && !s.sealed.includes(rid) && (s.relicUses[rid] ?? 0) < man.perCombat) out.push({ type: 'useRelic', relicId: rid });
  }
  out.push({ type: 'cashout' });
  return out;
}

export function canToss(content, state, inst) {
  if (state.phase === 'over') return { ok: false, reason: 'wrongPhase' };
  if (state.pending !== null) return { ok: false, reason: 'pendingChoice' };
  const chk = tossCheck(content, state, inst);
  // 저주는 시점이 정해진 자동 발동이라 직접 던질 수 없다. 예외: 손에 남으면(endTurnHeld) 저주는 직접 던질 수 있다(CURSE_V2 §1.1).
  if (chk.ok && isAutoCurseInHand(content, state, inst)) return { ok: false, reason: 'curseAuto' };
  return chk;
}

function isAutoCurseInHand(content, s, inst) {
  const c = s.hand.find((x) => x.inst === inst);
  const d = c ? curseDefOf(content, c) : null;
  return d !== null && d.timing !== 'endTurnHeld';
}

// ── 미리보기(상태·rng 불변, 드라이런은 사본에서) ─────────────────

/**
 * 정산 1~4 단계 드라이런: "지금 정산하면". 판이 비면 코인·합계 0(열기·배수는 현재 값).
 * coins[i] 의 damage/block/heal 은 그 코인 payout 이 만든 실제 이벤트의 합이다(흡수 전 피해).
 */
export function cashoutPreview(content, state) {
  const K = content.constants;
  const empty = () => ({
    heat: state.player.heat, mult: multPct(state.player.heat, state.modifiers.multBonus, K), coins: [],
    total: { damage: 0, block: 0, heal: 0 }, lethal: false, phaseShift: [], enemies: [],
  });
  if (state.table.length === 0 || state.phase === 'over') return empty();
  const run = (st, trace) => {
    const s = structuredClone(st);
    const env = makeEnv(content, s);
    env.trace = trace;
    const startIdx = env.events.length; // beforeCashout 트리거의 피해·방어도 정산 합계에 든다(FX28)
    fire(env, 'beforeCashout', {});
    drain(env);
    const heat = s.player.heat;
    const mult = multPct(heat, s.modifiers.multBonus, K);
    if (!env.over) settleTable(env, false);
    const settleEnd = env.events.length;
    // FX28: 실제 정산(actCashout)과 같은 뒷부분 — 정산 뒤 트리거(유물·저주)가 주는 피해·방어도 합계에 든다
    if (!env.over) {
      fire(env, 'afterCashout', {});
      fire(env, 'playerCashout', {});
      drain(env);
    }
    if (!env.over) {
      clearTable(env, 'cashout');
      fireCashoutEndCurses(env);
    }
    return { s, env, heat, mult, seg: env.events.slice(startIdx), settleEnd: settleEnd - startIdx };
  };
  const trace = [];
  const { s, env, seg, heat, mult } = run(state, trace);
  const sumOf = (seg2, pred, key) => seg2.filter(pred).reduce((a, e) => a + e[key], 0);
  const coins = state.table.map((c) => {
    const inst = c.inst;
    const tr = trace.filter((x) => x.inst === inst && x.kind !== 'block');
    const bt = trace.filter((x) => x.inst === inst && x.kind === 'block');
    return {
      inst, face: c.face,
      damage: sumOf(seg, (e) => e.t === 'damage' && e.source === 'player' && e.inst === inst, 'amount'),
      block: sumOf(seg, (e) => e.t === 'block' && e.target === 'player' && e.inst === inst, 'delta'),
      heal: sumOf(seg, (e) => e.t === 'heal' && e.inst === inst, 'amount'),
      // FX18: 산식 재료(면 피해·힘·배수·약화·취약)·방어 흡수. 피해를 못 낸 코인은 null.
      calc: tr.length ? { base: tr.reduce((a, x) => a + x.base, 0), hits: tr.length, strength: tr[0].strength, mult: tr[0].mult, weak: tr[0].weak, vulnerable: tr[0].vulnerable, blocked: tr.reduce((a, x) => a + x.blocked, 0) } : null,
      // FX51: 방어 정산 산식 재료(면 방어 합·배수·약화·최종). 방어를 안 내는 코인은 null.
      blockCalc: bt.length ? { base: bt.reduce((a, x) => a + x.base, 0), mult: bt[0].mult, weak: bt[0].weak, amount: bt.reduce((a, x) => a + x.amount, 0) } : null,
      over: false, wouldDamage: 0,
    };
  });
  const total = { damage: 0, block: 0, heal: 0 };
  for (const c of coins) { total.damage += c.damage; total.block += c.block; total.heal += c.heal; }
  // 코인 밖(트리거)에서 나온 몫 — 합계에만 더한다. 정산 총합 == 실제 정산(FX28)
  for (const e of seg) {
    if (e.inst) continue;
    if (e.t === 'damage' && e.source === 'player' && e.target !== 'player') total.damage += e.amount;
    else if (e.t === 'block' && e.target === 'player' && e.delta > 0) total.block += e.delta;
    else if (e.t === 'heal' && e.target === 'player' && e.amount > 0) total.heal += e.amount;
  }
  // FX48: 적별 받을 피해·초과분. 실제 정산이 낸 damage 이벤트를 순서대로 읽어, 적의 정산 전 체력에서 깎는다(방어 흡수 뒤 체력 피해 − 남은 체력 = 초과)
  const enemies = state.enemies.filter((e) => e.alive).map((e) => ({ instId: e.instId, hpBefore: e.hp, dealt: 0, blocked: 0, overkill: 0, killed: false }));
  const eById = new Map(enemies.map((e) => [e.instId, e]));
  for (const c of coins) { c.overkill = 0; c.kills = 0; c.dealt = 0; }
  const coinOf = new Map(coins.map((c) => [c.inst, c]));
  for (const e of seg) {
    if (e.t !== 'damage' || e.source !== 'player' || e.target === 'player') continue;
    const en = eById.get(e.target);
    if (!en) continue;
    const left = en.hpBefore - en.dealt;
    const take = Math.min(e.hpLoss, Math.max(0, left));
    const over = e.hpLoss - take;
    en.dealt += take;
    en.blocked += e.blocked;
    en.overkill += over;
    const c = e.inst ? coinOf.get(e.inst) : null;
    if (c) { c.overkill += over; c.dealt += take; }
    if (left > 0 && en.dealt >= en.hpBefore) { en.killed = true; if (c) c.kills += 1; }
  }
  checkOutcome(env);
  const lethal = s.outcome === 'victory';
  for (const c of coins) c.wouldDamage = c.damage;
  if (lethal) {
    // 적이 먼저 쓰러져 정산되지 않은 코인의 "원래 피해": 적 체력을 늘린 사본으로 다시 드라이런(초과 피해 표시용)
    const big = structuredClone(state);
    for (const e of big.enemies) { e.hp = 99999; e.maxHp = Math.max(e.maxHp, 99999); }
    const tr2 = [];
    const r2 = run(big, tr2);
    for (const c of coins) {
      if (c.damage > 0) continue;
      const w = sumOf(r2.seg, (e) => e.t === 'damage' && e.source === 'player' && e.inst === c.inst, 'amount');
      if (w > 0) {
        c.over = true;
        c.wouldDamage = w;
        const tr = tr2.filter((x) => x.inst === c.inst && x.kind !== 'block');
        c.calc = { base: tr.reduce((a, x) => a + x.base, 0), hits: tr.length, strength: tr[0].strength, mult: tr[0].mult, weak: tr[0].weak, vulnerable: tr[0].vulnerable, blocked: 0 };
      }
    }
  }
  // FX28: 이번 정산으로 새로 단계가 전환될 적(전환 턴에는 행동을 건너뛴다)
  const phaseShift = s.enemies.filter((e) => e.alive && e.phaseSkip && !state.enemies.find((o) => o.instId === e.instId)?.phaseSkip).map((e) => e.instId);
  return { heat, mult, coins, total, lethal, phaseShift, enemies };
}

// 면 하나를 강제한 토스 드라이런(사본, 이벤트 버림). 면 rng 만 강제하고 판정 rng 는 항상 "안전".
function dryToss(content, state, inst, face, target) {
  const s = structuredClone(state);
  const env = makeEnv(content, s);
  const forced = face === 'J' ? [0] : [99, face === 'H' ? 0 : 99];
  env.rngs.toss = { pct: () => (forced.length ? forced.shift() : ((env.uncertain = true), 50)), next: () => ((env.uncertain = true), 0.5) };
  env.rngs.bust = { pct: () => 99, next: () => 0.99 };
  actToss(env, { type: 'toss', inst, ...(target ? { target } : {}) });
  return { s, env };
}

/**
 * 토스 미리보기(API_CONTRACT_V2 §9.1). 던질 수 없으면 null.
 * 면마다 엔진 드라이런(즉시 효과·유물 트리거 포함)으로 최종 열기·터질 확률·정산 예상을 구한다.
 */
export function tossOdds(content, state, { inst, target = null, skipCashout = false } = {}) {
  if (state.phase !== 'toss' || state.pending !== null) return null;
  const c = state.hand.find((x) => x.inst === inst);
  if (!c || !canToss(content, state, inst).ok) return null;
  const K = content.constants;
  const { pH, pJ } = tossChances({ s: state, content, K }, c);
  const odds = faceOdds(pH, pJ);
  const safeHeat = state.modifiers.safeHeat;
  const faces = { H: null, T: null, J: null };
  const bustByFace = { H: null, T: null, J: null };
  let anyUncertain = false;
  for (const f of ['H', 'T', 'J']) {
    if (odds[f] <= 0) continue;
    const { s, env } = dryToss(content, state, inst, f, target);
    const tossEv = env.events.find((e) => e.t === 'toss');
    const heatFinal = s.player.heat;
    const pBust = f === 'J' ? 0 : bustChance(heatFinal, safeHeat, K);
    const uncertain = s.pending !== null || env.uncertain;
    if (uncertain) anyUncertain = true;
    faces[f] = {
      odds: odds[f], heatAdded: tossEv ? tossEv.heatAdded : 0, heatFinal, check: f !== 'J' && heatFinal > 0 && pBust > 0, pBust,
      mult: multPct(heatFinal, state.modifiers.multBonus, K), uncertain,
      cashout: skipCashout ? { damage: 0, block: 0, heal: 0 } : { ...cashoutPreview(content, s).total },
    };
    bustByFace[f] = pBust;
  }
  const vals = ['H', 'T', 'J'].filter((f) => faces[f]).map((f) => bustByFace[f]);
  const bustMax = Math.max(...vals);
  const bustMin = Math.min(...vals);
  const sum = ['H', 'T', 'J'].filter((f) => faces[f]).reduce((a, f) => a + odds[f] * bustByFace[f], 0);
  return {
    inst, pH, pJ, odds, heatNow: state.player.heat, safeHeat, faces, bustByFace, bustMax, bustMin,
    bustTotal: Math.round(sum / 10000), exact: bustMax === bustMin && !anyUncertain, uncertain: anyUncertain,
  };
}

// 열기 게이지(HUD)
export function heatView(content, state) {
  const K = content.constants;
  const p = state.player;
  const m = state.modifiers;
  const table = [];
  for (let h = 0; h <= K.HEAT_MAX; h++) table.push({ heat: h, bust: bustChance(h, m.safeHeat, K), mult: multPct(h, m.multBonus, K) });
  return {
    heat: p.heat, safeHeat: m.safeHeat, bustNow: bustChance(p.heat, m.safeHeat, K), mult: multPct(p.heat, m.multBonus, K),
    carryNext: carryHeat(p.heat, 0, K), table,
  };
}

// 손에서 던질 수 있는 코인 전부의 tossOdds.bustMax 범위
export function bustOutlook(content, state) {
  if (state.phase !== 'toss' || state.pending !== null) return null;
  let min = Infinity;
  let max = -Infinity;
  let n = 0;
  for (const c of state.hand) {
    const o = tossOdds(content, state, { inst: c.inst, skipCashout: true });
    if (!o) continue;
    n += 1;
    min = Math.min(min, o.bustMax);
    max = Math.max(max, o.bustMax);
  }
  if (n === 0) return null;
  return { min, max, n };
}

export function intentView(content, state, instId) {
  const e = ent(state, instId);
  if (!e || instId === 'player') throw fail('BAD_ARG', `알 수 없는 적: ${instId}`);
  return intentViewOf(content, state, e);
}

export function battleResult(state) {
  return state.result ?? null;
}

export function createBattleSession(content, setup) {
  let { state } = createBattle(content, setup);
  return {
    getState: () => state,
    dispatch(action) {
      const r = dispatch(content, state, action);
      state = r.state;
      return r.events;
    },
    legalActions: () => legalActions(content, state),
  };
}
