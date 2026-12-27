// 전투 엔진 — RULES §2~§13.2 상태 머신, 계약 §8. 순수·결정론(난수는 상태의 rng 스트림만).
// 구조: 상태는 JSON. 모든 공개 함수는 입력을 복제한 draft(`env.s`)를 고쳐 {state, events} 를 돌려준다.
// 효과 해석은 `runEffects`(프레임 스택). 선택 대기(pending)가 생기면 남은 일(`env.active`)을 `state.queue` 에 저장하고
// `choose` 에서 이어 간다. 트리거는 FIFO 큐(`env.trigQ`)에 넣고 효과 목록이 끝난 뒤(`drain`) 처리한다.
import { BATTLE_VERSION, PLAYER_ONLY_STATUSES, ENEMY_ONLY_STATUSES, VIBE_STATUSES, STATUS_KIND, PLAYER_DECAY, ENEMY_DECAY, MODIFIER_DEFAULTS } from './constants.js';
import { createRng, deriveSeed } from './rng.js';
import {
  headsChance, edgeChance, faceOdds, rollFace, peekFaces, effectiveSafe, bustChance, rollBust, tripGain as tossTripGain,
  addTrip, tripMult, callResult, callPct as tossCallPct, streakAt as tossStreakAt, streakRewards, faceString, tossMode, bustOddsAfter,
} from './toss.js';
import { evalCond, computeAmount, attackDamage, blockGain, healAmount, clampStatus, battleVar } from './dsl.js';
import { initAiState, chooseMove, advancePhase, classifyMove } from './enemyai.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ACTION_TYPES = ['toss', 'push', 'cashout', 'useItem', 'useRelic', 'choose'];
const DEFAULT_SCALE = { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false };
const zeroTurn = () => ({ busts: 0, tosses: 0, heads: 0, tails: 0, edges: 0 });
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
const emit = (env, ev) => { env.events.push(ev); };

// ═════════════════════════ 환경·문맥 ═════════════════════════

function makeEnv(content, s) {
  return {
    content, K: content.constants, s, events: [], over: s.outcome !== null,
    rngs: { toss: createRng(s.rng.toss), bust: createRng(s.rng.bust), combat: createRng(s.rng.combat) },
    trigQ: [], active: [], curDepth: 0, coinDepth: 0, bustFlags: null, phaseChanged: new Set(),
  };
}

function writeRng(env) {
  env.s.rng = { toss: env.rngs.toss.getState(), bust: env.rngs.bust.getState(), combat: env.rngs.combat.getState() };
}

const playerCtx = (source, o = {}) => ({
  subject: 'player', owner: 'player', target: o.target ?? null, stacks: o.stacks ?? 1, coin: o.coin ?? null, source,
  allowChoice: o.allowChoice ?? false, depth: 0,
});
const enemyCtx = (e, source) => ({
  subject: e.instId, owner: e.instId, target: 'player', stacks: 1, coin: null, source, allowChoice: false, depth: 0,
});
const getVarOf = (env, ctx) => (name) => battleVar(env.s, ctx, name);
const facesOf = (env) => () => faceString(env.s.table);

function coinViewOf(content, s, c) {
  return content.coinView(c, { swapAll: s.modifiers.swapAllFaces });
}

function enemyPredicate(env, e) {
  const ctx = enemyCtx(e, { kind: 'enemy', id: e.id, inst: null });
  return (cond) => evalCond(cond, getVarOf(env, ctx), facesOf(env));
}

// ═════════════════════════ 값 변경 헬퍼(이벤트 포함) ═════════════════════════

function changeMojo(env, delta) {
  const p = env.s.player;
  const nv = Math.max(0, p.mojo + delta);
  const d = nv - p.mojo;
  p.mojo = nv;
  if (d !== 0) emit(env, { t: 'mojo', value: nv, delta: d });
  return d;
}

function trackLuck(s) {
  s.stats.maxLuck = Math.max(s.stats.maxLuck, s.player.luck);
  s.stats.minLuck = Math.min(s.stats.minLuck, s.player.luck);
}

function changeLuck(env, delta) {
  const { s, K } = env;
  const p = s.player;
  const nv = clamp(p.luck + delta, K.LUCK_MIN, K.LUCK_MAX);
  const d = nv - p.luck;
  p.luck = nv;
  trackLuck(s);
  if (d !== 0) emit(env, { t: 'luck', value: nv, delta: d });
  return d;
}

function changeTrip(env, delta, cause = null) {
  const { s, K } = env;
  const p = s.player;
  const nv = addTrip(p.trip, delta, K);
  const d = nv - p.trip;
  p.trip = nv;
  s.stats.maxTrip = Math.max(s.stats.maxTrip, nv);
  if (d !== 0) emit(env, cause ? { t: 'trip', value: nv, delta: d, cause } : { t: 'trip', value: nv, delta: d });
  return d;
}

function changeCalls(env, delta) {
  const p = env.s.player;
  const nv = Math.max(0, p.callsLeft + delta);
  const d = nv - p.callsLeft;
  p.callsLeft = nv;
  if (d !== 0) emit(env, { t: 'calls', value: nv, delta: d });
  return d;
}

function changeForesight(env, delta) {
  const p = env.s.player;
  const nv = Math.max(0, p.foresight + delta);
  const d = nv - p.foresight;
  p.foresight = nv;
  if (d !== 0) emit(env, { t: 'foresight', value: nv, delta: d });
  return d;
}

// 상태 스택 가감(면역·방벽 검사 없음). 0 이면 키 삭제.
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

function applyStatus(env, id, key, n, ctx) {
  const { s, content } = env;
  let tid = id;
  if (PLAYER_ONLY_STATUSES.includes(key)) tid = 'player';
  if (ENEMY_ONLY_STATUSES.includes(key) && tid === 'player') return;
  const tgt = ent(s, tid);
  if (!tgt || tgt.alive === false) return;
  if (n > 0) {
    if (tid !== 'player') {
      if ((content.getEnemy(tgt.id).immune ?? []).includes(key)) {
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'immune' });
        return;
      }
    } else {
      if (key === 'tilt' && s.modifiers.tiltImmune) {
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'immune' });
        return;
      }
      if (VIBE_STATUSES.includes(key) && ctx.subject !== 'player' && s.player.vibeShield > 0) {
        s.player.vibeShield -= 1;
        emit(env, { t: 'statusBlocked', target: tid, status: key, reason: 'vibeShield' });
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
    hit: o.hit ?? 1, hits: o.hits ?? 1, inst: o.inst ?? null,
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

function fire(env, on, payload = {}) {
  if (env.over) return;
  if (env.curDepth > env.K.MAX_TRIGGER_DEPTH) {
    emit(env, { t: 'triggerDepth', on });
    return;
  }
  env.trigQ.push({ on, payload, depth: env.curDepth });
}

function drain(env) {
  while (env.trigQ.length > 0 && !env.over && env.s.pending === null) {
    const it = env.trigQ.shift();
    const prev = env.curDepth;
    env.curDepth = it.depth + 1;
    runTriggers(env, it.on, it.payload);
    env.curDepth = prev;
  }
  if (env.over) env.trigQ.length = 0;
}

function visionTriggers(s, v) {
  return (s.x.visionDefs && s.x.visionDefs[`${v.id}|${v.face}`]) || [];
}

function playerSideOwners(env, only, beforeBust) {
  const { s, content } = env;
  const out = [];
  const visions = () => {
    for (const v of s.player.visions) {
      out.push({ subject: 'player', source: 'vision', id: v.id, key: `v:${v.id}:${v.face}`, triggers: visionTriggers(s, v), stacks: v.stacks });
    }
  };
  const relics = () => {
    for (const id of s.relics) {
      if (s.sealed.includes(id)) continue;
      out.push({ subject: 'player', source: 'relic', id, key: `r:${id}`, triggers: content.getRelic(id).triggers ?? [], stacks: 1 });
    }
  };
  const species = () => {
    if (s.speciesId) {
      out.push({ subject: 'player', source: 'species', id: s.speciesId, key: `s:${s.speciesId}`, triggers: content.getSpecies(s.speciesId).triggers ?? [], stacks: 1 });
    }
  };
  const order = beforeBust ? [relics, visions, species] : [visions, relics, species];
  const only2 = only ?? ['vision', 'relic', 'species'];
  const map = new Map([[visions, 'vision'], [relics, 'relic'], [species, 'species']]);
  for (const f of order) if (only2.includes(map.get(f))) f();
  return out;
}

function enemyOwner(env, e) {
  return { subject: e.instId, source: 'enemy', id: e.id, key: `e:${e.instId}`, triggers: env.content.getEnemy(e.id).triggers ?? [], stacks: 1 };
}

const PLAYER_EVENTS = new Set(['tossed', 'streak', 'edge', 'call', 'cloned', 'beforeCashout', 'afterCashout', 'beforeBust', 'afterBust', 'shuffle', 'enemyKilled', 'combatEnd']);

function triggerOwners(env, on, payload) {
  const { s } = env;
  if (on === 'turnStart' || on === 'turnEnd' || on === 'combatStart') {
    if (payload.enemy) {
      const e = ent(s, payload.enemy);
      return e ? [enemyOwner(env, e)] : [];
    }
    return playerSideOwners(env, payload.only, false);
  }
  if (on === 'damageTaken') {
    if (payload.target === 'player') return playerSideOwners(env, ['relic'], false);
    const e = ent(s, payload.target);
    return e && e.alive ? [enemyOwner(env, e)] : [];
  }
  if (on === 'death') {
    const e = ent(s, payload.enemy);
    return e ? [enemyOwner(env, e)] : [];
  }
  if (on === 'allyKilled') return aliveEnemies(s).filter((e) => e.instId !== payload.enemy).map((e) => enemyOwner(env, e));
  if (on === 'playerBust' || on === 'playerEdge' || on === 'playerCashout') return aliveEnemies(s).map((e) => enemyOwner(env, e));
  if (PLAYER_EVENTS.has(on)) return playerSideOwners(env, payload.only, on === 'beforeBust');
  return [];
}

function passFilter(f, p) {
  if (!f) return true;
  for (const [k, v] of Object.entries(f)) {
    if (k === 'face' && p.face !== v) return false;
    if (k === 'pushed' && Boolean(p.pushed) !== v) return false;
    if (k === 'called' && Boolean(p.called) !== v) return false;
    if (k === 'hit' && (p.hit === true) !== v) return false;
    if (k === 'min' && (p.streakAt ?? 0) < v) return false;
    if (k === 'tag' && !(p.tags ?? []).includes(v)) return false;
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
      const ctx = o.subject === 'player'
        ? playerCtx(src, { stacks: o.stacks })
        : { ...enemyCtx(ent(env.s, o.subject), src), stacks: 1 };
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
  const amt = computeAmount(ef, getVarOf(env, ctx), { stacks: ctx.stacks });
  if (amt.consume.length > 0) doConsume(env, ctx, amt.consume);
  return amt;
}

function doConsume(env, ctx, list) {
  const { s } = env;
  for (const src of list) {
    if (src === 'trip') {
      const a = s.player.trip;
      if (a > 0) { emit(env, { t: 'consume', src, amount: a }); changeTrip(env, 0 - a); }
    } else if (src === 'luck') {
      const a = s.player.luck;
      if (a !== 0) { emit(env, { t: 'consume', src, amount: a }); changeLuck(env, 0 - a); }
    } else if (src === 'mojo') {
      const a = s.player.mojo;
      if (a > 0) { emit(env, { t: 'consume', src, amount: a }); changeMojo(env, 0 - a); }
    } else if (src === 'callsLeft') {
      const a = s.player.callsLeft;
      if (a > 0) { emit(env, { t: 'consume', src, amount: a }); changeCalls(env, 0 - a); }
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
      return a.length ? [env.rngs.combat.pick(a).instId] : [];
    }
    case 'allAllies': return byPlayer ? ['player'] : aliveEnemies(s).map((e) => e.instId);
    default: return [];
  }
}

const defaultTarget = (ctx, op) => {
  if (['damage', 'apply', 'doubleStatus'].includes(op)) return ctx.subject === 'player' ? 'enemy' : 'player';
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
      const hit = Boolean(ctx.coin && ctx.coin.stage === 'P' && ctx.coin.hit);
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        const e = ent(s, t);
        if (!e || e.alive === false) continue;
        const b = blockGain(n, { dex: stat(e, 'dexterity'), hit, callPct: ctx.coin?.callPct ?? 150, frail: stat(e, 'frail') });
        gainBlockRaw(env, t, b, ctx.coin?.inst);
      }
      break;
    }
    case 'heal': {
      const amt = amountOf(env, withBonus(ef, ctx), ctx);
      const n = ctx.coin?.half ? Math.floor(amt.n / 2) : amt.n;
      const hit = Boolean(ctx.coin && ctx.coin.stage === 'P' && ctx.coin.hit);
      const h = healAmount(n, { hit, callPct: ctx.coin?.callPct ?? 150 });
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
      for (const t of resolveTargets(env, ef.target ?? defaultTarget(ctx, 'apply'), ctx)) applyStatus(env, t, ef.status, n, ctx);
      break;
    }
    case 'cleanse': {
      for (const t of resolveTargets(env, ef.target ?? 'self', ctx)) {
        const e = ent(s, t);
        if (!e) continue;
        const keys = ef.status === 'debuffs' ? Object.keys(e.statuses).filter((k) => STATUS_KIND[k] === 'debuff') : [ef.status];
        for (const k of keys) if (stat(e, k) !== 0) addStatus(env, t, k, 0 - stat(e, k));
      }
      break;
    }
    case 'doubleStatus': {
      for (const t of resolveTargets(env, ef.target ?? 'enemy', ctx)) {
        const e = ent(s, t);
        if (e && stat(e, ef.status) !== 0) addStatus(env, t, ef.status, stat(e, ef.status));
      }
      break;
    }
    case 'draw': {
      const n = amountOf(env, ef, ctx).n;
      if (n > 0) drawCards(env, n);
      break;
    }
    case 'mojo': changeMojo(env, amountOf(env, ef, ctx).n); break;
    case 'luck': {
      const n = amountOf(env, ef, ctx).n;
      if (n < 0 && ctx.subject !== 'player' && s.player.vibeShield > 0) {
        s.player.vibeShield -= 1;
        emit(env, { t: 'statusBlocked', target: 'player', status: 'luck', reason: 'vibeShield' });
      } else changeLuck(env, n);
      break;
    }
    case 'trip': changeTrip(env, amountOf(env, ef, ctx).n); break;
    case 'calls': changeCalls(env, amountOf(env, ef, ctx).n); break;
    case 'foresee': changeForesight(env, amountOf(env, ef, ctx).n); break;
    case 'flip': opFlip(env, ef, ctx); break;
    case 'retoss': opRetoss(env, ef, ctx); break;
    case 'clone': opClone(env, ef, ctx); break;
    case 'vanishCoin': opVanish(env, ef, ctx); break;
    case 'discard': opDiscard(env, ef, ctx); break;
    case 'addCoin': opAddCoin(env, ef, ctx); break;
    case 'vision': opVision(env, ef, ctx); break;
    case 'summon': opSummon(env, ef, ctx); break;
    case 'gold': {
      const n = amountOf(env, ef, ctx).n;
      s.goldDelta += n;
      emit(env, { t: 'gold', delta: n });
      break;
    }
    case 'item': opItem(env, ef, ctx); break;
    case 'cancelBust': if (env.bustFlags) { env.bustFlags.cancel = true; env.bustFlags.by ??= ctx.source.id; } break;
    case 'keepTable': if (env.bustFlags) env.bustFlags.keep = true; break;
    case 'rewindTurn': opRewind(env); break;
    case '__setFace': if (ctx.coin) ctx.coin.defFace = ef.face; break;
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

function opDamage(env, ef, ctx) {
  const { s, content } = env;
  const amt = amountOf(env, withBonus(ef, ctx), ctx);
  let base = amt.n;
  if (ctx.coin?.half) base = Math.floor(base / 2);
  const subj = ent(s, ctx.subject);
  if (ctx.subject !== 'player' && content.getEnemy(subj.id).kind === 'boss' && s.enemyScale.bossDmgPct !== 100 && base >= 1) {
    base = Math.max(1, Math.floor((base * s.enemyScale.bossDmgPct) / 100));
  }
  const spec = ef.target ?? defaultTarget(ctx, 'damage');
  const times = amt.times;
  const inst = ctx.coin?.inst ?? null;
  const isPay = Boolean(ctx.coin && ctx.coin.stage === 'P');
  const strike = (tid, k) => {
    const tgt = ent(s, tid);
    if (!tgt || tgt.alive === false || subj.alive === false) return false;
    if (ef.nonAttack) {
      hurt(env, tid, base, 'nonAttack', { src: ctx.subject, ignoreBlock: Boolean(ef.ignoreBlock), hit: k, hits: times, inst });
    } else {
      const toPlayer = tid === 'player';
      const d = attackDamage(base, {
        strength: stat(subj, 'strength'), hit: isPay && ctx.coin.hit, callPct: ctx.coin?.callPct ?? 150, mult: isPay ? ctx.coin.mult : null,
        weak: stat(subj, 'weak'), vulnerable: stat(tgt, 'vulnerable'),
        takenPct: toPlayer ? 100 : (content.getEnemy(tgt.id).modifiers?.damageTakenPct ?? 100),
        marked: toPlayer ? 0 : stat(tgt, 'marked'), flat: toPlayer ? s.modifiers.damageTakenFlat : 0, toPlayer,
      });
      const loss = hurt(env, tid, d, 'attack', { src: ctx.subject, ignoreBlock: Boolean(ef.ignoreBlock), hit: k, hits: times, inst });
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
      if (!strike(env.rngs.combat.pick(a).instId, k)) return;
    }
    return;
  }
  for (const tid of resolveTargets(env, spec, ctx)) {
    for (let k = 1; k <= times; k++) {
      const t = ent(s, tid);
      if (!t || t.alive === false || subj.alive === false) break;
      if (!strike(tid, k)) return;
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

// ── 테이블 코인 조작 ───────────────────────────────────

function tableCoin(s, inst) {
  return s.table.find((c) => c.inst === inst) ?? null;
}

function coinTargets(env, spec, ctx) {
  const { table } = env.s;
  const selfIdx = ctx.coin ? table.findIndex((c) => c.inst === ctx.coin.inst) : table.length - 1;
  if (spec === 'last' || spec === 'prev') {
    const c = spec === 'last' ? table[selfIdx] : table[selfIdx - 1];
    if (!c || selfIdx < 0 || (spec === 'prev' && selfIdx - 1 < 0)) return { fizzle: 'noTarget' };
    if (c.miss) return { fizzle: 'miss' };
    return { list: [c] };
  }
  const live = table.filter((c) => !c.miss);
  if (spec === 'choose') return { choose: live.map((c) => c.inst) };
  let list = live;
  if (spec === 'allTails') list = live.filter((c) => c.face === 'T');
  else if (spec === 'allHeads') list = live.filter((c) => c.face === 'H');
  return list.length === 0 ? { fizzle: 'noTarget' } : { list };
}

// 선택: 코인 inst 배열을 즉시 돌려주거나(무작위·자동), pending 을 만들고 null.
function selectCoins(env, kind, options, n, ctx, mode, from) {
  if (options.length === 0) {
    emit(env, { t: 'fizzle', op: kind === 'discard' ? 'discard' : kind === 'vanish' ? 'vanishCoin' : kind, reason: 'noOptions' });
    return [];
  }
  const multi = kind === 'discard' || kind === 'vanish';
  if (multi && options.length <= n) return options.slice();
  // 자기 자신만 고를 수 있는 flip/retoss 선택은 자동 해소(무한 pending 방지, RULES §6 choose 소프트락 규칙).
  if (mode === 'choose' && ctx.allowChoice && (kind === 'flip' || kind === 'retoss') && options.length === 1 && options[0] === ctx.source?.inst) {
    emit(env, { t: 'fizzle', op: kind, reason: 'selfOnly' });
    return [];
  }
  if (mode === 'choose' && ctx.allowChoice) {
    env.s.pending = { kind, options: options.slice(), source: { ...ctx.source }, remaining: n, from: from ?? null };
    emit(env, { t: 'choiceRequest', kind, options: options.slice() });
    return null;
  }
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
    if (sel === null) return;
    if (sel.length === 0) return;
    list = sel.map((i) => tableCoin(env.s, i));
  }
  for (const c of list) {
    if (env.over || env.s.pending !== null) return;
    if (tableCoin(env.s, c.inst)) flipCoin(env, c, ctx.allowChoice);
  }
}

function flipCoin(env, c, allowChoice) {
  if (env.coinDepth >= env.K.MAX_TRIGGER_DEPTH) return;
  const from = c.face;
  c.face = from === 'H' ? 'T' : 'H';
  emit(env, { t: 'flip', inst: c.inst, from, to: c.face });
  env.coinDepth += 1;
  reevalCoin(env, c, allowChoice);
  env.coinDepth -= 1;
}

function opRetoss(env, ef, ctx) {
  const r = coinTargets(env, ef.target, ctx);
  if (r.fizzle) { emit(env, { t: 'fizzle', op: 'retoss', reason: r.fizzle }); return; }
  let list = r.list;
  if (r.choose) {
    const sel = selectCoins(env, 'retoss', r.choose, 1, ctx, 'choose');
    if (sel === null || sel.length === 0) return;
    list = sel.map((i) => tableCoin(env.s, i));
  }
  for (const c of list) {
    if (env.over || env.s.pending !== null) return;
    if (tableCoin(env.s, c.inst)) retossCoin(env, c, ctx.allowChoice);
  }
}

function tossChances(env, c) {
  const { s, K } = env;
  const v = coinViewOf(env.content, s, c);
  const st = s.player.statuses;
  const pH = headsChance({ heads: v.heads, merged: c.merged }, {
    luck: s.player.luck, blessed: st.blessed ?? 0, jinx: st.jinx ?? 0, glitch: st.glitch ?? 0, headsBonus: s.modifiers.headsBonus,
  }, K);
  const pE = edgeChance({ edge: v.edge, merged: c.merged }, { edgeBonus: s.modifiers.edgeBonus, mergedEdgeBonus: s.modifiers.mergedEdgeBonus }, K);
  return { pH, pE, view: v };
}

function retossCoin(env, c, allowChoice) {
  if (env.coinDepth >= env.K.MAX_TRIGGER_DEPTH) return;
  const { pH, pE } = tossChances(env, c);
  const r = rollFace({ pH, pE, hex: 0 }, env.rngs.toss);
  const from = c.face;
  c.face = r.face;
  emit(env, { t: 'retoss', inst: c.inst, from, face: r.face, pH, pE, r1: r.r1, r2: r.r2 });
  env.coinDepth += 1;
  reevalCoin(env, c, allowChoice);
  env.coinDepth -= 1;
}

// 면이 바뀐 코인: 스트릭 재평가(보너스 재지급) → 새 면의 instant
function reevalCoin(env, c, allowChoice) {
  const { s } = env;
  const rw = evalStreak(env, c);
  payStreak(env, c, rw);
  if (rw.streakAt >= 2) fire(env, 'streak', { streakAt: rw.streakAt, inst: c.inst });
  runCoinInstant(env, c, allowChoice);
}

function evalStreak(env, c) {
  const { s, K } = env;
  const i = s.table.indexOf(c);
  const sa = tossStreakAt(s.table.map((t) => t.face), i);
  c.streakAt = sa;
  s.stats.maxStreak = Math.max(s.stats.maxStreak, sa);
  const rw = streakRewards(sa, s.modifiers.streakBonus, K);
  c.bonus += rw.bonus;
  return { ...rw, streakAt: sa };
}

function payStreak(env, c, rw) {
  if (rw.streakAt < 2) return;
  emit(env, { t: 'streak', inst: c.inst, streakAt: rw.streakAt, bonus: rw.bonus, draw: rw.draw, mojo: rw.mojo, calls: rw.calls });
  if (rw.draw > 0) drawCards(env, rw.draw);
  if (rw.mojo > 0) changeMojo(env, rw.mojo);
  if (rw.calls > 0) changeCalls(env, rw.calls);
}

function faceLists(env, c) {
  const v = coinViewOf(env.content, env.s, c);
  if (c.face === 'E') {
    if (v.faces.E) return { instant: v.faces.E.instant, payout: v.faces.E.payout, startFace: 'E' };
    return {
      instant: [...v.faces.H.instant, { op: '__setFace', face: 'T' }, ...v.faces.T.instant],
      payout: [...v.faces.H.payout, ...v.faces.T.payout],
      startFace: 'H',
    };
  }
  return { instant: v.faces[c.face].instant, payout: v.faces[c.face].payout, startFace: c.face };
}

function coinCtx(env, c, stage, extra = {}) {
  const s = env.s;
  return playerCtx({ kind: 'coin', id: c.id, inst: c.inst }, {
    target: c.target, allowChoice: extra.allowChoice ?? false,
    coin: {
      inst: c.inst, face: c.face, stage, hit: c.hit === true, called: c.called !== null, pushed: c.pushed, bonusLeft: extra.bonusLeft ?? 0,
      half: extra.half ?? false, mult: extra.mult ?? null, callPct: tossCallPct(s.modifiers.callMulPct, env.K), defFace: extra.defFace ?? c.face,
    },
  });
}

function runCoinInstant(env, c, allowChoice) {
  if (c.miss || env.over) return;
  const lists = faceLists(env, c);
  if (lists.instant.length === 0) return;
  runEffects(env, lists.instant, coinCtx(env, c, 'I', { allowChoice, defFace: lists.startFace }));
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
      face: src.face, called: null, hit: null, miss: false, pushed: false, bonus: 0, order: s.counters.order, streakAt: 1, target: src.target,
    };
    s.table.push(c);
    emit(env, { t: 'clone', inst: c.inst, from: src.inst, face: c.face, tableIndex: s.table.length - 1 });
    const rw = evalStreak(env, c);
    payStreak(env, c, rw);
    if (rw.streakAt >= 2) fire(env, 'streak', { streakAt: rw.streakAt, inst: c.inst });
    fire(env, 'cloned', { inst: c.inst });
  }
}

function moveToVanish(env, c, from, reason) {
  const { s } = env;
  const to = c.temp ? 'gone' : 'vanish';
  if (!c.temp) s.vanishPile.push(pileCoin(c));
  emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from, to, reason });
}

function pileCoin(c) {
  const o = { inst: c.inst, id: c.id, up: c.up, merged: c.merged, temp: c.temp };
  if (c.swapped) o.swapped = true;
  if (c.faceFrom) o.faceFrom = c.faceFrom;
  return o;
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
  const pile = from === 'table' ? s.table : s.hand;
  const options = (from === 'table' ? pile.filter((c) => !(ctx.coin && c.inst === ctx.coin.inst && false)) : pile).map((c) => c.inst);
  const sel = selectCoins(env, 'vanish', options, ef.n ?? 1, ctx, ef.select ?? 'choose', from);
  if (sel === null) return;
  for (const inst of sel) applyVanish(env, inst, from);
}

function applyVanish(env, inst, from) {
  const { s } = env;
  const c = removeFrom(from === 'table' ? s.table : s.hand, inst);
  if (c) moveToVanish(env, c, from, 'vanish');
}

function opDiscard(env, ef, ctx) {
  const options = env.s.hand.map((c) => c.inst);
  const sel = selectCoins(env, 'discard', options, ef.n ?? 1, ctx, ef.select ?? 'choose', 'hand');
  if (sel === null) return;
  for (const inst of sel) applyDiscard(env, inst);
}

function applyDiscard(env, inst) {
  const { s } = env;
  const c = removeFrom(s.hand, inst);
  if (!c) return;
  s.discardPile.push(c);
  emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'hand', to: 'discard', reason: 'discard' });
}

function opAddCoin(env, ef, ctx) {
  const { s, content, K } = env;
  if (!content.hasCoin(ef.coin)) { emit(env, { t: 'ignored', op: 'addCoin' }); return; }
  const to = ef.to === 'draw' || ef.to === 'discard' ? ef.to : 'hand';
  const temp = ef.temp ?? true;
  for (let k = 0; k < (ef.n ?? 1); k++) {
    s.counters.temp += 1;
    const c = { inst: `t${s.counters.temp}`, id: ef.coin, up: { H: ef.up?.H ? 1 : 0, T: ef.up?.T ? 1 : 0 }, merged: false, temp };
    let dest = to;
    if (to === 'hand' && s.hand.length >= K.HAND_MAX + s.modifiers.handMax) dest = 'discard';
    if (dest === 'hand') s.hand.push(c);
    else if (dest === 'discard') s.discardPile.push(c);
    else s.drawPile.splice(env.rngs.combat.int(0, s.drawPile.length), 0, c);
    if (!temp) s.pouchAdds.push({ id: c.id, up: { ...c.up } });
    emit(env, { t: 'coinAdded', inst: c.inst, id: c.id, to: dest, temp });
  }
}

function opVision(env, ef, ctx) {
  const { s } = env;
  if (!ctx.coin) { emit(env, { t: 'ignored', op: 'vision' }); return; }
  const id = ctx.source.id;
  const face = ctx.coin.defFace;
  const entry = tableCoin(s, ctx.coin.inst);
  const up = entry ? (face === 'E' ? (entry.up.H && entry.up.T ? 1 : 0) : entry.up[face]) : 0;
  const vs = s.player.visions;
  let v = vs.find((x) => x.id === id && x.face === face);
  if (v) v.stacks = Math.min(99, v.stacks + 1);
  else {
    v = { id, face, up, stacks: 1 };
    vs.push(v);
  }
  (s.x.visionDefs ??= {})[`${id}|${face}`] ??= structuredClone(ef.triggers);
  emit(env, { t: 'vision', id, face, stacks: v.stacks });
}

function opItem(env, ef, ctx) {
  const { s, content } = env;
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

function makeEnemy(env, id, instId, slot, spawnedTurn) {
  const { s, content } = env;
  const def = content.getEnemy(id);
  const sc = s.enemyScale;
  let hp = def.hp;
  if (def.kind === 'boss') hp = id === 'BOSS_the_house' && Number.isInteger(sc.houseHp) ? sc.houseHp : Math.floor((hp * sc.bossHpPct) / 100);
  else hp = Math.floor((hp * sc.hpPct) / 100);
  hp = Math.max(1, hp);
  return {
    instId, id, slot, hp, maxHp: hp, block: 0, statuses: sc.strength !== 0 ? { strength: sc.strength } : {}, intent: null,
    aiState: initAiState(def.ai), alive: true, spawnedTurn,
  };
}

function opSummon(env, ef, ctx) {
  const { s, K, content } = env;
  for (let k = 0; k < (ef.n ?? 1); k++) {
    const live = aliveEnemies(s);
    if (live.length >= K.ENEMY_MAX) {
      emit(env, { t: 'summonFailed', id: ef.enemy, reason: 'full' });
      continue;
    }
    let slot = 0;
    while (live.some((e) => e.slot === slot)) slot += 1;
    const e = makeEnemy(env, ef.enemy, `e${s.counters.enemy}`, slot, s.turn);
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

const UNKNOWN_VIEW = () => ({ icon: 'unknown', secondary: null, damage: null, times: null, total: null, hidden: false, vibe: false });

function flatEffects(env, effects, ctx, out = []) {
  for (const ef of effects) {
    if (ef.op === 'if') {
      const ok = evalCond(ef.cond, getVarOf(env, ctx), facesOf(env));
      flatEffects(env, ok ? ef.then : (ef.else ?? []), ctx, out);
    } else out.push(ef);
  }
  return out;
}

function intentViewOf(content, s, e) {
  if (stat(e, 'stun') > 0) return { icon: 'stun', secondary: null, damage: null, times: null, total: null, hidden: false, vibe: false };
  const def = content.getEnemy(e.id);
  const mv = e.intent ? def.moves[e.intent.move] : null;
  if (!mv) return UNKNOWN_VIEW();
  const cls = classifyMove(mv.hidden ? { ...mv, hidden: false } : mv);
  const vibe = cls.icon === 'vibe' || cls.secondary === 'vibe';
  if (mv.hidden) return { icon: 'unknown', secondary: null, damage: null, times: null, total: null, hidden: true, vibe: Boolean(s.modifiers.vibeReveal) && vibe };
  const env = { s, content, K: content.constants };
  const ctx = enemyCtx(e, { kind: 'enemy', id: e.id, inst: null });
  let first = null;
  let firstTimes = null;
  let total = 0;
  for (const ef of flatEffects(env, mv.effects ?? [], ctx)) {
    if (ef.op !== 'damage' || (ef.target ?? 'player') !== 'player') continue;
    const amt = computeAmount(ef, getVarOf(env, ctx), {});
    let base = amt.n;
    if (def.kind === 'boss' && s.enemyScale.bossDmgPct !== 100 && base >= 1) base = Math.max(1, Math.floor((base * s.enemyScale.bossDmgPct) / 100));
    const d = ef.nonAttack ? base : attackDamage(base, {
      strength: stat(e, 'strength'), weak: stat(e, 'weak'), vulnerable: stat(s.player, 'vulnerable'), flat: s.modifiers.damageTakenFlat, toPlayer: true,
    });
    if (first === null) { first = d; firstTimes = amt.times; }
    total += d * amt.times;
  }
  return { icon: cls.icon, secondary: cls.secondary, damage: first, times: firstTimes, total: first === null ? null : total, hidden: false, vibe };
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
    const r = advancePhase(def.ai, e.aiState, enemyPredicate(env, e));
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
      pickIntent(env, e, 'phase');
      env.phaseChanged.add(e.instId);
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
  const idx = s.hand.findIndex((c) => c.inst === inst);
  if (idx < 0) return { ok: false, reason: 'notInHand', mode: null, cost: null };
  const v = coinViewOf(content, s, s.hand[idx]);
  if (s.table.length >= content.constants.TABLE_MAX + s.modifiers.tableMax) return { ok: false, reason: 'tableFull', mode: null, cost: v.cost };
  const costs = s.hand.map((c) => coinViewOf(content, s, c).cost);
  const mode = tossMode(v.cost, s.player.mojo, costs);
  if (mode === null) return { ok: false, reason: 'noPush', mode: null, cost: v.cost };
  // 트립이 오르지 않는 유물(수도승 방석)은 푸시 불가 — 안 그러면 모조 없이도 무한 토스(HW-05)
  if (mode === 'push' && s.modifiers.noTrip) return { ok: false, reason: 'noPush', mode: null, cost: v.cost };
  return { ok: true, reason: null, mode, cost: v.cost };
}

function actToss(env, action, auto = false) {
  const { s, K } = env;
  const p = s.player;
  const m = s.modifiers;
  const handIdx = s.hand.findIndex((c) => c.inst === action.inst);
  const coin = s.hand[handIdx];
  const { pH, pE, view: v } = tossChances(env, coin);
  const costs = s.hand.map((c) => coinViewOf(env.content, s, c).cost);
  const mode = auto ? 'auto' : tossMode(v.cost, p.mojo, costs);
  const pushed = mode === 'push';
  const call = auto ? null : action.call ?? null;
  const target = action.target ?? firstAlive(s)?.instId ?? null;
  const hexBefore = stat(p, 'hex');
  const foresightBefore = p.foresight;
  const roll = rollFace({ pH, pE, hex: hexBefore }, env.rngs.toss);
  const face = roll.face;
  const cr = callResult(call, face);
  const luckBefore = p.luck;
  const luckAfter = call ? clamp(luckBefore + (cr.hit ? 5 : -5), K.LUCK_MIN, K.LUCK_MAX) : luckBefore;
  const tripBefore = p.trip;
  const gain = tossTripGain({ coinTrip: v.trip, pushed, chill: stat(p, 'chill'), noTrip: m.noTrip });
  const tripAfter = addTrip(tripBefore, gain, K);
  const safe = effectiveSafe(p.tripSafe, stat(p, 'tilt'));
  const bustRisk = tripAfter > tripBefore && bustChance(tripAfter, safe, K) > 0;

  s.hand.splice(handIdx, 1);
  s.counters.order += 1;
  const entry = {
    ...pileCoin(coin), face, called: call, hit: cr.hit, miss: cr.miss, pushed, bonus: 0, order: s.counters.order, streakAt: 1, target,
  };
  s.table.push(entry);
  const rw = evalStreak(env, entry);

  s.stats.tosses += 1;
  s.turnStats.tosses += 1;
  const key = face === 'H' ? 'heads' : face === 'T' ? 'tails' : 'edges';
  s.stats[key] += 1;
  s.turnStats[key] += 1;
  if (call) {
    s.stats.calls += 1;
    if (cr.hit) { s.stats.callHits += 1; s.stats.callStreak += 1; s.stats.maxCallStreak = Math.max(s.stats.maxCallStreak, s.stats.callStreak); }
    else s.stats.callStreak = 0;
  }

  emit(env, {
    t: 'toss', inst: entry.inst, id: entry.id, handIndex: handIdx, tableIndex: s.table.length - 1, order: entry.order, mode, cost: v.cost,
    called: call, target, face, pH, pE, r1: roll.r1, r2: roll.r2, hexUsed: roll.hexUsed, edge: face === 'E', hit: cr.hit, miss: cr.miss,
    luckBefore, luckAfter, tripBefore, tripAfter, tripGain: gain, safe, streakAt: rw.streakAt, bonus: entry.bonus, foresight: foresightBefore, bustRisk, ...(auto ? { auto: true } : {}),
  });
  if (roll.hexUsed) addStatus(env, 'player', 'hex', -1);
  if (foresightBefore > 0) changeForesight(env, -1);
  if (mode === 'mojo') changeMojo(env, 0 - v.cost);
  if (call) {
    p.callsLeft -= 1;
    emit(env, { t: 'calls', value: p.callsLeft, delta: -1 });
    changeLuck(env, luckAfter - luckBefore);
  }
  changeTrip(env, gain);
  payStreak(env, entry, rw);
  if (rw.streakAt >= 2) { fire(env, 'streak', { streakAt: rw.streakAt, inst: entry.inst }); drain(env); }
  if (env.over) return;

  const frame = {
    k: 'toss', inst: entry.inst, inc: tripAfter > tripBefore, face, called: call !== null, hit: cr.hit === true, pushed, tags: v.tags,
    rise: tripAfter - tripBefore, gain, coinTrip: v.trip, chillBefore: stat(p, 'chill'),
  };
  env.active.push(frame);
  runCoinInstant(env, entry, true);
  if (s.pending !== null || env.over) return;
  env.active.pop();
  runTossRest(env, frame);
}

// [FX9] 규칙 스위치 — 되돌리려면 false 로(RULES §3.3-7a). 이번 토스의 즉시 효과로 냉정이 0→양수가 되면
// 5단계 트립 가산을 냉정 반영 값으로 다시 계산해 차액만큼 트립을 되돌린다("냉정은 토스마다 트립 가산 −1" 이 자기 토스에도 적용).
const CHILL_COUNTS_OWN_TOSS = true;

function ownTossChill(env, fr) {
  if (!CHILL_COUNTS_OWN_TOSS || !fr.inc || fr.chillBefore > 0 || fr.gain === undefined) return;
  if (stat(env.s.player, 'chill') <= 0) return;
  const back = fr.gain - tossTripGain({ coinTrip: fr.coinTrip, pushed: fr.pushed, chill: 1 });
  if (back <= 0) return;
  const d = changeTrip(env, -Math.min(back, fr.rise), 'chill');
  fr.rise += d;
  fr.inc = fr.rise > 0; // 가산이 0 이 되면 판정 없음(§8.2 "그 토스로 trip 이 실제로 증가했을 때만")
}

// 저주 코인 강제 토스(CUR1): 손에 든 저주 코인을 손 순서대로 비용·콜 없이 일반 토스 절차(트립 가산·배드 트립 판정 동일)로 판에 올린다.
// 판이 가득이면 손에 남고 다음 기회(자리가 생길 때·다음 턴 시작)에 다시 시도된다. 선택 대기가 끼면 멈춘다.
function flushCurses(env) {
  const { s, content } = env;
  while (!env.over && s.pending === null && s.phase === 'toss') {
    const c = s.hand.find((h) => content.getCoin(h.id).rarity === 'curse');
    if (!c || s.table.length >= content.constants.TABLE_MAX + s.modifiers.tableMax) return;
    actToss(env, { inst: c.inst }, true);
    drain(env);
    checkOutcome(env);
  }
}

function runTossRest(env, fr) {
  const { s, K } = env;
  drain(env);
  if (env.over || s.pending !== null) return;
  ownTossChill(env, fr);
  fire(env, 'tossed', { face: fr.face, pushed: fr.pushed, called: fr.called, hit: fr.hit, tags: fr.tags, inst: fr.inst });
  drain(env);
  if (fr.face === 'E') {
    fire(env, 'edge', { inst: fr.inst });
    fire(env, 'playerEdge', {});
    drain(env);
  }
  if (fr.called) { fire(env, 'call', { hit: fr.hit, inst: fr.inst }); drain(env); }
  if (env.over || s.pending !== null) return;
  if (!fr.inc) return;
  const p = s.player;
  const safe = effectiveSafe(p.tripSafe, stat(p, 'tilt'));
  const pBust = bustChance(p.trip, safe, K);
  if (pBust <= 0) return;
  const r = rollBust(pBust, env.rngs.bust);
  // [FX9] 운/버그 구분용: 판정 횟수와 확률 합(기대 배드 트립 = bustOdds / 100)
  s.stats.bustChecks = (s.stats.bustChecks ?? 0) + 1;
  s.stats.bustOdds = (s.stats.bustOdds ?? 0) + pBust;
  emit(env, { t: 'bustCheck', inst: fr.inst, trip: p.trip, safe, pBust, r: r.r, bust: r.bust });
  if (r.bust) bustProcedure(env);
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

function bustProcedure(env) {
  const { s } = env;
  const p = s.player;
  const m = s.modifiers;
  env.bustFlags = { cancel: false, keep: false, by: null };
  fire(env, 'beforeBust', {});
  drain(env);
  const flags = env.bustFlags;
  env.bustFlags = null;
  if (env.over) return;
  if (flags.cancel) {
    emit(env, { t: 'bustCancelled', by: flags.by ?? '' });
    changeTrip(env, effectiveSafe(p.tripSafe, stat(p, 'tilt')) - p.trip);
    return;
  }
  if (flags.keep) {
    settleTable(env, true);
    if (env.over) return;
  }
  const insts = s.table.map((c) => c.inst);
  const lost = insts.length;
  const selfDamage = m.bustDamagePct > 0 ? Math.max(1, Math.floor((lost * m.bustDamagePct) / 100)) : 0;
  emit(env, { t: 'bust', lost, insts, selfDamage, kept: flags.keep });
  clearTable(env, 'bust');
  if (selfDamage > 0) {
    hurt(env, 'player', selfDamage, 'bust', { src: 'player', ignoreBlock: true });
    if (checkOutcome(env)) return;
  }
  changeTrip(env, 0 - p.trip);
  s.stats.busts += 1;
  s.turnStats.busts += 1;
  if (m.dazedOnBust > 0) addStatus(env, 'player', 'dazed', m.dazedOnBust);
  fire(env, 'afterBust', {});
  fire(env, 'playerBust', {});
  drain(env);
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
  const { s } = env;
  const p = s.player;
  const mult = tripMult({ trip: p.trip, hype: stat(p, 'hype'), tripMulBonus: s.modifiers.tripMulBonus, noTrip: s.modifiers.noTrip });
  for (const inst of s.table.map((c) => c.inst)) {
    if (env.over) return;
    const c = tableCoin(s, inst);
    if (!c) continue;
    emit(env, { t: 'payout', inst: c.inst, id: c.id, face: c.face, miss: c.miss, hit: c.hit, mult });
    if (c.miss) continue;
    const lists = faceLists(env, c);
    if (lists.payout.length > 0) {
      const ctx = coinCtx(env, c, 'P', { bonusLeft: payoutBonus(s, c), half, mult, defFace: lists.startFace });
      ctx.target = targetFor(env, c);
      runEffects(env, lists.payout, ctx);
    }
    drain(env);
  }
}

function actCashout(env) {
  const { s } = env;
  const p = s.player;
  const m = s.modifiers;
  emit(env, {
    t: 'cashoutStart', trip: p.trip, hype: stat(p, 'hype'), coins: s.table.length,
    mult: tripMult({ trip: p.trip, hype: stat(p, 'hype'), tripMulBonus: m.tripMulBonus, noTrip: m.noTrip }),
  });
  fire(env, 'beforeCashout', {});
  drain(env);
  if (env.over) return;
  s.stats.cashouts += 1;
  s.stats.maxCashoutTrip = Math.max(s.stats.maxCashoutTrip, p.trip);
  if (s.table.length >= 5 && s.table.every((c) => c.face === 'H')) s.stats.allHeads5 += 1;
  if (s.table.length >= 5 && s.table.every((c) => c.face === 'T')) s.stats.allTails5 += 1;
  settleTable(env, false);
  if (env.over) return;
  fire(env, 'afterCashout', {});
  fire(env, 'playerCashout', {});
  drain(env);
  if (env.over) return;
  clearTable(env, 'cashout');
  emit(env, { t: 'cashoutEnd' });
  endPlayerTurn(env);
  if (env.over) return;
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
  for (const c of [...s.hand]) {
    if (coinViewOf(env.content, s, c).retain) continue;
    removeFrom(s.hand, c.inst);
    s.discardPile.push(c);
    emit(env, { t: 'coinMoved', inst: c.inst, id: c.id, from: 'hand', to: 'discard', reason: 'endTurn' });
  }
  const regen = stat(p, 'regen');
  if (regen > 0) {
    healRaw(env, 'player', regen, null);
    addStatus(env, 'player', 'regen', -1);
  }
  for (const k of PLAYER_DECAY) if (stat(p, k) > 0) addStatus(env, 'player', k, -1);
  changeTrip(env, 0 - p.trip);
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
      emit(env, { t: 'intent', instId: e.instId, move: rule.move, view: intentViewOf(content, s, e), reason: 'react' });
    }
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
    }
    fire(env, 'turnStart', { enemy: id });
    drain(env);
    if (env.over) return;
    if (!e.alive) continue;
    env.phaseChanged.delete(id);
    if (stat(e, 'stun') > 0) {
      emit(env, { t: 'stunned', instId: id });
      addStatus(env, id, 'stun', -1);
    } else if (e.intent) {
      const mv = content.getEnemy(e.id).moves[e.intent.move];
      emit(env, { t: 'enemyMove', instId: id, move: e.intent.move, name: mv.name });
      runEffects(env, mv.effects ?? [], enemyCtx(e, { kind: 'enemy', id: e.id, inst: null }));
      drain(env);
    }
    if (env.over) return;
    if (!e.alive) continue;
    fire(env, 'turnEnd', { enemy: id });
    drain(env);
    if (env.over) return;
    if (!e.alive) continue;
    const regen = stat(e, 'regen');
    if (regen > 0) {
      healRaw(env, id, regen, null);
      addStatus(env, id, 'regen', -1);
    }
    for (const k of ENEMY_DECAY) if (stat(e, k) > 0) addStatus(env, id, k, -1);
    if (!env.phaseChanged.has(id)) pickIntent(env, e, 'next');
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
  p.trip = 0;
  p.callsLeft = Math.max(0, K.CALLS_PER_TURN + m.calls);
  s.turnStats = zeroTurn();
  delete s.x.trigTurn;
  const nb = Math.floor((p.block * clamp(m.keepBlockPct, 0, 100)) / 100);
  if (nb !== p.block) {
    emit(env, { t: 'blockReset', target: 'player', from: p.block, to: nb });
    p.block = nb;
  }
  changeMojo(env, K.BASE_MOJO + m.mojoPerTurn + (s.turn === 1 ? m.firstTurnMojo : 0) - p.mojo);
  changeLuck(env, clamp(p.luckBase + m.luckPerTurn, K.LUCK_MIN, K.LUCK_MAX) - p.luck);
  const melt = stat(p, 'melt');
  if (melt > 0) {
    hurt(env, 'player', melt, 'melt', { src: 'player', ignoreBlock: true });
    if (checkOutcome(env)) return;
    addStatus(env, 'player', 'melt', -1);
  }
  fire(env, 'turnStart', {});
  drain(env);
  if (env.over) return;
  const dazed = stat(p, 'dazed');
  drawCards(env, Math.max(0, K.BASE_DRAW + m.drawPerTurn + (s.turn === 1 ? m.firstTurnDraw : 0) - dazed));
  if (dazed > 0) addStatus(env, 'player', 'dazed', 0 - dazed);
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
    if (c) flipCoin(env, c, true);
  } else if (pend.kind === 'retoss') {
    const c = tableCoin(s, inst);
    if (c) retossCoin(env, c, true);
  } else {
    if (pend.kind === 'discard') applyDiscard(env, inst);
    else applyVanish(env, inst, pend.from ?? 'hand');
    const left = pend.remaining - 1;
    if (left > 0) {
      const rest = pend.options.filter((i) => i !== inst);
      const ctx = playerCtx(pend.source, { allowChoice: true });
      const sel = selectCoins(env, pend.kind, rest, left, ctx, 'choose', pend.from);
      if (sel !== null) for (const i of sel) (pend.kind === 'discard' ? applyDiscard(env, i) : applyVanish(env, i, pend.from ?? 'hand'));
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
    s.player.visions = [];
    s.player.block = 0;
    s.player.trip = 0;
    s.player.foresight = 0;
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
    v: BATTLE_VERSION, kind: setup.kind ?? 'normal', turn: 0, phase: 'toss', outcome: null, rng, speciesId,
    player: {
      hp, maxHp, block: 0, mojo: 0, luck: 0, luckBase: clamp(modifiers.luckBase, K.LUCK_MIN, K.LUCK_MAX), trip: 0,
      tripSafe: K.TRIP_SAFE + modifiers.tripSafe, callsLeft: 0, statuses: {}, visions: [], foresight: 0,
      vibeShield: modifiers.ignoreFirstVibe, alive: true,
    },
    enemies: [], drawPile: [], hand: [], discardPile: [], vanishPile: [], table: [],
    items, relics, relicUses: {}, sealed: [], modifiers,
    enemyScale: { ...DEFAULT_SCALE, ...(setup.enemyScale ?? {}) }, flags: [...(setup.flags ?? [])],
    pending: null, queue: [], counters: { temp: 0, enemy: enemyIds.length, order: 0 },
    turnStats: zeroTurn(), lastTurn: zeroTurn(),
    stats: {
      tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, bustChecks: 0, bustOdds: 0, maxStreak: 0, maxTrip: 0, calls: 0, callHits: 0, callStreak: 0, maxCallStreak: 0,
      maxLuck: 0, minLuck: 0, maxCashoutTrip: 0, allHeads5: 0, allTails5: 0, cashouts: 0, killed: [],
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
  for (const [k, v] of Object.entries(setup.playerStatus ?? {})) addStatus(env, 'player', k, v);
  if (modifiers.startSpikes > 0) addStatus(env, 'player', 'spikes', modifiers.startSpikes);
  s.player.foresight = modifiers.startForesight;
  fire(env, 'combatStart', { only: ['species'] });
  drain(env);
  s.drawPile = env.rngs.combat.shuffle(pouch.map((c) => ({ ...pileCoin(c), temp: false })));
  emit(env, { t: 'shuffle', count: s.drawPile.length, initial: true });
  fire(env, 'combatStart', { only: ['relic'] });
  drain(env);
  if (!checkOutcome(env)) {
    for (const e of s.enemies) if (e.alive) pickIntent(env, e, 'init');
    checkPhasesInit(env);
    startPlayerTurn(env);
  }
  return conclude(env);
}

function checkPhasesInit(env) {
  // 시작 시 이미 until 이 참이면 단계만 전환(의도 교체는 직후 첫 의도 선택이 아니라 여기서 한 번)
  checkPhases(env);
}

// ═════════════════════════ dispatch ═════════════════════════

function reject(state, action, reason) {
  return { state, events: [{ t: 'rejected', action: action && typeof action.type === 'string' ? action.type : null, code: 'BAD_ACTION', reason }] };
}

function validateAction(content, s, a) {
  if (s.phase === 'over') return 'battleOver';
  if (!ACTION_TYPES.includes(a.type)) return 'unknownAction';
  if (s.pending !== null && a.type !== 'choose') return 'pendingChoice';
  switch (a.type) {
    case 'choose':
      if (s.pending === null) return 'noPending';
      if (a.skip === true) return null;
      if (!Number.isInteger(a.index) || a.index < 0 || a.index >= s.pending.options.length) return 'badChoice';
      return null;
    case 'toss':
    case 'push': {
      if (!s.hand.some((c) => c.inst === a.inst)) return 'notInHand';
      if (a.target !== undefined && a.target !== null) {
        const t = ent(s, a.target);
        if (a.target === 'player' || !t || !t.alive) return 'badTarget';
      }
      if (a.call !== undefined && a.call !== null) {
        if (a.call !== 'H' && a.call !== 'T') return 'badCall';
        if (s.player.callsLeft < 1) return 'noCalls';
      }
      const chk = tossCheck(content, s, a.inst);
      if (chk.reason === 'tableFull') return 'tableFull';
      if (a.type === 'push') return chk.mode === 'push' ? null : 'notPush';
      return chk.ok ? null : chk.reason;
    }
    case 'useItem': {
      if (!Number.isInteger(a.slot) || a.slot < 0 || a.slot >= s.items.length || s.items[a.slot] === null) return 'noItem';
      if (a.target !== undefined && a.target !== null) {
        const t = ent(s, a.target);
        if (a.target === 'player' || !t || !t.alive) return 'badTarget';
      }
      return null;
    }
    case 'useRelic': {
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
    case 'toss': case 'push': actToss(env, action); break;
    case 'cashout': actCashout(env); break;
    case 'useItem': actUseItem(env, action); break;
    case 'useRelic': actUseRelic(env, action); break;
    default: actChoose(env, action);
  }
  return conclude(env);
}

// ═════════════════════════ 질의 ═════════════════════════

function itemNeedsEnemy(items) {
  const walk = (list) => list.some((e) => (['damage', 'apply', 'doubleStatus'].includes(e.op) && (e.target ?? 'enemy') === 'enemy')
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
  for (const c of s.hand) {
    if (!tossCheck(content, s, c.inst).ok) continue;
    for (const t of targets) {
      const base = { type: 'toss', inst: c.inst, ...(t ? { target: t } : {}) };
      out.push(base);
      if (s.player.callsLeft >= 1) {
        out.push({ ...base, call: 'H' });
        out.push({ ...base, call: 'T' });
      }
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
  if (state.phase === 'over') return { ok: false, reason: 'battleOver', mode: null, cost: null };
  if (state.pending !== null) return { ok: false, reason: 'pendingChoice', mode: null, cost: null };
  return tossCheck(content, state, inst);
}

/**
 * 토스 미리보기. [FX9] bustPct 는 판정 9단계 직전의 **최종** 트립(즉시 효과 `trip` op·트리거·틸트·이번 토스의 냉정 포함)으로
 * 엔진 드라이런해 얻은 값의 면별 최댓값. 면마다 다르면 bustMin~bustPct 범위, bustByFace 로 면별 값.
 * opts = { call, target } — 콜이 빗나간 면은 즉시 효과가 없으므로 콜 선택에 따라 값이 달라진다.
 */
export function tossOdds(content, state, inst, opts = {}) {
  const c = state.hand.find((x) => x.inst === inst);
  if (!c) throw fail('BAD_ARG', `손에 없는 코인: ${inst}`);
  const env = { s: state, content, K: content.constants };
  const { pH, pE, view } = tossChances(env, c);
  const chk = tossCheck(content, state, inst);
  const p = state.player;
  const pushed = chk.mode === 'push';
  const inp = { trip: p.trip, coinTrip: view.trip, pushed, chill: stat(p, 'chill'), noTrip: state.modifiers.noTrip, tripSafe: p.tripSafe, tilt: stat(p, 'tilt') };
  const base = bustOddsAfter(inp, content.constants);
  const out = {
    pH, pE, odds: faceOdds(pH, pE), bustPct: base, tripGain: tossTripGain(inp),
    bustBase: base, bustMin: base, bustByFace: null, bustExpected: base, bustExact: true, bustUncertain: false, bustDetail: null,
  };
  if (!chk.ok || state.phase !== 'toss' || state.pending !== null) return out;
  const dry = bustDryRun(content, state, inst, opts);
  const vals = Object.values(dry.byFace).map((f) => f.pBust);
  if (vals.length === 0) return out;
  out.bustByFace = Object.fromEntries(Object.entries(dry.byFace).map(([k, f]) => [k, f.pBust]));
  out.bustDetail = dry.byFace;
  out.bustPct = Math.max(...vals);
  out.bustMin = Math.min(...vals);
  out.bustExpected = Math.round(Object.entries(dry.byFace).reduce((a, [k, f]) => a + dry.odds[k] * f.pBust, 0) / 10000);
  out.bustUncertain = dry.uncertain;
  out.bustExact = out.bustMin === out.bustPct && !dry.uncertain;
  return out;
}

/**
 * [FX9] 코인을 고르지 않았을 때 HUD 의 "다음 토스 배드 n%": 던질 수 있는 손 코인 전부의 tossOdds 범위.
 * (예전 값은 "trip 1 코인·모조 토스" 가정이라 푸시·트립 코인·즉시 효과에서 실제보다 낮게 보였다.)
 * 반환 { pct: 최댓값, min: 최솟값, exact: 모두 같은 값·불확실 없음, n: 던질 수 있는 코인 수 }. 던질 코인이 없으면 null.
 */
export function bustOutlook(content, state, opts = {}) {
  if (state.phase !== 'toss' || state.pending !== null) return null;
  let pct = -1;
  let min = 101;
  let exact = true;
  let n = 0;
  for (const c of state.hand) {
    if (!tossCheck(content, state, c.inst).ok) continue;
    const o = tossOdds(content, state, c.inst, opts);
    n += 1;
    pct = Math.max(pct, o.bustPct);
    min = Math.min(min, o.bustMin);
    if (!o.bustExact) exact = false;
  }
  if (n === 0) return null;
  return { pct, min, exact: exact && min === pct, n };
}

// 면 하나를 강제한 토스 드라이런(상태 복제·이벤트 버림). 면 결정 rng 만 바꾸고 나머지(전투 rng 등)는 실제 상태 그대로라 결정적이다.
// 판정 rng 는 항상 "안전"을 내 판정 이후 절차가 돌지 않게 한다. 선택 대기·추가 면 결정(리토스)이 끼면 uncertain.
function bustDryRun(content, state, inst, { call = null, target = null } = {}) {
  const c = state.hand.find((x) => x.inst === inst);
  const { pH, pE } = tossChances({ s: state, content, K: content.constants }, c);
  const hex = stat(state.player, 'hex') > 0;
  const odds = hex ? { H: 0, T: 10000, E: 0 } : faceOdds(pH, pE);
  const byFace = {};
  let uncertain = false;
  for (const face of ['H', 'T', 'E']) {
    if (odds[face] <= 0) continue;
    const s = structuredClone(state);
    const env = makeEnv(content, s);
    const forced = hex ? [] : face === 'E' ? [0] : [99, face === 'H' ? 0 : 99];
    const real = env.rngs.toss;
    let extra = false;
    env.rngs.toss = { pct: () => (forced.length ? forced.shift() : ((extra = true), real.pct())), next: () => ((extra = true), real.next()) };
    env.rngs.bust = { pct: () => 99, next: () => 0.99 };
    const a = { type: 'toss', inst };
    if (call) a.call = call;
    if (target) a.target = target;
    actToss(env, a);
    const tossEv = env.events.find((e) => e.t === 'toss');
    const chk = env.events.find((e) => e.t === 'bustCheck' && e.inst === inst);
    const pl = s.player;
    const safe = chk ? chk.safe : effectiveSafe(pl.tripSafe, stat(pl, 'tilt'));
    let pBust = chk ? chk.pBust : 0;
    if (!chk && s.pending !== null && tossEv && tossEv.tripAfter > tossEv.tripBefore) { pBust = bustChance(pl.trip, safe, env.K); uncertain = true; }
    if (extra) uncertain = true;
    byFace[face] = { pBust, trip: chk ? chk.trip : pl.trip, safe, gain: tossEv ? tossEv.tripGain : 0, check: !!chk, miss: !!(tossEv && tossEv.miss) };
  }
  return { odds, byFace, uncertain };
}

export function foresightPreview(content, state, inst) {
  if (state.player.foresight <= 0) return null;
  const c = state.hand.find((x) => x.inst === inst);
  if (!c) throw fail('BAD_ARG', `손에 없는 코인: ${inst}`);
  const { pH, pE } = tossChances({ s: state, content, K: content.constants }, c);
  return peekFaces(state.rng.toss, pH, pE, 1);
}

export function cashoutPreview(content, state) {
  const s = state;
  const env = { s, content, K: content.constants, rngs: null };
  const p = s.player;
  const mult = tripMult({ trip: p.trip, hype: stat(p, 'hype'), tripMulBonus: s.modifiers.tripMulBonus, noTrip: s.modifiers.noTrip });
  return s.table.map((c) => {
    const out = { inst: c.inst, damage: 0, block: 0, heal: 0 };
    if (c.miss) return out;
    const lists = faceLists(env, c);
    const ctx = coinCtx(env, c, 'P', { bonusLeft: payoutBonus(s, c), mult, defFace: lists.startFace });
    ctx.target = targetFor(env, c);
    const getVar = getVarOf(env, ctx);
    const subj = s.player;
    const tgt = ctx.target ? ent(s, ctx.target) : null;
    for (const ef of flatEffects(env, lists.payout, ctx)) {
      if (!['damage', 'block', 'heal'].includes(ef.op)) continue;
      const amt = computeAmount(withBonus(ef, ctx), getVar, {});
      if (ef.op === 'damage') {
        if (!tgt) continue;
        const d = ef.nonAttack ? amt.n : attackDamage(amt.n, {
          strength: stat(subj, 'strength'), hit: ctx.coin.hit, callPct: ctx.coin.callPct, mult, weak: stat(subj, 'weak'),
          vulnerable: stat(tgt, 'vulnerable'), takenPct: content.getEnemy(tgt.id).modifiers?.damageTakenPct ?? 100, marked: stat(tgt, 'marked'),
        });
        out.damage += d * amt.times;
      } else if (ef.op === 'block') {
        out.block += blockGain(amt.n, { dex: stat(subj, 'dexterity'), hit: ctx.coin.hit, callPct: ctx.coin.callPct, frail: stat(subj, 'frail') });
      } else out.heal += healAmount(amt.n, { hit: ctx.coin.hit, callPct: ctx.coin.callPct });
    }
    return out;
  });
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
