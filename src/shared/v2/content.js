// Rules v2 콘텐츠 로드·검증·조회·수정자 합산·보상 풀 (API_CONTRACT_V2 §4). 파일 I/O 없음: RawContentV2 를 받는다.
import {
  DEFAULT_CONSTANTS_V2, TAGS, COIN_TYPES, MODIFIER_DEFAULTS, MODIFIER_COMBINE, MODIFIER_KEYS, CURSE_TIMINGS, CURSE_MODES, RELIC_RARITIES,
  STRAT_TAGS, JOB_BIAS,
} from './constants.js';
import { validateEffect, validateCond, validateTrigger, statusErrorCode } from './dsl.js';
import {
  ID_RE, RARITIES, SPECIES_PREFIX, COIN_PREFIX_RARITY, ENEMY_KINDS, ENEMY_SIZES, RELIC_KINDS, AI_TYPES, ROW_TEMPLATES,
  RUN_STATS as V1_RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS, COND_OPS,
} from '../constants.js';
import { applyTuning } from './tuning.js';
import { jackpotLine, jackpotPart, JACKPOT_EDIT_KEYS } from './migrate.js';

export { DEFAULT_CONSTANTS_V2 };

const REQUIRED_FILES = [
  ['coins', 'coins'], ['species', 'species'], ['relics', 'relics'], ['items', 'items'], ['enemies', 'enemies'],
  ['bosses', 'bosses'], ['events', 'events'], ['acts', 'acts'],
];
const KNOWN_KEYS = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'assets_manifest', 'constants', 'tuning'];
const COUNT_TARGETS = { coins: 90, relics: 60, items: 15, events: 25, species: 6, achievements: 30, enemies: 43, bosses: 12 };
const FACE_KEYS = ['H', 'T'];
const UP_KEYS = ['H', 'T', 'heads'];
const UP_FACE_KEYS = ['heat', 'instant', 'payout', 'text'];
const REMOVED_COIN_FIELDS = ['cost', 'trip', 'edge', 'retain'];
const ACH_REWARD_TYPES = ['species', 'coin', 'relic', 'avatar', 'title'];
const ACH_SCOPES = ['run', 'combat', 'turn', 'account'];

function err(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isInteger(v);
const isStr = (v) => typeof v === 'string';
const prefixOf = (id) => id.slice(0, id.indexOf('_'));

function deepFreeze(v) {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const k of Object.keys(v)) deepFreeze(v[k]);
  }
  return v;
}

// effect 트리 순회(if/repeat 내부 포함)
function hasOp(list, op) {
  if (!Array.isArray(list)) return false;
  return list.some((e) => isObj(e) && (e.op === op || hasOp(e.then, op) || hasOp(e.else, op) || hasOp(e.effects, op)));
}

// 선택 대기를 만드는 효과(select:'choose'·flip choose) 가 있는가 — 저주 효과에는 금지(CURSE_CHOOSE)
function hasChoose(list) {
  if (!Array.isArray(list)) return false;
  return list.some((e) => isObj(e) && ((e.op === 'vanishCoin' && (e.select ?? 'choose') === 'choose' && (e.from ?? 'hand') !== 'self')
    || (e.op === 'flip' && e.target === 'choose') || hasChoose(e.then) || hasChoose(e.else) || hasChoose(e.effects)));
}

// §15.2 코인 유형. coin.type 이 있으면 우선. 기본 면 H·T 기준(강화는 유형을 바꾸지 않는다).
export function coinType(coin) {
  if (coin.type) return coin.type;
  const H = coin.faces.H;
  const T = coin.faces.T;
  const hH = H.heat ?? 0;
  const hT = T.heat ?? 0;
  if (hH >= 2 || hT >= 2) return 'gamble';
  if (hH === 0 && hT === 0 && !hasOp(H.instant, 'heat') && !hasOp(T.instant, 'heat')) return 'safe';
  return 'prep';
}

// ═════════════════════════ 검증 ═════════════════════════

export function validateContent(raw) {
  const errors = [];
  const warnings = [];
  const push = (list, code, file, id, path, msg) => list.push({ code, file, id: id ?? null, path: path ?? '', msg: msg ?? code });
  const E = (code, file, id, path, msg) => push(errors, code, file, id, path, msg);
  const W = (code, file, id, path, msg) => push(warnings, code, file, id, path, msg);

  if (!isObj(raw)) {
    E('MISSING_FILE', '', null, '', 'RawContent 가 객체가 아니다');
    return { ok: false, errors, warnings };
  }

  const lists = {};
  for (const [file, key] of REQUIRED_FILES) {
    const f = raw[file];
    if (!isObj(f) || !Array.isArray(f[key])) E('MISSING_FILE', file, null, '', `${file}.${key} 배열 필요`);
    else lists[file] = f[key];
  }
  if (isObj(raw.enemies) && Array.isArray(raw.enemies.enemies) && !isObj(raw.enemies.encounters)) {
    E('MISSING_FILE', 'enemies', null, 'encounters', 'encounters 객체 필요');
  }
  if (isObj(raw.acts) && Array.isArray(raw.acts.acts) && !Array.isArray(raw.acts.doses)) E('MISSING_FILE', 'acts', null, 'doses', 'doses 배열 필요');
  let achList = [];
  const hasAch = raw.achievements !== undefined;
  if (hasAch) {
    if (!isObj(raw.achievements) || !Array.isArray(raw.achievements.achievements)) E('MISSING_FILE', 'achievements', null, '', 'achievements 배열 필요');
    else achList = raw.achievements.achievements;
  }
  if (errors.length) return { ok: false, errors, warnings };

  const coins = lists.coins;
  const species = lists.species;
  const relics = lists.relics;
  const items = lists.items;
  const enemies = lists.enemies;
  const bosses = lists.bosses;
  const events = lists.events;
  const acts = lists.acts;
  const doses = raw.acts.doses;
  const encounters = raw.enemies.encounters;
  const manifest = isObj(raw.assets_manifest) && Array.isArray(raw.assets_manifest.assets) ? raw.assets_manifest : null;

  const idOf = (x) => (isObj(x) && isStr(x.id) ? x.id : null);
  const coinMap = new Map(coins.filter((c) => idOf(c)).map((c) => [c.id, c]));
  const speciesSet = new Set(species.map(idOf));
  const relicMap = new Map(relics.filter((r) => idOf(r)).map((r) => [r.id, r]));
  const itemSet = new Set(items.map(idOf));
  const enemySet = new Set([...enemies, ...bosses].map(idOf));
  const achSet = new Set(achList.map(idOf));
  const assetIds = manifest ? new Set(manifest.assets.map((a) => a.id)) : null;

  function checkId(file, x, index, expectedPrefix) {
    if (!isObj(x)) { E('BAD_TYPE', file, null, `[${index}]`, '항목이 객체가 아니다'); return false; }
    if (!isStr(x.id)) { E('MISSING_FIELD', file, null, `[${index}].id`, 'id 필요'); return false; }
    if (!ID_RE.test(x.id)) { E('BAD_ID_FORMAT', file, x.id, 'id', 'ID 형식 위반'); return false; }
    if (expectedPrefix && prefixOf(x.id) !== expectedPrefix) E('BAD_PREFIX', file, x.id, 'id', `접두 ${expectedPrefix}_ 필요`);
    return true;
  }
  function checkDup(file, list) {
    const seen = new Set();
    for (const x of list) {
      if (!isObj(x) || !isStr(x.id)) continue;
      if (seen.has(x.id)) E('DUPLICATE_ID', file, x.id, 'id', '중복 ID');
      seen.add(x.id);
    }
  }
  function req(file, id, obj, key, type, path = key) {
    const v = obj[key];
    if (v === undefined || v === null) { E('MISSING_FIELD', file, id, path, `${path} 필요`); return false; }
    const ok = type === 'int' ? isInt(v) : type === 'string' ? isStr(v) : type === 'array' ? Array.isArray(v) : type === 'object' ? isObj(v) : true;
    if (!ok) { E('BAD_TYPE', file, id, path, `${path} 타입 불일치(${type})`); return false; }
    return true;
  }
  function range(file, id, v, lo, hi, path) {
    if (!isInt(v)) { E('BAD_TYPE', file, id, path, `${path} 는 정수`); return; }
    if (v < lo || v > hi) E('BAD_RANGE', file, id, path, `${path} ∈ [${lo},${hi}]`);
  }
  function enumCheck(file, id, v, list, path) {
    if (!list.includes(v)) E('BAD_ENUM', file, id, path, `${path} 열거 밖: ${v}`);
  }
  function effects(file, id, list, stage, path) {
    if (!Array.isArray(list)) { E('BAD_TYPE', file, id, path, `${path} 는 배열`); return; }
    list.forEach((e, k) => {
      for (const x of validateEffect(e, { stage, file, id, path: `${path}[${k}]` })) errors.push(x);
    });
    walkRefs(file, id, list, path);
  }
  function cond(file, id, c, path, ai = false) {
    for (const x of validateCond(c, { file, id, path, ai })) errors.push(x);
    walkCondRefs(file, id, c, path);
  }
  function trigger(file, id, list, owner, path) {
    if (!Array.isArray(list)) { E('BAD_TYPE', file, id, path, `${path} 는 배열`); return; }
    list.forEach((t, k) => {
      for (const x of validateTrigger(t, { owner, file, id, path: `${path}[${k}]` })) errors.push(x);
      if (isObj(t) && Array.isArray(t.effects)) walkRefs(file, id, t.effects, `${path}[${k}].effects`);
    });
  }
  function modifiers(file, id, m, path = 'modifiers', allowed = MODIFIER_KEYS) {
    if (!isObj(m)) { E('BAD_TYPE', file, id, path, `${path} 는 객체`); return; }
    for (const k of Object.keys(m)) if (!allowed.includes(k)) E('BAD_ENUM', file, id, `${path}.${k}`, `알 수 없는 수정자 키: ${k}`);
  }
  function unlockRef(file, id, u) {
    if (u === undefined) return;
    if (!isObj(u)) { E('BAD_TYPE', file, id, 'unlock', 'unlock 은 객체'); return; }
    if (u.ach !== undefined && hasAch && !achSet.has(u.ach)) E('UNKNOWN_REF', file, id, 'unlock.ach', `없는 업적: ${u.ach}`);
  }
  function asset(file, id, artId, path, isCoin = false) {
    if (!assetIds || !isStr(artId)) return;
    const ok = assetIds.has(artId) || (isCoin && assetIds.has(`${artId}_h`) && assetIds.has(`${artId}_t`));
    if (!ok) W('MISSING_ASSET', file, id, path, `에셋 없음: ${artId}`);
  }

  function walkRefs(file, id, list, path) {
    if (!Array.isArray(list)) return;
    list.forEach((e, k) => {
      if (!isObj(e)) return;
      const p = `${path}[${k}]`;
      switch (e.op) {
        case 'addCoin':
          if (isStr(e.coin) && e.coin !== 'randomPool' && e.coin !== 'randomCurse' && !coinMap.has(e.coin)) E('UNKNOWN_REF', file, id, `${p}.coin`, `없는 코인: ${e.coin}`);
          break;
        case 'summon':
          if (isStr(e.enemy) && !enemySet.has(e.enemy)) E('UNKNOWN_REF', file, id, `${p}.enemy`, `없는 적: ${e.enemy}`);
          break;
        case 'relic':
          if (e.id !== undefined && !relicMap.has(e.id)) E('UNKNOWN_REF', file, id, `${p}.id`, `없는 유물: ${e.id}`);
          break;
        case 'item':
          if (e.id !== undefined && !itemSet.has(e.id)) E('UNKNOWN_REF', file, id, `${p}.id`, `없는 소모품: ${e.id}`);
          break;
        case 'combat':
          if (Array.isArray(e.encounter)) {
            e.encounter.forEach((en, i) => { if (!enemySet.has(en)) E('UNKNOWN_REF', file, id, `${p}.encounter[${i}]`, `없는 적: ${en}`); });
          }
          break;
        case 'if':
          walkCondRefs(file, id, e.cond, `${p}.cond`);
          walkRefs(file, id, e.then, `${p}.then`);
          walkRefs(file, id, e.else, `${p}.else`);
          break;
        case 'repeat':
          walkRefs(file, id, e.effects, `${p}.effects`);
          break;
        default:
      }
    });
  }
  function walkCondRefs(file, id, c, path) {
    if (!isObj(c)) return;
    if (isStr(c.var)) {
      const m = /^hasRelic:(.+)$/.exec(c.var);
      if (m && !relicMap.has(m[1])) E('UNKNOWN_REF', file, id, `${path}.var`, `없는 유물: ${m[1]}`);
    }
    for (const key of ['all', 'any']) if (Array.isArray(c[key])) c[key].forEach((x, k) => walkCondRefs(file, id, x, `${path}.${key}[${k}]`));
    if (c.not !== undefined) walkCondRefs(file, id, c.not, `${path}.not`);
  }

  // ── 코인 ──
  function heatField(id, part, path) {
    if (part.heat === undefined) return;
    if (!isInt(part.heat) || part.heat < 0 || part.heat > 3) E('BAD_HEAT', 'coins', id, `${path}.heat`, `${path}.heat 는 0..3 정수`);
  }
  // 전략 태그 체계(D4): 코인 중 하나라도 strat 을 가지면 전부 가져야 한다(없으면 보정 꺼진 구 데이터)
  const stratAware = coins.some((c) => isObj(c) && c.strat !== undefined);
  checkDup('coins', coins);
  coins.forEach((c, i) => {
    if (!checkId('coins', c, i)) return;
    const id = c.id;
    const p = prefixOf(id);
    if (COIN_PREFIX_RARITY[p]) {
      if (c.rarity !== COIN_PREFIX_RARITY[p]) E('BAD_PREFIX', 'coins', id, 'rarity', `접두 ${p} ↔ rarity ${COIN_PREFIX_RARITY[p]}`);
      if (c.species !== null && c.species !== undefined) E('BAD_PREFIX', 'coins', id, 'species', '공용 코인은 species null');
    } else if (SPECIES_PREFIX[p]) {
      if (c.species !== SPECIES_PREFIX[p]) E('BAD_PREFIX', 'coins', id, 'species', `접두 ${p} ↔ species ${SPECIES_PREFIX[p]}`);
    } else E('BAD_PREFIX', 'coins', id, 'id', `코인 접두가 아니다: ${p}`);
    for (const k of REMOVED_COIN_FIELDS) if (c[k] !== undefined) E('REMOVED_FIELD', 'coins', id, k, `v2 에서 삭제된 필드: ${k}`);
    req('coins', id, c, 'name', 'string');
    if (req('coins', id, c, 'rarity', 'string')) enumCheck('coins', id, c.rarity, RARITIES, 'rarity');
    if (c.species !== null && c.species !== undefined) {
      if (!isStr(c.species)) E('BAD_TYPE', 'coins', id, 'species', 'species 는 문자열|null');
      else if (!speciesSet.has(c.species)) E('UNKNOWN_REF', 'coins', id, 'species', `없는 종족: ${c.species}`);
    }
    if (req('coins', id, c, 'heads', 'int')) range('coins', id, c.heads, 20, 80, 'heads');
    if (c.jackpot !== undefined) range('coins', id, c.jackpot, 0, 50, 'jackpot');
    if (req('coins', id, c, 'tags', 'array')) {
      if (c.tags.length < 1 || c.tags.length > 3 || c.tags.some((t) => !TAGS.includes(t)) || new Set(c.tags).size !== c.tags.length) {
        E('BAD_TAG', 'coins', id, 'tags', '태그는 1~3개, TAGS 안');
      }
    }
    if (c.vanish !== undefined && typeof c.vanish !== 'boolean') E('BAD_TYPE', 'coins', id, 'vanish', 'vanish 는 불리언');
    if (c.type !== undefined && !COIN_TYPES.includes(c.type)) E('BAD_TYPE', 'coins', id, 'type', `type 은 ${COIN_TYPES.join('|')}`);
    req('coins', id, c, 'art', 'string');
    asset('coins', id, c.art, 'art', true);
    unlockRef('coins', id, c.unlock);
    // D4(F6): 전략 태그(주·보조)·직업 코인 표지
    if (stratAware) {
      if (!Array.isArray(c.strat) || c.strat.length < 1) E('STRAT_MISSING', 'coins', id, 'strat', 'strat(전략 태그 1~2개) 필요');
      else if (c.strat.length > 2 || c.strat.some((t) => !STRAT_TAGS.includes(t)) || new Set(c.strat).size !== c.strat.length) {
        E('STRAT_ENUM', 'coins', id, 'strat', `strat 은 ${STRAT_TAGS.join('|')} 중 서로 다른 1~2개`);
      }
    }
    if (c.job !== undefined && typeof c.job !== 'boolean') E('BAD_TYPE', 'coins', id, 'job', 'job 은 불리언');
    if (c.job === true) {
      const jcs = species.find((x) => x.id === c.species)?.jobClasses ?? [];
      if (!isStr(c.species) || !Array.isArray(c.strat) || c.jobClass !== `${c.species}:${c.strat[0]}` || !jcs.some((j) => j.tag === c.strat[0])) {
        E('JOB_CLASS_MISMATCH', 'coins', id, 'jobClass', 'job 코인은 jobClass "<종족>:<주 태그>" 이고 그 종족 직업군 태그 안');
      }
    } else if (c.jobClass !== undefined && c.jobClass !== null) E('JOB_CLASS_MISMATCH', 'coins', id, 'jobClass', 'jobClass 는 job:true 일 때만');

    if (!isObj(c.faces)) E('MISSING_FIELD', 'coins', id, 'faces', 'faces 필요');
    else {
      for (const k of Object.keys(c.faces)) {
        if (k === 'E') E('FACE_E', 'coins', id, 'faces.E', 'v2 에는 E 면이 없다');
        else if (!FACE_KEYS.includes(k)) E('BAD_ENUM', 'coins', id, `faces.${k}`, '면 키는 H,T');
      }
      for (const f of FACE_KEYS) {
        const def = c.faces[f];
        if (def === undefined) { E('FACE_MISSING', 'coins', id, `faces.${f}`, `faces.${f} 필요`); continue; }
        if (!isObj(def) || !isStr(def.text)) { E('FACE_MISSING', 'coins', id, `faces.${f}`, 'FaceDef 에 text 필요'); continue; }
        if (def.heat === undefined) E('BAD_HEAT', 'coins', id, `faces.${f}.heat`, 'heat 필요(0..3 정수)');
        else heatField(id, def, `faces.${f}`);
        for (const stage of [['instant', 'I'], ['payout', 'P']]) {
          if (def[stage[0]] === undefined) continue;
          effects('coins', id, def[stage[0]], stage[1], `faces.${f}.${stage[0]}`);
        }
      }
    }
    // CURSE_V2: 저주 코인 필드(curse.timing/mode/effects) — 저주만 가지며 저주는 반드시 가진다
    if (c.rarity === 'curse') {
      if (!Array.isArray(c.tags) || !c.tags.includes('curse')) E('CURSE_TAG', 'coins', id, 'tags', '저주 코인은 tags 에 curse 필요');
      if (!isObj(c.curse)) E('CURSE_FIELD', 'coins', id, 'curse', '저주 코인은 curse {timing,mode} 필요');
      else {
        enumCheck('coins', id, c.curse.timing, CURSE_TIMINGS, 'curse.timing');
        enumCheck('coins', id, c.curse.mode, CURSE_MODES, 'curse.mode');
        if (c.curse.effects !== undefined) effects('coins', id, c.curse.effects, 'T', 'curse.effects');
        if (c.curse.mode === 'fixed') {
          if (!Array.isArray(c.curse.effects) || c.curse.effects.length === 0) E('CURSE_FIELD', 'coins', id, 'curse.effects', '고정형 저주는 effects 필요');
          for (const f of FACE_KEYS) {
            const d = c.faces?.[f];
            if (d && ((d.instant ?? []).length > 0 || (d.payout ?? []).length > 0)) E('CURSE_FIXED_FACE', 'coins', id, `faces.${f}`, '고정형 저주의 면은 효과가 비어 있어야 한다');
          }
        } else if (c.curse.timing !== 'endTurnHeld' && c.curse.effects !== undefined) {
          E('CURSE_FIELD', 'coins', id, 'curse.effects', 'effects 는 고정형 또는 endTurnHeld 만');
        }
        const lists = [c.curse.effects, ...FACE_KEYS.flatMap((f) => [c.faces?.[f]?.instant, c.faces?.[f]?.payout])];
        if (lists.some((l) => hasChoose(l))) E('CURSE_CHOOSE', 'coins', id, 'curse', '저주의 면·효과에 선택(choose)을 쓸 수 없다');
      }
    } else {
      if (c.curse !== undefined) E('CURSE_FIELD', 'coins', id, 'curse', '저주가 아닌 코인에 curse 필드 금지');
      if (Array.isArray(c.tags) && c.tags.includes('curse')) E('CURSE_TAG', 'coins', id, 'tags', 'curse 태그는 저주 코인만');
    }
    if (c.rarity === 'curse' && (c.up !== undefined || (c.species !== null && c.species !== undefined))) {
      E('CURSE_UP', 'coins', id, c.up !== undefined ? 'up' : 'species', '저주는 up·species 금지');
    }
    if (c.up !== undefined && c.rarity !== 'curse') {
      if (!isObj(c.up)) E('BAD_TYPE', 'coins', id, 'up', 'up 은 객체');
      else {
        for (const k of Object.keys(c.up)) {
          if (k === 'E') { E('FACE_E', 'coins', id, 'up.E', 'v2 에는 E 면이 없다'); continue; }
          if (k === 'cost' || k === 'edge') { E('REMOVED_FIELD', 'coins', id, `up.${k}`, `v2 에서 삭제된 필드: up.${k}`); continue; }
          if (!UP_KEYS.includes(k)) { E('UP_SHAPE', 'coins', id, `up.${k}`, `up 키 허용 밖: ${k}`); continue; }
          if (k === 'heads') range('coins', id, c.up.heads, 20, 80, 'up.heads');
          else {
            const part = c.up[k];
            if (!isObj(part)) { E('UP_SHAPE', 'coins', id, `up.${k}`, '면 부분 정의는 객체'); continue; }
            for (const pk of Object.keys(part)) if (!UP_FACE_KEYS.includes(pk)) E('UP_SHAPE', 'coins', id, `up.${k}.${pk}`, `면 부분 키 허용 밖: ${pk}`);
            heatField(id, part, `up.${k}`);
            if (part.instant !== undefined) effects('coins', id, part.instant, 'I', `up.${k}.instant`);
            if (part.payout !== undefined) effects('coins', id, part.payout, 'P', `up.${k}.payout`);
          }
        }
      }
    }
    // FX76: 잭팟 편집(jackpotEdit) — omit 는 실제로 있는 효과를 가리켜야 하고(오타 방지), add 는 보통 효과 검사
    if (c.jackpotEdit !== undefined) {
      const je = c.jackpotEdit;
      if (!isObj(je)) E('BAD_TYPE', 'coins', id, 'jackpotEdit', 'jackpotEdit 는 객체');
      else {
        for (const k of Object.keys(je)) if (!JACKPOT_EDIT_KEYS.includes(k)) E('JACKPOT_EDIT', 'coins', id, `jackpotEdit.${k}`, `jackpotEdit 키는 ${JACKPOT_EDIT_KEYS.join('|')}`);
        if (je.flip !== undefined && je.flip !== 'tails') E('JACKPOT_EDIT', 'coins', id, 'jackpotEdit.flip', "flip 은 'tails'");
        if (je.omit !== undefined) {
          if (!Array.isArray(je.omit)) E('JACKPOT_EDIT', 'coins', id, 'jackpotEdit.omit', 'omit 은 배열');
          else je.omit.forEach((o, i) => {
            if (!isObj(o) || (o.face !== undefined && !FACE_KEYS.includes(o.face))) { E('JACKPOT_EDIT', 'coins', id, `jackpotEdit.omit[${i}]`, 'omit 항목은 {face?:H|T, op?, status?, target?, from?}'); return; }
            const faceList = (f) => [c.faces?.[f], c.up?.[f]].flatMap((d) => [...(d?.instant ?? []), ...(d?.payout ?? [])]);
            const pool = (o.face ? [o.face] : FACE_KEYS).flatMap(faceList);
            const hit = pool.some((e) => ['op', 'status', 'target', 'from'].every((k) => o[k] === undefined || o[k] === e[k]));
            if (!hit) E('JACKPOT_EDIT', 'coins', id, `jackpotEdit.omit[${i}]`, `omit 이 가리키는 효과가 면에 없다: ${JSON.stringify(o)}`);
          });
        }
        if (je.add !== undefined) {
          if (!isObj(je.add)) E('JACKPOT_EDIT', 'coins', id, 'jackpotEdit.add', 'add 는 {instant?, payout?}');
          else {
            if (je.add.instant !== undefined) effects('coins', id, je.add.instant, 'I', 'jackpotEdit.add.instant');
            if (je.add.payout !== undefined) effects('coins', id, je.add.payout, 'P', 'jackpotEdit.add.payout');
          }
        }
        if (je.rule !== undefined && !isStr(je.rule)) E('BAD_TYPE', 'coins', id, 'jackpotEdit.rule', 'rule 은 문자열(조정 원칙 ID)');
      }
    }
  });

  // ── 종족 ──
  checkDup('species', species);
  species.forEach((s, i) => {
    if (!checkId('species', s, i, 'SP')) return;
    const id = s.id;
    req('species', id, s, 'name', 'string');
    if (req('species', id, s, 'maxHp', 'int')) range('species', id, s.maxHp, 50, 100, 'maxHp');
    if (req('species', id, s, 'relic', 'string')) {
      const r = relicMap.get(s.relic);
      if (!r) E('UNKNOWN_REF', 'species', id, 'relic', `없는 유물: ${s.relic}`);
      else if (r.kind !== 'starter' || r.species !== id) E('STARTER_RELIC', 'species', id, 'relic', '시작 유물은 kind:starter·species 일치');
    }
    if (req('species', id, s, 'pouch', 'array')) {
      let total = 0;
      const own = Object.keys(SPECIES_PREFIX).filter((k) => SPECIES_PREFIX[k] === id);
      s.pouch.forEach((e, k) => {
        if (!isObj(e) || !isStr(e.id) || !isInt(e.count)) { E('BAD_TYPE', 'species', id, `pouch[${k}]`, 'pouch 항목은 {id,count}'); return; }
        total += e.count;
        if (!coinMap.has(e.id)) { E('UNKNOWN_REF', 'species', id, `pouch[${k}].id`, `없는 코인: ${e.id}`); return; }
        const p = prefixOf(e.id);
        if (p !== 'BAS' && !own.includes(p)) E('POUCH_COIN', 'species', id, `pouch[${k}].id`, '주머니 코인은 BAS_ 또는 자기 종족 접두');
      });
      // START1: v2 데이터는 8(잽4·방패3·특화1, 테스트가 못 박음). v1 에서 메모리 이전한 콘텐츠는 옛 10 이라 8~10 을 받는다.
      if (total < 8 || total > 10) E('POUCH_SIZE', 'species', id, 'pouch', `주머니 합 ${total} ∉ 8~10`);
    }
    if (stratAware && (!Array.isArray(s.jobClasses) || s.jobClasses.length !== 2)) E('JOB_CLASSES', 'species', id, 'jobClasses', 'jobClasses 는 정확히 2개 {tag,name,line,feel}');
    else if (stratAware) {
      s.jobClasses.forEach((j, k) => {
        if (!isObj(j) || !STRAT_TAGS.includes(j.tag) || !isStr(j.name) || !isStr(j.line)) E('JOB_CLASSES', 'species', id, `jobClasses[${k}]`, '직업군은 {tag(STRAT_TAGS), name, line}');
      });
      if (s.jobClasses[0]?.tag === s.jobClasses[1]?.tag) E('JOB_CLASSES', 'species', id, 'jobClasses', '직업군 태그는 서로 달라야 한다');
    }
    if (s.modifiers !== undefined) modifiers('species', id, s.modifiers);
    if (s.triggers !== undefined) trigger('species', id, s.triggers, 's', 'triggers');
    unlockRef('species', id, s.unlock);
    asset('species', id, s.sprite, 'sprite');
    asset('species', id, s.portrait, 'portrait');
  });

  // ── 유물 ──
  checkDup('relics', relics);
  relics.forEach((r, i) => {
    if (!checkId('relics', r, i, 'REL')) return;
    const id = r.id;
    req('relics', id, r, 'name', 'string');
    if (req('relics', id, r, 'kind', 'string')) enumCheck('relics', id, r.kind, RELIC_KINDS, 'kind');
    req('relics', id, r, 'art', 'string');
    if (r.rarity !== undefined) enumCheck('relics', id, r.rarity, RELIC_RARITIES, 'rarity');
    asset('relics', id, r.art, 'art');
    if (r.kind === 'starter') {
      if (!isStr(r.species)) E('STARTER_RELIC', 'relics', id, 'species', 'starter 유물은 species 필요');
      else if (!speciesSet.has(r.species)) E('UNKNOWN_REF', 'relics', id, 'species', `없는 종족: ${r.species}`);
    }
    if (r.modifiers !== undefined) modifiers('relics', id, r.modifiers);
    if (r.triggers !== undefined) trigger('relics', id, r.triggers, 'r', 'triggers');
    if (r.manual !== undefined) {
      if (!isObj(r.manual)) E('BAD_TYPE', 'relics', id, 'manual', 'manual 은 객체');
      else {
        req('relics', id, r.manual, 'label', 'string', 'manual.label');
        if (req('relics', id, r.manual, 'perCombat', 'int', 'manual.perCombat') && r.manual.perCombat < 1) E('BAD_RANGE', 'relics', id, 'manual.perCombat', 'perCombat ≥ 1');
        effects('relics', id, r.manual.effects, 'M', 'manual.effects');
      }
    }
    unlockRef('relics', id, r.unlock);
  });

  // ── 소모품 ──
  checkDup('items', items);
  items.forEach((it, i) => {
    if (!checkId('items', it, i, 'ITM')) return;
    const id = it.id;
    req('items', id, it, 'name', 'string');
    req('items', id, it, 'art', 'string');
    asset('items', id, it.art, 'art');
    if (req('items', id, it, 'price', 'int')) range('items', id, it.price, 40, 60, 'price');
    if (it.target !== undefined) enumCheck('items', id, it.target, ['none', 'tableCoin'], 'target');
    if (req('items', id, it, 'effects', 'array')) effects('items', id, it.effects, 'ITEM', 'effects');
  });

  // ── 적·보스 ──
  checkDup('enemies', [...enemies, ...bosses]);
  const allEnemies = [['enemies', enemies], ['bosses', bosses]];
  const KIND_PREFIX = { normal: 'EN', elite: 'EL', boss: 'BOSS' };
  for (const [file, list] of allEnemies) {
    list.forEach((e, i) => {
      if (!isObj(e) || !isStr(e.id)) { checkId(file, e, i); return; }
      if (!ID_RE.test(e.id)) { E('BAD_ID_FORMAT', file, e.id, 'id', 'ID 형식 위반'); return; }
      const id = e.id;
      if (req(file, id, e, 'kind', 'string')) {
        enumCheck(file, id, e.kind, ENEMY_KINDS, 'kind');
        if (KIND_PREFIX[e.kind] && prefixOf(id) !== KIND_PREFIX[e.kind]) E('BAD_PREFIX', file, id, 'id', `kind ${e.kind} ↔ 접두 ${KIND_PREFIX[e.kind]}_`);
      }
      req(file, id, e, 'name', 'string');
      if (req(file, id, e, 'hp', 'int') && e.hp < 1) E('BAD_RANGE', file, id, 'hp', 'hp ≥ 1');
      if (e.act !== undefined) range(file, id, e.act, 0, 4, 'act');
      if (req(file, id, e, 'size', 'string')) enumCheck(file, id, e.size, ENEMY_SIZES, 'size');
      req(file, id, e, 'art', 'string');
      asset(file, id, e.art, 'art');
      if (e.portrait !== undefined) asset(file, id, e.portrait, 'portrait');
      for (const [k, s] of (Array.isArray(e.immune) ? e.immune : []).entries()) {
        const code = statusErrorCode(s);
        if (code) E(code, file, id, `immune[${k}]`, `상태 오류: ${s}`);
      }
      if (e.modifiers !== undefined) modifiers(file, id, e.modifiers, 'modifiers', ['damageTakenPct']);
      if (e.party !== undefined) {
        if (!Array.isArray(e.party)) E('BAD_TYPE', file, id, 'party', 'party 는 배열');
        else e.party.forEach((m, k) => { if (!enemySet.has(m)) E('UNKNOWN_REF', file, id, `party[${k}]`, `없는 개체: ${m}`); });
      }
      const moves = isObj(e.moves) ? e.moves : null;
      if (!moves) E('MISSING_FIELD', file, id, 'moves', 'moves 필요');
      else {
        for (const [mid, m] of Object.entries(moves)) {
          if (!isObj(m) || !isStr(m.name)) { E('BAD_TYPE', file, id, `moves.${mid}`, 'move 는 {name, effects}'); continue; }
          effects(file, id, m.effects, 'B', `moves.${mid}.effects`);
        }
      }
      if (e.triggers !== undefined) trigger(file, id, e.triggers, 'e', 'triggers');
      if (e.ai === undefined) E('MISSING_FIELD', file, id, 'ai', 'ai 필요');
      else if (moves) checkAi(file, id, e.ai, moves, 'ai');
    });
  }
  function checkAi(file, id, ai, moves, path) {
    if (!isObj(ai) || !AI_TYPES.includes(ai.type)) { E('BAD_ENUM', file, id, `${path}.type`, 'AI type 열거 밖'); return; }
    const missing = (m, p) => { if (!Object.hasOwn(moves, m)) E('AI_MOVE_MISSING', file, id, p, `없는 move: ${m}`); };
    if (ai.type === 'sequence') {
      if (!Array.isArray(ai.moves)) { E('BAD_TYPE', file, id, `${path}.moves`, 'moves 는 배열'); return; }
      ai.moves.forEach((m, k) => missing(m, `${path}.moves[${k}]`));
      if (ai.startIndex !== undefined && !(isInt(ai.startIndex) && ai.startIndex >= 0 && ai.startIndex < ai.moves.length)) {
        E('AI_MOVE_MISSING', file, id, `${path}.startIndex`, 'startIndex 범위 밖');
      }
    } else if (ai.type === 'weighted') {
      if (!Array.isArray(ai.moves)) { E('BAD_TYPE', file, id, `${path}.moves`, 'moves 는 배열'); return; }
      ai.moves.forEach((m, k) => missing(isObj(m) ? m.id : m, `${path}.moves[${k}].id`));
    } else if (ai.type === 'phased') {
      if (!Array.isArray(ai.phases) || ai.phases.length === 0) { E('BAD_TYPE', file, id, `${path}.phases`, 'phases 는 비어 있지 않은 배열'); return; }
      ai.phases.forEach((ph, k) => {
        const pp = `${path}.phases[${k}]`;
        if (!isObj(ph)) { E('BAD_TYPE', file, id, pp, 'phase 는 객체'); return; }
        if (ph.until !== undefined) cond(file, id, ph.until, `${pp}.until`, true);
        if (ph.onEnter !== undefined) effects(file, id, ph.onEnter, 'B', `${pp}.onEnter`);
        checkAi(file, id, ph.ai, moves, `${pp}.ai`);
      });
      if (ai.phases.at(-1)?.until !== undefined) E('PHASE_LAST_UNTIL', file, id, `${path}.phases[${ai.phases.length - 1}].until`, '마지막 단계에 until 금지');
    } else if (ai.type === 'reactive') {
      if (!Array.isArray(ai.rules)) { E('BAD_TYPE', file, id, `${path}.rules`, 'rules 는 배열'); return; }
      ai.rules.forEach((r, k) => {
        if (!isObj(r)) { E('BAD_TYPE', file, id, `${path}.rules[${k}]`, 'rule 은 객체'); return; }
        cond(file, id, r.when, `${path}.rules[${k}].when`, true);
        missing(r.move, `${path}.rules[${k}].move`);
      });
      checkAi(file, id, ai.fallback, moves, `${path}.fallback`);
    }
  }

  // ── 인카운터 ──
  const actNums = acts.map((a) => (isObj(a) ? a.n : null));
  for (const n of actNums) {
    if (isInt(n) && !isObj(encounters[String(n)])) E('UNKNOWN_REF', 'enemies', null, `encounters.${n}`, `막 ${n} 인카운터 없음`);
  }
  for (const [key, tbl] of Object.entries(encounters)) {
    const path = `encounters.${key}`;
    if (!actNums.includes(Number(key))) E('UNKNOWN_REF', 'enemies', null, path, `없는 막: ${key}`);
    if (!isObj(tbl)) { E('BAD_TYPE', 'enemies', null, path, '인카운터 표는 객체'); continue; }
    for (const slot of ['weak', 'strong', 'elite']) {
      if (!Array.isArray(tbl[slot])) { E('MISSING_FIELD', 'enemies', null, `${path}.${slot}`, `${slot} 배열 필요`); continue; }
      tbl[slot].forEach((combo, k) => {
        if (!Array.isArray(combo) || combo.length < 1 || combo.length > 3) E('BAD_RANGE', 'enemies', null, `${path}.${slot}[${k}]`, '조합 길이 ∈ [1,3]');
        if (Array.isArray(combo)) combo.forEach((en, j) => { if (!enemySet.has(en)) E('UNKNOWN_REF', 'enemies', null, `${path}.${slot}[${k}][${j}]`, `없는 적: ${en}`); });
      });
    }
    if (!Array.isArray(tbl.boss)) E('MISSING_FIELD', 'enemies', null, `${path}.boss`, 'boss 배열 필요');
    else {
      if (tbl.boss.length < 1 || tbl.boss.length > 2) E('ACT_BOSSES', 'enemies', null, `${path}.boss`, '막 보스는 1~2');
      tbl.boss.forEach((b, k) => { if (!enemySet.has(b)) E('UNKNOWN_REF', 'enemies', null, `${path}.boss[${k}]`, `없는 보스: ${b}`); });
    }
  }

  // ── 이벤트 ──
  checkDup('events', events);
  events.forEach((ev, i) => {
    if (!checkId('events', ev, i, 'EV')) return;
    const id = ev.id;
    req('events', id, ev, 'name', 'string');
    req('events', id, ev, 'art', 'string');
    asset('events', id, ev.art, 'art');
    if (req('events', id, ev, 'text', 'array') && ev.text.some((t) => !isStr(t))) E('BAD_TYPE', 'events', id, 'text', 'text 는 문자열 배열');
    if (ev.acts !== undefined) {
      if (!Array.isArray(ev.acts)) E('BAD_TYPE', 'events', id, 'acts', 'acts 는 배열');
      else ev.acts.forEach((a, k) => enumCheck('events', id, a, [1, 2, 3, 4], `acts[${k}]`));
    }
    if (!req('events', id, ev, 'choices', 'array')) return;
    if (ev.choices.length < 1) E('MISSING_FIELD', 'events', id, 'choices', '선택지 1개 이상');
    ev.choices.forEach((ch, k) => {
      const p = `choices[${k}]`;
      if (!isObj(ch)) { E('BAD_TYPE', 'events', id, p, '선택지는 객체'); return; }
      req('events', id, ch, 'label', 'string', `${p}.label`);
      if (ch.require !== undefined) cond('events', id, ch.require, `${p}.require`);
      effects('events', id, ch.effects ?? [], 'R', `${p}.effects`);
      if (ch.chance !== undefined) {
        const c = ch.chance;
        if (!isObj(c)) { E('BAD_TYPE', 'events', id, `${p}.chance`, 'chance 는 객체'); return; }
        if (typeof c.p !== 'number') E('BAD_TYPE', 'events', id, `${p}.chance.p`, 'p 는 숫자');
        else if (!(c.p > 0 && c.p < 1)) E('BAD_RANGE', 'events', id, `${p}.chance.p`, 'p ∈ (0,1)');
        effects('events', id, c.effects ?? [], 'R', `${p}.chance.effects`);
        effects('events', id, c.else ?? [], 'R', `${p}.chance.else`);
      }
    });
  });

  // ── 막·도즈 ──
  checkDup('acts', acts);
  acts.forEach((a, i) => {
    if (!checkId('acts', a, i, 'ACT')) return;
    const id = a.id;
    req('acts', id, a, 'title', 'string');
    if (req('acts', id, a, 'n', 'int')) range('acts', id, a.n, 1, 4, 'n');
    const rowsOk = req('acts', id, a, 'rows', 'int');
    if (req('acts', id, a, 'rowTemplates', 'array')) {
      if (rowsOk && a.rowTemplates.length !== a.rows - 1) E('ROW_TEMPLATES', 'acts', id, 'rowTemplates', '길이 ≠ rows−1');
      a.rowTemplates.forEach((t, k) => { if (!ROW_TEMPLATES.includes(t)) E('ROW_TEMPLATES', 'acts', id, `rowTemplates[${k}]`, `템플릿 이름 오류: ${t}`); });
    }
  });
  doses.forEach((d, i) => {
    if (!isObj(d)) { E('BAD_TYPE', 'acts', null, `doses[${i}]`, '도즈는 객체'); return; }
    if (d.modifiers !== undefined) modifiers('acts', null, d.modifiers, `doses[${i}].modifiers`);
    if (d.startCurse !== undefined && !coinMap.has(d.startCurse)) E('UNKNOWN_REF', 'acts', null, `doses[${i}].startCurse`, `없는 코인: ${d.startCurse}`);
    if (d.edgeBase !== undefined) E('REMOVED_FIELD', 'acts', null, `doses[${i}].edgeBase`, 'v2 는 jackpotBase');
  });
  if (doses.some((d, i) => !isObj(d) || d.n !== i + 1)) E('DOSE_SEQUENCE', 'acts', null, 'doses', '도즈 n 은 1..k 연속');

  // ── 업적(v1 통계 이름 그대로) ──
  checkDup('achievements', achList);
  const reward = { species: speciesSet, coin: new Set(coinMap.keys()), relic: new Set(relicMap.keys()) };
  achList.forEach((a, i) => {
    if (!checkId('achievements', a, i, 'ACH')) return;
    const id = a.id;
    req('achievements', id, a, 'name', 'string');
    req('achievements', id, a, 'text', 'string');
    req('achievements', id, a, 'icon', 'string');
    asset('achievements', id, a.icon, 'icon');
    const c = a.cond;
    if (!isObj(c)) E('MISSING_FIELD', 'achievements', id, 'cond', 'cond 필요');
    else if (c.custom !== undefined) enumCheck('achievements', id, c.custom, CUSTOM_CONDS, 'cond.custom');
    else {
      if (!COND_OPS.includes(c.op) || !['>=', '=='].includes(c.op)) E('BAD_COND_OP', 'achievements', id, 'cond.op', `op 는 >= 또는 ==: ${c.op}`);
      if (!isInt(c.value)) E('BAD_TYPE', 'achievements', id, 'cond.value', 'value 는 정수');
      if (!ACH_SCOPES.includes(c.scope)) E('BAD_ENUM', 'achievements', id, 'cond.scope', `scope 열거 밖: ${c.scope}`);
      else if (!(c.scope === 'account' ? ACCOUNT_STATS : V1_RUN_STATS).includes(c.stat)) E('BAD_ENUM', 'achievements', id, 'cond.stat', `stat 이름 밖: ${c.stat}`);
    }
    if (a.reward !== undefined) {
      const r = a.reward;
      if (!isObj(r) || !isStr(r.id)) E('BAD_TYPE', 'achievements', id, 'reward', 'reward 는 {type,id}');
      else if (!ACH_REWARD_TYPES.includes(r.type)) E('BAD_ENUM', 'achievements', id, 'reward.type', `reward.type 열거 밖: ${r.type}`);
      else if (reward[r.type] && !reward[r.type].has(r.id)) E('UNKNOWN_REF', 'achievements', id, 'reward.id', `없는 ${r.type}: ${r.id}`);
    }
  });

  // ── 경고: 수량 ──
  const warnCount = (file, n, target) => { if (n !== target) W('COUNT', file, null, '', `${file} 수량 ${n} ≠ 목표 ${target}`); };
  warnCount('coins', coins.length, COUNT_TARGETS.coins);
  warnCount('relics', relics.length, COUNT_TARGETS.relics);
  warnCount('items', items.length, COUNT_TARGETS.items);
  warnCount('events', events.length, COUNT_TARGETS.events);
  warnCount('species', species.length, COUNT_TARGETS.species);
  warnCount('enemies', enemies.length, COUNT_TARGETS.enemies);
  warnCount('bosses', bosses.length, COUNT_TARGETS.bosses);
  if (hasAch) warnCount('achievements', achList.length, COUNT_TARGETS.achievements);

  return { ok: errors.length === 0, errors, warnings };
}

// ═════════════════════════ 수정자 합산 ═════════════════════════

function aggregate(list) {
  const out = {};
  for (const k of MODIFIER_KEYS) {
    const kind = MODIFIER_COMBINE[k] ?? 'sum';
    const vals = [];
    for (const m of list) if (m && m[k] !== undefined && m[k] !== null) vals.push(m[k]);
    switch (kind) {
      case 'mul': {
        let acc = 100;
        for (const v of vals) if (typeof v === 'number') acc = Math.floor((acc * v) / 100);
        out[k] = acc;
        break;
      }
      case 'pct': {
        let s = 0;
        for (const v of vals) if (typeof v === 'number') s += v;
        out[k] = Math.min(100, Math.max(0, s));
        break;
      }
      case 'delta': {
        const d = { ...MODIFIER_DEFAULTS[k] };
        for (const v of vals) if (isObj(v)) for (const [rk, rv] of Object.entries(v)) if (typeof rv === 'number') d[rk] = (d[rk] ?? 0) + rv;
        out[k] = d;
        break;
      }
      case 'count': {
        let s = 0;
        for (const v of vals) s += v === true ? 1 : typeof v === 'number' ? v : 0;
        out[k] = s;
        break;
      }
      case 'or':
        out[k] = vals.some(Boolean);
        break;
      case 'min': {
        const nums = vals.filter((v) => typeof v === 'number');
        out[k] = nums.length ? Math.min(...nums) : MODIFIER_DEFAULTS[k];
        break;
      }
      default: {
        let s = 0;
        for (const v of vals) if (typeof v === 'number') s += v;
        out[k] = s;
      }
    }
  }
  return out;
}

// ═════════════════════════ Content ═════════════════════════

export function createContent(rawIn, { validate = true, rules } = {}) {
  const raw = applyTuning(rawIn);
  if (rules !== undefined && rules !== null && rules !== 2) throw err('BAD_ARG', 'createContent(v2): rules 는 생략 또는 2');
  if (validate) {
    const res = validateContent(raw);
    if (!res.ok) {
      const e = err('INVALID_CONTENT', `콘텐츠 검증 실패: ${res.errors.slice(0, 5).map((x) => `${x.code}@${x.file}/${x.id}`).join(', ')}`);
      e.errors = res.errors;
      throw e;
    }
  }
  const data = structuredClone(raw);
  const constants = { ...DEFAULT_CONSTANTS_V2, ...(data.constants ?? {}) };
  const tj = data.tuning?.jobBias ?? {};
  const jobBias = { ...JOB_BIAS, ...tj, actScale: { ...JOB_BIAS.actScale, ...(tj.actScale ?? {}) } };
  const coins = data.coins.coins;
  const speciesList = data.species.species;
  const relics = data.relics.relics;
  const items = data.items.items;
  const enemies = data.enemies.enemies;
  const bosses = data.bosses.bosses;
  const events = data.events.events;
  const acts = data.acts.acts;
  const doses = data.acts.doses;
  const achievements = data.achievements?.achievements ?? [];
  const encounters = data.enemies.encounters;
  const manifest = data.assets_manifest ?? null;
  const extra = {};
  for (const k of Object.keys(data)) if (!KNOWN_KEYS.includes(k)) extra[k] = data[k];

  // 로더가 type 을 채운다(데이터에 있으면 우선)
  for (const c of coins) c.type = coinType(c);

  const byId = (list) => new Map(list.map((x) => [x.id, x]));
  const coinMap = byId(coins);
  const speciesMap = byId(speciesList);
  const relicMap = byId(relics);
  const itemMap = byId(items);
  const enemyList = [...enemies, ...bosses];
  const enemyMap = byId(enemyList);
  const eventMap = byId(events);
  const achMap = byId(achievements);
  const assetMap = new Map((manifest?.assets ?? []).map((a) => [a.id, a]));

  const get = (map, kind) => (id) => {
    const v = map.get(id);
    if (v === undefined) throw err('UNKNOWN_ID', `알 수 없는 ${kind} ID: ${id}`);
    return v;
  };
  const getCoin = get(coinMap, '코인');
  const getSpecies = get(speciesMap, '종족');
  const getRelic = get(relicMap, '유물');

  // 직업 코인의 화면용 정보(툴팁 `직업 코인 · 무그의 불장난꾼`): { species, speciesName, name(직업군), tag }
  function jobInfoOf(coin) {
    const sp = speciesMap.get(coin.species);
    const jc = sp?.jobClasses?.find((j) => j.tag === coin.strat?.[0]);
    return sp && jc ? { species: sp.id, speciesName: sp.name, name: jc.name, tag: jc.tag } : null;
  }

  function coinView(inst, { swapAll = false } = {}) {
    const coin = getCoin(inst.id);
    const up = inst.up ?? {};
    const faceFrom = inst.faceFrom ?? {};
    const resolve = (src, f, upFlag) => {
      const base = src.faces[f];
      const part = upFlag ? src.up?.[f] : undefined;
      return {
        heat: part?.heat ?? base.heat ?? 0,
        instant: part?.instant ?? base.instant ?? [],
        payout: part?.payout ?? base.payout ?? [],
        text: part?.text ?? base.text,
        up: upFlag,
        from: src.id,
      };
    };
    const faces = {};
    const jparts = {}; // FX76: 원래 면마다 잭팟 몫(그 면을 가진 코인의 jackpotEdit 적용) — 교환되면 면과 함께 움직인다
    let edited = false;
    for (const f of FACE_KEYS) {
      const src = faceFrom[f] !== undefined ? getCoin(faceFrom[f]) : coin;
      faces[f] = resolve(src, f, up[f] === 1);
      jparts[f] = src.jackpotEdit ? jackpotPart(faces[f], f, src.jackpotEdit) : faces[f];
      if (src.jackpotEdit) edited = true;
    }
    if (Boolean(inst.swapped) !== Boolean(swapAll)) {
      const h = faces.H;
      faces.H = faces.T;
      faces.T = h;
      const j = jparts.H;
      jparts.H = jparts.T;
      jparts.T = j;
    }
    const jadd = Object.keys(faceFrom).length === 0 ? coin.jackpotEdit?.add ?? {} : {}; // 잭팟 전용 추가 효과는 면 이식이 없을 때만
    const jInstant = [...jparts.H.instant, ...jparts.T.instant, ...(jadd.instant ?? [])];
    const jPayout = [...jparts.H.payout, ...jparts.T.payout, ...(jadd.payout ?? [])];
    const jPlain = () => [...faces.H.instant, ...faces.T.instant, ...faces.H.payout, ...faces.T.payout];
    const jackpotFace = { instant: jInstant, payout: jPayout, custom: (edited || jInstant.length + jPayout.length !== jPlain().length) && JSON.stringify([...jInstant, ...jPayout]) !== JSON.stringify(jPlain()) };
    const merged = Boolean(inst.merged);
    return {
      id: coin.id,
      name: coin.name,
      rarity: coin.rarity,
      species: coin.species ?? null,
      heads: (merged ? coin.up?.heads : undefined) ?? coin.heads,
      jackpot: coin.jackpot ?? constants.JACKPOT_BASE,
      tags: [...coin.tags],
      vanish: coin.vanish ?? false,
      type: coin.type,
      merged,
      swapped: Boolean(inst.swapped),
      art: coin.art,
      curse: coin.curse ?? null,
      strat: coin.strat ? [...coin.strat] : [],
      job: coin.job === true,
      jobClass: coin.jobClass ?? null,
      jobInfo: coin.job === true ? jobInfoOf(coin) : null,
      faces,
      jackpotFace, // FX76: 잭팟 때 엔진이 실행하는 효과(기본 = 앞면+뒷면, jackpotEdit 가 있으면 편집 반영) · custom = 기본과 다름
      jackpotText: jackpotLine({ faces, jackpotFace }), // FX44·FX76: 잭팟 분기·잭팟 편집이 있는 코인만 — 엔진이 잭팟 때 하는 일(강화·면 교환 반영), 없으면 ''
    };
  }

  function modifiersFor({ speciesId = null, relics: relicIds = [], dose = 0, extra: extraMods = [] } = {}) {
    const list = [];
    if (speciesId !== null) list.push(getSpecies(speciesId).modifiers);
    for (const r of relicIds) list.push(getRelic(r).modifiers);
    const upto = Math.min(10, Math.max(0, dose));
    let jackpotDelta = 0;
    for (let n = 1; n <= upto; n++) {
      const d = doses.find((x) => x.n === n);
      if (!d) continue;
      list.push(d.modifiers);
      if (d.jackpotBase !== undefined) jackpotDelta += d.jackpotBase - constants.JACKPOT_BASE;
    }
    list.push(...extraMods);
    const m = aggregate(list);
    m.jackpotBonus += jackpotDelta;
    return m;
  }

  function rewardCoinPool({ speciesId, unlockedCoins = [] } = {}) {
    const pool = { common: [], uncommon: [], rare: [] };
    for (const c of coins) {
      if (!Object.hasOwn(pool, c.rarity)) continue;
      const shared = (c.species ?? null) === null && (!c.unlock?.ach || unlockedCoins.includes(c.id));
      const own = speciesId != null && c.species === speciesId;
      if (shared || own) pool[c.rarity].push(c.id);
    }
    return pool;
  }

  function relicPool({ kind, unlockedRelics = [] }) {
    return relics.filter((r) => r.kind === kind && (!r.unlock?.ach || unlockedRelics.includes(r.id))).map((r) => r.id);
  }

  const content = {
    constants,
    jobBias,
    palette: manifest?.palette ?? [],
    extra,
    getCoin,
    hasCoin: (id) => coinMap.has(id),
    listCoins({ rarity, species, tag, type } = {}) {
      return coins.filter((c) => (rarity === undefined || c.rarity === rarity)
        && (species === undefined || (c.species ?? null) === species)
        && (tag === undefined || c.tags.includes(tag))
        && (type === undefined || c.type === type));
    },
    coinView,
    getSpecies,
    listSpecies: () => speciesList.slice(),
    getRelic,
    listRelics: ({ kind, rarity } = {}) => relics.filter((r) => (kind === undefined || r.kind === kind) && (rarity === undefined || (r.rarity ?? 'common') === rarity)),
    relicRarity: (id) => getRelic(id).rarity ?? 'common',
    getItem: get(itemMap, '소모품'),
    listItems: () => items.slice(),
    getEnemy: get(enemyMap, '적'),
    hasEnemy: (id) => enemyMap.has(id),
    listEnemies: ({ kind, act } = {}) => enemyList.filter((e) => (kind === undefined || e.kind === kind) && (act === undefined || e.act === act || e.act === 0)),
    getEncounters(act) {
      const t = encounters[String(act)];
      if (!t) throw err('UNKNOWN_ID', `알 수 없는 막 인카운터: ${act}`);
      return { weak: t.weak, strong: t.strong, elite: t.elite, boss: t.boss };
    },
    getEvent: get(eventMap, '이벤트'),
    listEvents: ({ act } = {}) => events.filter((e) => act === undefined || (e.acts ?? [1, 2, 3]).includes(act)),
    getAct(n) {
      const a = acts.find((x) => x.n === n);
      if (!a) throw err('UNKNOWN_ID', `알 수 없는 막: ${n}`);
      return a;
    },
    listActs: () => acts.slice(),
    getDose(n) {
      if (n === 0) return null;
      const d = doses.find((x) => x.n === n);
      if (!d) throw err('UNKNOWN_ID', `알 수 없는 도즈: ${n}`);
      return d;
    },
    listDoses: () => doses.slice(),
    getAchievement: get(achMap, '업적'),
    listAchievements: () => achievements.slice(),
    getAsset: (id) => assetMap.get(id),
    aggregateModifiers: (list) => aggregate(list),
    modifiersFor,
    rewardCoinPool,
    relicPool,
    rulesVersion: 2,
  };
  deepFreeze(data);
  deepFreeze(constants);
  deepFreeze(jobBias);
  return Object.freeze(content);
}
