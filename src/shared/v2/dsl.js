// Rules v2 효과 DSL — 조건·스케일·피해식 순수 함수, 전투 변수, 검증 (API_CONTRACT_V2 §5).
// 전투 draft 에 op 를 적용하는 실행기(resolveEffects)는 battle.js 에 있다.
import {
  OPS, REMOVED_OPS, TRIGGER_EVENTS, RUN_TRIGGERS, SCALE_SOURCES, COND_EXTRA_VARS, AI_COND_VARS, COND_OPS, PATTERN_RE,
  STATUS_KEYS, REMOVED_STATUSES, STATUS_RANGE, TARGETS, MODIFIER_KEYS, FACES, TAGS, CURSE_TIMINGS, RELIC_RARITIES,
} from './constants.js';
import { matchPattern, streakOf, streakAt as tossStreakAt } from './toss.js';
import { RARITIES } from '../constants.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v) => (v === undefined || v === null ? 0 : typeof v === 'boolean' ? (v ? 1 : 0) : v);

// ═════════════════════════ 순수 평가 ═════════════════════════

const CMP = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b,
  '>=': (a, b) => a >= b, '>': (a, b) => a > b, '!=': (a, b) => a !== b,
};

export function evalCond(cond, getVar, getFaces = () => '') {
  if (cond.all) return cond.all.every((c) => evalCond(c, getVar, getFaces));
  if (cond.any) return cond.any.some((c) => evalCond(c, getVar, getFaces));
  if (cond.not) return !evalCond(cond.not, getVar, getFaces);
  if (cond.pattern !== undefined) return matchPattern(getFaces(), cond.pattern);
  return CMP[cond.op](num(getVar(cond.var)), cond.value);
}

function consumable(by) {
  return SCALE_SOURCES[by] === true || String(by).startsWith('targetStatus:');
}

function scaled(scale, getVar) {
  let src = num(getVar(scale.by));
  if (scale.abs) src = Math.abs(src);
  return Math.floor((src * (scale.mul ?? 1)) / (scale.div ?? 1));
}

export function computeAmount(effect, getVar) {
  const consume = [];
  const mark = (s) => {
    if (s.consume && consumable(s.by) && !consume.includes(s.by)) consume.push(s.by);
  };
  let n = effect.n ?? 0;
  if (effect.scale) {
    n = clamp(n + scaled(effect.scale, getVar), effect.scale.min ?? 0, effect.scale.max ?? 999);
    mark(effect.scale);
  }
  let times = effect.times ?? 1;
  if (effect.timesScale) {
    const ts = effect.timesScale;
    times = clamp(times + scaled(ts, getVar), ts.min ?? 0, ts.max ?? 999);
    mark(ts);
  }
  return { n, times, consume };
}

// 흡수 전 피해: 힘 → 배수(정산 mult, 분모 100) → 약화 ×3/4 → 취약 ×3/2 → 받는 피해 % → (플레이어 대상) 평탄 감소(최소 1)
export function attackDamage(base, o = {}) {
  const { strength = 0, mult = null, weak = 0, vulnerable = 0, takenPct = 100, flat = 0, toPlayer = false } = o;
  let d = base + strength;
  if (mult != null) d = Math.floor((d * mult) / 100);
  if (weak > 0) d = Math.floor((d * 3) / 4);
  if (vulnerable > 0) d = Math.floor((d * 3) / 2);
  if (takenPct !== 100) d = Math.floor((d * takenPct) / 100);
  if (toPlayer) {
    const d0 = d;
    d -= flat;
    if (d0 >= 1) d = Math.max(1, d);
  }
  return Math.max(0, d);
}

// 방어: 정산 배수(mult, 분모 100; FX51 — 피해와 같은 버림) → 소유자 약화 ×3/4. 즉시 효과·적 행동은 mult 없이(null) 부른다.
export function blockGain(n, o = {}) {
  let b = n;
  if (o.mult != null) b = Math.floor((b * o.mult) / 100);
  if ((o.weak ?? 0) > 0) b = Math.floor((b * 3) / 4);
  return Math.max(0, b);
}

export function clampStatus(key, v) {
  const [lo, hi] = STATUS_RANGE[key];
  return clamp(v, lo, hi);
}

// ═════════════════════════ battleVar ═════════════════════════

const FACE_CODE = { H: 1, T: 2, J: 3 };

function entityOf(state, id) {
  if (id === 'player') return state.player;
  return state.enemies.find((e) => e.instId === id) || null;
}

export function battleVar(state, ctx, name, content = null) {
  const p = state.player;
  const table = state.table;
  const subj = entityOf(state, ctx.subject) || p;
  const alive = (e) => e && (e.alive !== false);
  const target = ctx.target ? entityOf(state, ctx.target) : null;
  const tgt = alive(target) ? target : null;
  const coin = ctx.coin || null;
  const countFace = (f) => table.filter((c) => c.face === f).length;
  const isCurse = (c) => content !== null && content.getCoin(c.id).rarity === 'curse';

  if (name.startsWith('targetStatus:')) return tgt ? tgt.statuses[name.slice(13)] ?? 0 : 0;
  if (name.startsWith('hasRelic:')) return state.relics.includes(name.slice(9)) ? 1 : 0;
  if (name.startsWith('hasFlag:')) return (state.flags || []).includes(name.slice(8)) ? 1 : 0;

  switch (name) {
    case 'heat': return p.heat;
    case 'handSize': return state.hand.length;
    case 'streak': return streakOf(table.map((c) => c.face));
    case 'streakAt': {
      const faces = table.map((t) => t.face);
      if (!coin) return tossStreakAt(faces, faces.length - 1);
      const i = table.findIndex((t) => t.inst === coin.inst);
      return i >= 0 ? tossStreakAt(faces, i) : tossStreakAt(faces, faces.length - 1);
    }
    case 'headsOnTable': return countFace('H');
    case 'tailsOnTable': return countFace('T');
    case 'jackpotsOnTable': return countFace('J');
    case 'tableCount': return table.length;
    case 'cursesOnTable': return table.filter(isCurse).length;
    case 'cursesInHand': return state.hand.filter(isCurse).length;
    case 'curses': return [state.hand, state.drawPile, state.discardPile, table].reduce((a, l) => a + l.filter(isCurse).length, 0);
    case 'block': return subj.block;
    case 'strength': return subj.statuses.strength ?? 0;
    case 'hp': return subj.hp;
    case 'maxHp': return subj.maxHp;
    case 'missingHp': return subj.maxHp - subj.hp;
    case 'hpPct': return Math.floor((subj.hp * 100) / subj.maxHp);
    case 'targetHp': return tgt ? tgt.hp : 0;
    case 'targetHpPct': return tgt ? Math.floor((tgt.hp * 100) / tgt.maxHp) : 0;
    case 'turn': return state.turn;
    case 'enemyCount': return state.enemies.filter(alive).length;
    case 'face': return coin ? FACE_CODE[coin.face] ?? 0 : 0;
    case 'playerHeat': return p.heat;
    case 'playerBlock': return p.block;
    case 'playerHpPct': return Math.floor((p.hp * 100) / p.maxHp);
    case 'playerBlessed': return p.statuses.blessed ?? 0;
    case 'lastTurnBusts': return state.lastTurn.busts;
    case 'lastTurnTosses': return state.lastTurn.tosses;
    case 'lastTurnHeads': return state.lastTurn.heads;
    case 'lastTurnTails': return state.lastTurn.tails;
    case 'lastTurnJackpots': return state.lastTurn.jackpots;
    default: return 0;
  }
}

// ═════════════════════════ 검증 ═════════════════════════

const err = (code, where, msg, sub) => ({
  code, file: where.file ?? null, id: where.id ?? null, path: sub ? `${where.path}${sub}` : where.path, msg,
});
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function validateCond(cond, where) {
  const errs = [];
  const at = (sub) => ({ ...where, path: `${where.path}${sub}` });
  if (!isObj(cond)) return [err('BAD_TYPE', where, '조건은 객체여야 한다')];
  if (cond.all !== undefined || cond.any !== undefined) {
    const key = cond.all !== undefined ? 'all' : 'any';
    if (!Array.isArray(cond[key])) return [err('BAD_TYPE', where, `${key} 는 배열`)];
    cond[key].forEach((c, k) => errs.push(...validateCond(c, at(`.${key}[${k}]`))));
    return errs;
  }
  if (cond.not !== undefined) return validateCond(cond.not, at('.not'));
  if (cond.pattern !== undefined) {
    if (typeof cond.pattern !== 'string' || !PATTERN_RE.test(cond.pattern)) errs.push(err('BAD_PATTERN', where, `pattern 은 [HTJ]{1,6}: ${cond.pattern}`, '.pattern'));
    return errs;
  }
  if (typeof cond.var !== 'string') return [err('MISSING_FIELD', where, 'var/all/any/not/pattern 중 하나가 필요')];
  const v = cond.var;
  const known = Object.hasOwn(SCALE_SOURCES, v) || COND_EXTRA_VARS.includes(v)
    || (/^targetStatus:[a-z]+$/.test(v) && STATUS_KEYS.includes(v.slice(13)))
    || /^hasFlag:.+/.test(v) || /^hasRelic:.+/.test(v)
    || (where.ai === true && AI_COND_VARS.includes(v));
  if (!known) errs.push(err('UNKNOWN_COND_VAR', where, `알 수 없는 조건 변수: ${v}`, '.var'));
  if (!COND_OPS.includes(cond.op)) errs.push(err('BAD_COND_OP', where, `알 수 없는 비교 연산자: ${cond.op}`, '.op'));
  if (!isNum(cond.value)) errs.push(err('BAD_TYPE', where, 'value 는 숫자', '.value'));
  return errs;
}

function validateScale(scale, where, sub) {
  const errs = [];
  if (!isObj(scale)) return [err('BAD_TYPE', where, 'scale 은 객체', sub)];
  const by = scale.by;
  const okBy = typeof by === 'string'
    && (Object.hasOwn(SCALE_SOURCES, by) || (by.startsWith('targetStatus:') && STATUS_KEYS.includes(by.slice(13))));
  if (!okBy) errs.push(err('UNKNOWN_SCALE_SRC', where, `알 수 없는 scale.by: ${by}`, `${sub}.by`));
  else if (scale.consume === true && !consumable(by)) errs.push(err('BAD_CONSUME', where, `${by} 는 consume 불가`, `${sub}.consume`));
  if (scale.div !== undefined && !(isNum(scale.div) && scale.div >= 1)) errs.push(err('BAD_RANGE', where, 'scale.div ≥ 1', `${sub}.div`));
  for (const k of ['mul', 'min', 'max']) {
    if (scale[k] !== undefined && !isNum(scale[k])) errs.push(err('BAD_TYPE', where, `scale.${k} 는 숫자`, `${sub}.${k}`));
  }
  return errs;
}

const ENUMS = {
  flip: { target: ['last', 'prev', 'choose', 'allTails', 'allHeads', 'all'] },
  clone: { target: ['last', 'prev'] },
  vanishCoin: { from: ['hand', 'table', 'self'], select: ['choose', 'random'], tag: ['curse'] },
  addCoin: { to: ['hand', 'draw', 'discard', 'pouch'] },
  upgradeFace: { scope: ['choose', 'random'], face: ['H', 'T', 'any'] },
  removeCoin: { scope: ['choose', 'allCurses'], tag: ['curse'] },
  transformCoin: { scope: ['choose', 'random'], face: ['H', 'T'], rarity: RARITIES, tag: ['curse'] },
  swapFaces: { scope: ['choose'] },
  relic: { kind: ['common', 'boss', 'any'], rarity: RELIC_RARITIES },
  loseRelic: { rarity: ['curse'] },
  coinChoice: { rarity: RARITIES },
};
const STATUS_OPS = ['apply', 'cleanse'];
const TARGET_OPS = ['damage', 'block', 'heal', 'loseHp', 'maxHp', 'apply', 'cleanse'];
const REQUIRED = {
  apply: ['status'], cleanse: ['status'], summon: ['enemy'], addCoin: ['coin'], flip: ['target'],
  combat: ['encounter'], setFlag: ['flag'], modifier: ['key'], if: ['cond', 'then'], repeat: ['effects'],
};

function stageAllows(op, stage) {
  const s = OPS[op];
  switch (stage) {
    case 'I': case 'P': case 'B': case 'R': return s.includes(stage);
    case 'T': return /[IPBT]/.test(s);
    case 'X': return /[IPBT]/.test(s) || s === 'X';
    case 'M': return s.includes('I') || op === 'rewindTurn';
    case 'ITEM': return /[IP]/.test(s);
    default: return false;
  }
}

// v2 상태 키 검사 — 있으면 null, 아니면 오류 코드
export function statusErrorCode(key) {
  if (STATUS_KEYS.includes(key)) return null;
  return REMOVED_STATUSES.includes(key) ? 'REMOVED_STATUS' : 'UNKNOWN_STATUS';
}

export function validateEffect(effect, where) {
  const errs = [];
  const sub = (s) => ({ ...where, path: `${where.path}${s}` });
  if (!isObj(effect)) return [err('BAD_TYPE', where, '효과는 객체')];
  const op = effect.op;
  if (typeof op === 'string' && REMOVED_OPS.includes(op)) return [err('REMOVED_OP', where, `v2 에서 삭제된 op: ${op}`, '.op')];
  if (typeof op !== 'string' || !Object.hasOwn(OPS, op)) return [err('UNKNOWN_OP', where, `알 수 없는 op: ${op}`, '.op')];
  const { stage } = where;

  if (op === 'cancelBust' || op === 'keepTable') {
    if (stage !== 'X') errs.push(err('BUST_OP', where, `${op} 는 beforeBust 트리거에서만`));
  } else if (!stageAllows(op, stage) && op !== 'if' && op !== 'repeat') {
    errs.push(err('OP_STAGE', where, `${op} 는 단계 ${stage} 에서 쓸 수 없다`));
  }

  for (const f of REQUIRED[op] || []) {
    if (effect[f] === undefined) errs.push(err('MISSING_FIELD', where, `${op}.${f} 필요`, `.${f}`));
  }
  if (effect.n !== undefined && !isNum(effect.n)) errs.push(err('BAD_TYPE', where, 'n 은 숫자', '.n'));
  if (effect.times !== undefined && !isNum(effect.times)) errs.push(err('BAD_TYPE', where, 'times 는 숫자', '.times'));

  if (STATUS_OPS.includes(op) && effect.status !== undefined && !(op === 'cleanse' && effect.status === 'debuffs')) {
    const code = statusErrorCode(effect.status);
    if (code) errs.push(err(code, where, `${code === 'REMOVED_STATUS' ? 'v2 에서 삭제된' : '알 수 없는'} 상태: ${effect.status}`, '.status'));
  }
  if (op === 'nextCombat' && effect.status !== undefined) {
    const code = statusErrorCode(effect.status);
    if (code) errs.push(err(code, where, `상태 오류: ${effect.status}`, '.status'));
  }
  if (op === 'combat' && isObj(effect.playerStatus)) {
    for (const k of Object.keys(effect.playerStatus)) {
      const code = statusErrorCode(k);
      if (code) errs.push(err(code, where, `상태 오류: ${k}`, `.playerStatus.${k}`));
    }
  }
  if (TARGET_OPS.includes(op) && effect.target !== undefined && !TARGETS.includes(effect.target)) {
    errs.push(err('UNKNOWN_TARGET', where, `알 수 없는 target: ${effect.target}`, '.target'));
  }
  for (const [field, allowed] of Object.entries(ENUMS[op] || {})) {
    if (effect[field] !== undefined && !allowed.includes(effect[field])) {
      errs.push(err('BAD_ENUM', where, `${op}.${field} 열거 밖: ${effect[field]}`, `.${field}`));
    }
  }
  if (op === 'addCoin' && stage === 'R' && effect.to !== 'pouch') errs.push(err('BAD_ENUM', where, 'R 단계 addCoin 은 to:"pouch" 만', '.to'));
  if (op === 'modifier' && effect.key !== undefined && !MODIFIER_KEYS.includes(effect.key)) {
    errs.push(err('BAD_ENUM', where, `알 수 없는 수정자 키: ${effect.key}`, '.key'));
  }

  if (effect.scale !== undefined) errs.push(...validateScale(effect.scale, where, '.scale'));
  if (effect.timesScale !== undefined) errs.push(...validateScale(effect.timesScale, where, '.timesScale'));

  if (op === 'if') {
    if (effect.cond !== undefined) errs.push(...validateCond(effect.cond, sub('.cond')));
    for (const key of ['then', 'else']) {
      if (effect[key] === undefined) continue;
      if (!Array.isArray(effect[key])) errs.push(err('BAD_TYPE', where, `${key} 는 배열`, `.${key}`));
      else effect[key].forEach((e, k) => errs.push(...validateEffect(e, sub(`.${key}[${k}]`))));
    }
  } else if (op === 'repeat') {
    if (Array.isArray(effect.effects)) effect.effects.forEach((e, k) => errs.push(...validateEffect(e, sub(`.effects[${k}]`))));
    else if (effect.effects !== undefined) errs.push(err('BAD_TYPE', where, 'effects 는 배열', '.effects'));
  }
  return errs;
}

const FILTER_KEYS = ['face', 'min', 'tag', 'timing'];

export function validateTrigger(trigger, where) {
  const errs = [];
  if (!isObj(trigger)) return [err('BAD_TYPE', where, '트리거는 객체')];
  const on = trigger.on;
  if (typeof on !== 'string' || !Object.hasOwn(TRIGGER_EVENTS, on)) {
    errs.push(err('UNKNOWN_TRIGGER', where, `알 수 없는 트리거: ${on}`, '.on'));
  } else if (!TRIGGER_EVENTS[on].includes(where.owner)) {
    errs.push(err('TRIGGER_OWNER', where, `${on} 는 소유자 ${where.owner} 가 가질 수 없다`, '.on'));
  }
  if (trigger.filter !== undefined) {
    if (!isObj(trigger.filter)) errs.push(err('BAD_TYPE', where, 'filter 는 객체', '.filter'));
    else {
      for (const [k, v] of Object.entries(trigger.filter)) {
        const p = `.filter.${k}`;
        if (!FILTER_KEYS.includes(k)) errs.push(err('BAD_ENUM', where, `알 수 없는 filter 키: ${k}`, p));
        else if (k === 'face' && !FACES.includes(v)) errs.push(err('BAD_ENUM', where, `filter.face 열거 밖: ${v}`, p));
        else if (k === 'tag' && !TAGS.includes(v)) errs.push(err('BAD_ENUM', where, `filter.tag 열거 밖: ${v}`, p));
        else if (k === 'timing' && !CURSE_TIMINGS.includes(v)) errs.push(err('BAD_ENUM', where, `filter.timing 열거 밖: ${v}`, p));
        else if (k === 'min' && !isNum(v)) errs.push(err('BAD_TYPE', where, 'filter.min 은 숫자', p));
      }
    }
  }
  for (const k of ['once', 'oncePerTurn']) {
    if (trigger[k] !== undefined && typeof trigger[k] !== 'boolean') errs.push(err('BAD_TYPE', where, `${k} 는 불리언`, `.${k}`));
  }
  if (trigger.perTurn !== undefined && !isNum(trigger.perTurn)) errs.push(err('BAD_TYPE', where, 'perTurn 은 숫자', '.perTurn'));
  if (!Array.isArray(trigger.effects)) {
    errs.push(err('MISSING_FIELD', where, 'effects 배열 필요', '.effects'));
  } else {
    const stage = on === 'beforeBust' ? 'X' : RUN_TRIGGERS.includes(on) ? 'R' : 'T';
    trigger.effects.forEach((e, k) => errs.push(...validateEffect(e, { ...where, stage, path: `${where.path}.effects[${k}]` })));
  }
  return errs;
}
