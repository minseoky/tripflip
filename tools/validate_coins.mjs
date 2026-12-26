#!/usr/bin/env node
// C1 자체 점검 — data/coins.json · data/species.json
// 실행: node tools/validate_coins.mjs   (의존성 0, 실패 시 exit 1)
// 검사: 수량·ID 규칙·유일성·접두↔희귀도/종족, DSL op 단계(I/P)·status·target·scale·cond,
//       vision 단독, 범위(heads/edge/trip/cost/tags), up 규칙, art ID, text↔수치 일치,
//       GDD §7.1~7.5 표와 ID·이름·비용·앞면% 대조, 종족 주머니·패시브·해금.
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');

const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

// ---------------- 어휘(DATA_SCHEMA §2·§3) ----------------
const TAGS = new Set(['strike', 'guard', 'luck', 'trick', 'combo', 'trip', 'vision', 'edge']);
const STATUS = new Set(['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked',
  'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
const PLAYER_ONLY = new Set(['blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
const ENEMY_ONLY = new Set(['stun', 'marked']);
const TARGETS = new Set(['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']);
const RARITY = new Set(['basic', 'curse', 'common', 'uncommon', 'rare']);
const SPECIES_PREFIX = { GLM: 'SP_glim', MOG: 'SP_moog', CAR: 'SP_carapace', ZIZ: 'SP_zizi', NUL: 'SP_null', ECH: 'SP_echo' };
const RARITY_PREFIX = { BAS: 'basic', CUR: 'curse', COM: 'common', UNC: 'uncommon', RAR: 'rare' };
const SCALE_BY = new Set(['trip', 'luck', 'streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount',
  'block', 'mojo', 'missingHp', 'strength', 'handSize', 'callsLeft', 'stacks']);
const CONSUMABLE = new Set(['trip', 'luck', 'block', 'mojo', 'callsLeft']);
const COND_VARS = new Set([...SCALE_BY, 'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'called', 'hit',
  'pushed', 'calls', 'tripSafe', 'foresight', 'lastFace', 'gold', 'maxHp', 'pouchSize']);
const COND_OPS = new Set(['<', '<=', '==', '>=', '>', '!=']);
const FLIP_T = new Set(['last', 'prev', 'choose', 'allTails', 'allHeads', 'all']);
const RETOSS_T = new Set(['last', 'prev', 'choose', 'allTails']);
const CLONE_T = new Set(['last', 'prev']);
// op → 허용 단계 집합(코인 면 안에서 쓸 수 있는 것만). T = 트리거 안(비전)
const OPS = {
  damage: 'PT', block: 'PT', heal: 'PT', loseHp: 'IPT', maxHp: 'PT', apply: 'IPT', cleanse: 'IPT', doubleStatus: 'PT',
  draw: 'IT', mojo: 'IT', luck: 'IT', trip: 'IT', calls: 'IT', flip: 'IT', retoss: 'IT', clone: 'IT', vanishCoin: 'IT',
  discard: 'IT', addCoin: 'IT', vision: 'I', foresee: 'IT', gold: 'PT', if: 'IPT', repeat: 'IPT',
};
const TRIGGER_ON = new Set(['turnStart', 'turnEnd', 'tossed', 'streak', 'edge', 'call', 'cloned', 'beforeCashout', 'afterCashout',
  'beforeBust', 'afterBust', 'enemyKilled']);
const SPECIES_TRIGGER_ON = new Set(['combatStart', 'turnStart', 'turnEnd', 'tossed', 'streak', 'call', 'cloned', 'beforeCashout',
  'afterCashout', 'beforeBust', 'afterBust']);
const MODIFIER_KEYS = new Set(['maxHp', 'mojoPerTurn', 'firstTurnMojo', 'drawPerTurn', 'firstTurnDraw', 'handMax', 'tableMax', 'luckBase',
  'luckPerTurn', 'headsBonus', 'edgeBonus', 'tripSafe', 'tripMulBonus', 'calls', 'callMulPct', 'streakBonus', 'keepBlockPct',
  'bustDamagePct', 'tailsBonus', 'headsPayoutBonus', 'payoutBonus', 'damageTakenFlat', 'damageTakenPct', 'shopDiscountPct',
  'rewardChoices', 'rarityDelta', 'restHealBonus', 'goldBonusPct', 'skipGoldBonus', 'itemSlots', 'ignoreFirstVibe', 'tiltImmune',
  'noTrip', 'dazedOnBust', 'swapAllFaces']);
const ACH_IDS = new Set(['ACH_first_flip', 'ACH_first_bust', 'ACH_act1', 'ACH_act2', 'ACH_act3', 'ACH_house_down', 'ACH_all_species',
  'ACH_edge_1', 'ACH_edge_10', 'ACH_streak_5', 'ACH_streak_8', 'ACH_trip_12', 'ACH_no_bust_run', 'ACH_bust_10', 'ACH_call_10',
  'ACH_call_streak', 'ACH_all_tails', 'ACH_all_heads', 'ACH_luck_60', 'ACH_luck_m60', 'ACH_merge_3', 'ACH_tiny_pouch', 'ACH_big_pouch',
  'ACH_one_turn_boss', 'ACH_dose_5', 'ACH_dose_10', 'ACH_daily_7', 'ACH_speed', 'ACH_full_hp', 'ACH_codex_coins']);
const UNLOCK_COINS = { RAR_golden_edge: 'ACH_edge_10', RAR_house_key: 'ACH_no_bust_run', RAR_singularity: 'ACH_one_turn_boss',
  RAR_dealer_glove: 'ACH_call_10', RAR_overdose: 'ACH_trip_12' };
const STARTER_RELIC = { SP_glim: 'REL_lucky_antenna', SP_moog: 'REL_spore_cap', SP_carapace: 'REL_chitin_plate', SP_zizi: 'REL_eel_coil',
  SP_null: 'REL_void_pupil', SP_echo: 'REL_twin_bell' };
const EXPECT_HP = { SP_glim: 80, SP_moog: 65, SP_carapace: 70, SP_zizi: 70, SP_null: 70, SP_echo: 70 }; // BAL1 (2026-12-27) 조정값 = GDD §2.2

const isInt = (v) => Number.isInteger(v);

// ---------------- 효과 검사 ----------------
// stage: 'I' | 'P' | 'T'. 반환: 수치 집계 { req:Set, opt:Set }
function checkEffects(list, stage, where, acc, depth = 0) {
  if (!Array.isArray(list)) { err(`${where}: 효과 목록이 배열이 아님`); return; }
  if (depth > 8) { err(`${where}: 중첩 깊이 초과`); return; }
  list.forEach((e, i) => checkEffect(e, stage, `${where}[${i}]`, acc, depth, list.length));
}
function checkEffect(e, stage, where, acc, depth, siblings) {
  if (!e || typeof e !== 'object' || typeof e.op !== 'string') { err(`${where}: op 없음`); return; }
  const allowed = OPS[e.op];
  if (!allowed) { err(`${where}: 알 수 없는 op "${e.op}"`); return; }
  if (!allowed.includes(stage)) err(`${where}: op "${e.op}" 는 단계 ${stage} 에 둘 수 없음(허용 ${allowed})`);
  if (e.target !== undefined && !TARGETS.has(e.target) && !['flip', 'retoss', 'clone'].includes(e.op)) err(`${where}: 알 수 없는 target "${e.target}"`);
  const numReq = (v) => { if (v !== undefined) acc.req.add(Math.abs(v)); };
  const numOpt = (v) => { if (v !== undefined) acc.opt.add(Math.abs(v)); };
  switch (e.op) {
    case 'damage': case 'block': case 'heal': case 'loseHp': case 'maxHp': case 'gold':
      if (!isInt(e.n)) err(`${where}: ${e.op}.n 정수 필요`);
      if (e.op === 'damage' || e.op === 'block' || e.op === 'heal') { if (e.n < 0) err(`${where}: ${e.op}.n 음수`); }
      numReq(e.n);
      if (e.op === 'damage' && e.times === 0) { acc.opt.add(0); if (!e.timesScale) err(`${where}: times 0 은 timesScale 과 함께만`); }
      if (e.times !== undefined) { if (!isInt(e.times) || e.times < 0) err(`${where}: times 정수≥0`); if (e.times >= 2) numReq(e.times); }
      if (e.scale) checkScale(e.scale, `${where}.scale`, acc);
      if (e.timesScale) { if (e.op !== 'damage') err(`${where}: timesScale 은 damage 전용`); checkScale(e.timesScale, `${where}.timesScale`, acc); }
      if (e.ignoreBlock !== undefined && typeof e.ignoreBlock !== 'boolean') err(`${where}: ignoreBlock boolean`);
      if (e.nonAttack !== undefined && typeof e.nonAttack !== 'boolean') err(`${where}: nonAttack boolean`);
      break;
    case 'apply':
      if (!STATUS.has(e.status)) err(`${where}: 알 수 없는 status "${e.status}"`);
      if (!isInt(e.n) || e.n === 0) err(`${where}: apply.n 0 이 아닌 정수`);
      numReq(e.n);
      if (PLAYER_ONLY.has(e.status) && e.target && e.target !== 'self' && e.target !== 'player') err(`${where}: ${e.status} 는 플레이어 전용인데 target ${e.target}`);
      if (ENEMY_ONLY.has(e.status) && !['enemy', 'allEnemies', 'randomEnemy'].includes(e.target ?? 'enemy')) err(`${where}: ${e.status} 는 적 전용인데 target ${e.target}`);
      if (['spikes', 'regen', 'strength', 'dexterity'].includes(e.status) && e.target === undefined) err(`${where}: ${e.status} 는 target 을 명시(self/enemy)`);
      if (e.scale) checkScale(e.scale, `${where}.scale`, acc);
      break;
    case 'cleanse':
      if (e.status !== 'debuffs' && !STATUS.has(e.status)) err(`${where}: cleanse.status`);
      break;
    case 'doubleStatus':
      if (!STATUS.has(e.status)) err(`${where}: doubleStatus.status`);
      break;
    case 'draw': case 'mojo': case 'luck': case 'trip': case 'calls': case 'foresee':
      if (!isInt(e.n) || e.n === 0) err(`${where}: ${e.op}.n 0 이 아닌 정수`);
      if (['draw', 'mojo', 'foresee'].includes(e.op) && e.n < 0) err(`${where}: ${e.op}.n 음수`);
      if (e.op === 'luck' && Math.abs(e.n) > 60) err(`${where}: luck 범위`);
      if (e.op === 'trip' && Math.abs(e.n) > 12) err(`${where}: trip 범위`);
      numReq(e.n);
      break;
    case 'flip':
      if (!FLIP_T.has(e.target)) err(`${where}: flip.target "${e.target}"`);
      break;
    case 'retoss':
      if (!RETOSS_T.has(e.target)) err(`${where}: retoss.target "${e.target}"`);
      break;
    case 'clone':
      if (!CLONE_T.has(e.target)) err(`${where}: clone.target "${e.target}"`);
      if (e.n !== undefined) { if (!isInt(e.n) || e.n < 1 || e.n > 3) err(`${where}: clone.n 1~3`); if (e.n >= 2) numReq(e.n); }
      break;
    case 'vanishCoin':
      if (!['hand', 'table', 'self'].includes(e.from)) err(`${where}: vanishCoin.from`);
      if (e.n !== undefined) { if (!isInt(e.n) || e.n < 1) err(`${where}: vanishCoin.n`); if (e.n >= 2) numReq(e.n); }
      if (e.select !== undefined && !['choose', 'random'].includes(e.select)) err(`${where}: vanishCoin.select`);
      break;
    case 'discard':
      if (!isInt(e.n) || e.n < 1) err(`${where}: discard.n`); numReq(e.n);
      if (e.select !== undefined && !['choose', 'random'].includes(e.select)) err(`${where}: discard.select`);
      break;
    case 'addCoin':
      if (typeof e.coin !== 'string') err(`${where}: addCoin.coin`); acc.coinRefs.push([e.coin, where]);
      if (e.to !== undefined && !['hand', 'draw', 'discard', 'pouch'].includes(e.to)) err(`${where}: addCoin.to`);
      if (e.n !== undefined && e.n >= 2) numReq(e.n);
      break;
    case 'vision':
      if (siblings !== 1 || depth !== 0) err(`${where}: vision 은 instant 의 유일한 op 여야 함`);
      if (!Array.isArray(e.triggers) || e.triggers.length < 1) { err(`${where}: vision.triggers`); break; }
      e.triggers.forEach((t, i) => checkTrigger(t, `${where}.triggers[${i}]`, acc, TRIGGER_ON));
      break;
    case 'if':
      checkCond(e.cond, `${where}.cond`, acc);
      checkEffects(e.then, stage, `${where}.then`, acc, depth + 1);
      if (e.else !== undefined) checkEffects(e.else, stage, `${where}.else`, acc, depth + 1);
      break;
    case 'repeat':
      if (!isInt(e.n) || e.n < 1) err(`${where}: repeat.n`); numReq(e.n);
      if (e.scale) checkScale(e.scale, `${where}.scale`, acc);
      checkEffects(e.effects, stage, `${where}.effects`, acc, depth + 1);
      break;
    default: break;
  }
}
function checkScale(s, where, acc) {
  if (!s || typeof s !== 'object') { err(`${where}: 객체 필요`); return; }
  if (!SCALE_BY.has(s.by)) err(`${where}: 알 수 없는 by "${s.by}"`);
  if (s.mul !== undefined) { if (!isInt(s.mul)) err(`${where}: mul 정수`); if (s.mul !== 1) acc.req.add(Math.abs(s.mul)); }
  if (s.div !== undefined) { if (!isInt(s.div) || s.div < 1) err(`${where}: div ≥ 1`); if (s.div !== 1) acc.req.add(s.div); }
  if (s.consume && !CONSUMABLE.has(s.by)) err(`${where}: consume 허용 안 되는 소스 ${s.by}`);
  if (s.min !== undefined) acc.opt.add(Math.abs(s.min));
  if (s.max !== undefined) acc.opt.add(Math.abs(s.max));
  for (const k of Object.keys(s)) if (!['by', 'mul', 'div', 'consume', 'min', 'max', 'abs'].includes(k)) err(`${where}: 알 수 없는 키 ${k}`);
}
function checkCond(c, where, acc) {
  if (!c || typeof c !== 'object') { err(`${where}: cond 객체`); return; }
  if (c.pattern !== undefined) { if (!/^[HTE]{1,6}$/.test(c.pattern)) err(`${where}: pattern "${c.pattern}"`); return; }
  if (c.all) { if (!Array.isArray(c.all)) err(`${where}: all 배열`); else c.all.forEach((x, i) => checkCond(x, `${where}.all[${i}]`, acc)); return; }
  if (c.any) { if (!Array.isArray(c.any)) err(`${where}: any 배열`); else c.any.forEach((x, i) => checkCond(x, `${where}.any[${i}]`, acc)); return; }
  if (c.not) { checkCond(c.not, `${where}.not`, acc); return; }
  if (typeof c.var !== 'string') { err(`${where}: var`); return; }
  const base = c.var.split(':')[0];
  if (!COND_VARS.has(base) && !['hasFlag', 'hasRelic', 'targetStatus'].includes(base)) err(`${where}: 알 수 없는 var "${c.var}"`);
  if (!COND_OPS.has(c.op)) err(`${where}: cond.op "${c.op}"`);
  if (!isInt(c.value)) err(`${where}: cond.value 정수`); else acc.opt.add(Math.abs(c.value));
}
function checkTrigger(t, where, acc, onSet) {
  if (!t || typeof t !== 'object') { err(`${where}: 트리거 객체`); return; }
  if (!onSet.has(t.on)) err(`${where}: 트리거 on "${t.on}" 허용 안 됨`);
  if (t.filter) {
    for (const [k, v] of Object.entries(t.filter)) {
      if (!['face', 'pushed', 'called', 'hit', 'min', 'tag'].includes(k)) err(`${where}.filter: 알 수 없는 키 ${k}`);
      if (k === 'face' && !['H', 'T', 'E'].includes(v)) err(`${where}.filter.face`);
      if (k === 'min') { if (!isInt(v)) err(`${where}.filter.min`); else acc.opt.add(v); }
      if (k === 'tag' && !TAGS.has(v)) err(`${where}.filter.tag`);
      if (['pushed', 'called', 'hit'].includes(k) && typeof v !== 'boolean') err(`${where}.filter.${k} boolean`);
    }
    if (t.filter.hit !== undefined && !['call', 'tossed'].includes(t.on)) err(`${where}: filter.hit 은 call/tossed 전용`);
    if (t.filter.min !== undefined && t.on !== 'streak') err(`${where}: filter.min 은 streak 전용`);
    if (t.filter.face !== undefined && t.on !== 'tossed') err(`${where}: filter.face 는 tossed 전용`);
  }
  for (const k of Object.keys(t)) if (!['on', 'filter', 'effects', 'once', 'oncePerTurn', 'perTurn'].includes(k)) err(`${where}: 알 수 없는 키 ${k}`);
  if (t.perTurn !== undefined && (!isInt(t.perTurn) || t.perTurn < 1)) err(`${where}: perTurn`);
  checkEffects(t.effects, 'T', `${where}.effects`, acc);
  // beforeBust 전용 op 는 코인 비전에서 쓰지 않는다(유물 전용)
}

// ---------------- text ↔ 수치 ----------------
const textNums = (s) => new Set((s.match(/\d+/g) || []).map(Number));
function checkFaceText(face, where, merged) {
  if (typeof face.text !== 'string' || !face.text.trim()) { err(`${where}: text 없음`); return; }
  const chars = [...face.text].length;
  if (chars > 22) warn(`${where}: text 길이 ${chars} (권장 ≤12, 상한 22) "${face.text}"`);
  const acc = { req: new Set(), opt: new Set(), coinRefs: [] };
  if (merged.instant) checkEffects(merged.instant, 'I', `${where}.instant`, acc);
  if (merged.payout) checkEffects(merged.payout, 'P', `${where}.payout`, acc);
  const tn = textNums(face.text);
  for (const n of acc.req) if (!tn.has(n)) err(`${where}: 효과 수치 ${n} 이 text "${face.text}" 에 없음`);
  for (const n of tn) if (!acc.req.has(n) && !acc.opt.has(n)) err(`${where}: text 의 숫자 ${n} 이 효과에 없음 "${face.text}"`);
  const hasEff = (merged.instant && merged.instant.length) || (merged.payout && merged.payout.length);
  if (!hasEff && face.text !== '없음') err(`${where}: 효과 없는 면은 text "없음"`);
  if (hasEff && face.text === '없음') err(`${where}: 효과가 있는데 text "없음"`);
  return acc;
}

// ---------------- 코인 ----------------
const coinsDoc = JSON.parse(read('data/coins.json'));
const speciesDoc = JSON.parse(read('data/species.json'));
if (!Array.isArray(coinsDoc.coins)) throw new Error('coins.json: { coins: [] } 형식');
if (!Array.isArray(speciesDoc.species)) throw new Error('species.json: { species: [] } 형식');
const coins = coinsDoc.coins;
const byId = new Map();
const nameSet = new Map();
const artSet = new Set();
const allCoinRefs = [];
const uniqueMechanics = [];

for (const c of coins) {
  const w = `coin ${c.id}`;
  if (typeof c.id !== 'string' || !/^[A-Z]+_[a-z0-9_]+$/.test(c.id)) { err(`${w}: ID 형식`); continue; }
  if (byId.has(c.id)) err(`${w}: ID 중복`);
  byId.set(c.id, c);
  const prefix = c.id.split('_')[0];
  if (typeof c.name !== 'string' || !c.name) err(`${w}: name`);
  if (nameSet.has(c.name)) err(`${w}: 이름 중복 "${c.name}"(${nameSet.get(c.name)})`); nameSet.set(c.name, c.id);
  if (!RARITY.has(c.rarity)) err(`${w}: rarity`);
  if (SPECIES_PREFIX[prefix]) {
    if (c.species !== SPECIES_PREFIX[prefix]) err(`${w}: species 는 ${SPECIES_PREFIX[prefix]} 여야 함`);
    if (c.rarity !== 'common') err(`${w}: 종족 코인 rarity 는 common`);
  } else if (RARITY_PREFIX[prefix]) {
    if (c.species !== null) err(`${w}: species null 이어야 함`);
    if (c.rarity !== RARITY_PREFIX[prefix]) err(`${w}: 접두 ${prefix} ↔ rarity ${c.rarity}`);
  } else err(`${w}: 알 수 없는 접두 ${prefix}`);
  if (![0, 1, 2, 3].includes(c.cost)) err(`${w}: cost`);
  if (!isInt(c.heads) || c.heads < 20 || c.heads > 80) err(`${w}: heads 20~80`);
  if ((c.rarity === 'basic' || c.rarity === 'curse') && c.heads !== 50) err(`${w}: 기본·저주 heads 50`);
  if (c.edge !== undefined && (!isInt(c.edge) || c.edge < 0 || c.edge > 50)) err(`${w}: edge 0~50`);
  if (c.trip !== undefined && (!isInt(c.trip) || c.trip < 0 || c.trip > 3)) err(`${w}: trip 0~3`);
  if (!Array.isArray(c.tags) || c.tags.length < 1 || c.tags.length > 3) err(`${w}: tags 1~3`);
  else for (const t of c.tags) if (!TAGS.has(t)) err(`${w}: tag "${t}"`);
  if (c.tags && new Set(c.tags).size !== c.tags.length) err(`${w}: tag 중복`);
  if (c.art !== `coin_${c.id.toLowerCase()}`) err(`${w}: art 는 coin_${c.id.toLowerCase()} 여야 함(현재 ${c.art})`);
  if (artSet.has(c.art)) err(`${w}: art 중복`); artSet.add(c.art);
  if (typeof c.flavor !== 'string' || !c.flavor) warn(`${w}: flavor 없음`);
  for (const k of Object.keys(c)) if (!['id', 'name', 'rarity', 'species', 'cost', 'heads', 'edge', 'trip', 'tags', 'faces', 'up', 'retain', 'vanish', 'unlock', 'art', 'flavor'].includes(k)) err(`${w}: 알 수 없는 키 ${k}`);
  if (c.unlock) {
    if (!c.unlock.ach || !ACH_IDS.has(c.unlock.ach)) err(`${w}: unlock.ach "${c.unlock && c.unlock.ach}"`);
    if (UNLOCK_COINS[c.id] !== c.unlock.ach) err(`${w}: unlock.ach 가 GDD §8.2 와 다름`);
  } else if (UNLOCK_COINS[c.id]) err(`${w}: GDD §8.2 해금 코인인데 unlock 없음`);
  // faces
  if (!c.faces || !c.faces.H || !c.faces.T) { err(`${w}: faces.H/T 필수`); continue; }
  for (const f of Object.keys(c.faces)) if (!['H', 'T', 'E'].includes(f)) err(`${w}: faces.${f}`);
  const faceAcc = {};
  for (const f of ['H', 'T', 'E']) {
    const face = c.faces[f];
    if (!face) continue;
    for (const k of Object.keys(face)) if (!['instant', 'payout', 'text'].includes(k)) err(`${w}.faces.${f}: 알 수 없는 키 ${k}`);
    faceAcc[f] = checkFaceText(face, `${w}.faces.${f}`, face);
    if (faceAcc[f]) allCoinRefs.push(...faceAcc[f].coinRefs);
  }
  if (c.faces.E && (c.edge ?? 2) === 0) warn(`${w}: E 면이 있는데 edge 0`);
  // up
  if (c.rarity === 'curse') { if (c.up !== undefined) err(`${w}: 저주는 up 금지`); }
  else {
    if (!c.up || !c.up.H || !c.up.T) err(`${w}: up.H/up.T 필요(면별 강화)`);
    else {
      for (const k of Object.keys(c.up)) if (!['H', 'T', 'E', 'cost', 'heads', 'edge'].includes(k)) err(`${w}.up: 알 수 없는 키 ${k}`);
      for (const f of ['H', 'T', 'E']) {
        const u = c.up[f];
        if (!u) { if (f === 'E' && c.faces.E) warn(`${w}: E 면이 있는데 up.E 없음`); continue; }
        if (f === 'E' && !c.faces.E) err(`${w}: faces.E 없이 up.E`);
        for (const k of Object.keys(u)) if (!['instant', 'payout', 'text'].includes(k)) err(`${w}.up.${f}: 알 수 없는 키 ${k}`);
        const base = c.faces[f];
        const merged = { instant: u.instant ?? base.instant, payout: u.payout ?? base.payout, text: u.text ?? base.text };
        if (!u.text) err(`${w}.up.${f}: 강화 text 필요`);
        if (JSON.stringify({ i: merged.instant, p: merged.payout }) === JSON.stringify({ i: base.instant, p: base.payout })) err(`${w}.up.${f}: 강화해도 효과가 같음`);
        if (u.text === base.text) err(`${w}.up.${f}: 강화 text 가 기본과 같음`);
        const a = checkFaceText({ text: merged.text }, `${w}.up.${f}`, merged);
        if (a) allCoinRefs.push(...a.coinRefs);
      }
    }
  }
  if (c.retain && c.vanish) err(`${w}: retain 과 vanish 동시 불가`);
  // 독창 메커닉 집계(스케일·조건·복제·플립·리토스·비전·소멸·보존·E 전용 면)
  const s = JSON.stringify(c.faces);
  const mech = [];
  if (/"scale"|"timesScale"/.test(s)) mech.push('scale');
  if (/"pattern"|"var"/.test(s)) mech.push('cond');
  if (/"clone"/.test(s)) mech.push('clone');
  if (/"flip"|"retoss"/.test(s)) mech.push('flip/retoss');
  if (/"vision"/.test(s)) mech.push('vision');
  if (c.vanish) mech.push('vanish');
  if (c.retain) mech.push('retain');
  if (mech.length) uniqueMechanics.push(`${c.id}(${mech.join('+')})`);
}
for (const [ref, where] of allCoinRefs) if (!byId.has(ref)) err(`${where}: addCoin 참조 ${ref} 없음`);

// 수량
const counts = {};
for (const c of coins) { const k = c.species ? 'species' : c.rarity; counts[k] = (counts[k] || 0) + 1; }
const EXPECT = { basic: 3, curse: 2, species: 24, common: 28, uncommon: 22, rare: 11 };
for (const [k, v] of Object.entries(EXPECT)) if ((counts[k] || 0) !== v) err(`수량 ${k}: ${counts[k] || 0} ≠ ${v}`);
if (coins.length !== 90) err(`코인 총수 ${coins.length} ≠ 90`);
for (const sp of Object.values(SPECIES_PREFIX)) {
  const n = coins.filter((c) => c.species === sp).length;
  if (n !== 4) err(`종족 ${sp} 전용 코인 ${n} ≠ 4`);
}
// 면 정의가 완전히 같은 코인 쌍(복붙 검출)
const sig = new Map();
for (const c of coins) {
  const k = JSON.stringify([c.cost, c.heads, c.edge ?? 2, c.trip ?? 1, c.faces, c.up ?? null]);
  if (sig.has(k)) err(`복붙 코인: ${c.id} 와 ${sig.get(k)} 정의가 동일`);
  sig.set(k, c.id);
}
const faceSig = new Map();
for (const c of coins) {
  const k = JSON.stringify([c.faces.H, c.faces.T]);
  if (faceSig.has(k)) warn(`H/T 면 정의 동일: ${c.id} ↔ ${faceSig.get(k)}(E·강화·확률로만 구분)`);
  faceSig.set(k, c.id);
}

// ---------------- GDD §7.1~7.5 대조 ----------------
{
  const gdd = read('docs/GDD.md');
  const start = gdd.indexOf('### 7.1');
  const end = gdd.indexOf('### 7.6');
  const sec = gdd.slice(start, end);
  const rows = new Map();
  for (const line of sec.split('\n')) {
    const m = line.match(/^\| `([A-Z]+_[a-z0-9_]+)` \|(.*)$/);
    if (!m) continue;
    const cells = m[2].split('|').map((x) => x.trim());
    // 종족 표는 [종족, 이름, 비용/앞%], 나머지는 [이름, 비용/앞%]
    let name, ch;
    if (/^\d\/\d\d$/.test(cells[1])) { name = cells[0]; ch = cells[1]; } else { name = cells[1]; ch = cells[2]; }
    name = name.replace(/\(.*?\)/g, '').trim();
    const [cost, heads] = ch.split('/').map(Number);
    rows.set(m[1], { name, cost, heads });
  }
  if (rows.size !== 90) warn(`GDD 표에서 읽은 코인 수 ${rows.size}`);
  for (const [id, r] of rows) {
    const c = byId.get(id);
    if (!c) { err(`GDD 코인 ${id} 가 coins.json 에 없음`); continue; }
    if (c.name !== r.name) err(`${id}: 이름 "${c.name}" ≠ GDD "${r.name}"`);
    if (c.cost !== r.cost) err(`${id}: cost ${c.cost} ≠ GDD ${r.cost}`);
    if (c.heads !== r.heads) err(`${id}: heads ${c.heads} ≠ GDD ${r.heads}`);
  }
  for (const id of byId.keys()) if (!rows.has(id)) err(`${id}: GDD 표에 없는 코인`);
  // GDD 에 명시된 edge
  const edgeSpec = { COM_edge_file: 10, UNC_glitch_coin: 10, RAR_golden_edge: 20, RAR_wild_coin: 50 };
  for (const [id, e] of Object.entries(edgeSpec)) if (byId.get(id)?.edge !== e) err(`${id}: edge ${byId.get(id)?.edge} ≠ GDD ${e}`);
  for (const c of coins) if (c.edge !== undefined && !edgeSpec[c.id] && c.edge !== 2) warn(`${c.id}: GDD 에 없는 edge ${c.edge}`);
  for (const c of coins) if (c.trip !== undefined && c.trip !== 1) warn(`${c.id}: GDD 기본과 다른 trip ${c.trip}`);
  const vanishSpec = new Set(['COM_vanish_star', 'RAR_phoenix']);
  for (const c of coins) { if (!!c.vanish !== vanishSpec.has(c.id)) err(`${c.id}: vanish 가 GDD 와 다름`); }
  if (!byId.get('RAR_infinity_coin')?.retain) err('RAR_infinity_coin: retain 필요');
  for (const c of coins) if (c.retain && c.id !== 'RAR_infinity_coin') err(`${c.id}: GDD 에 없는 retain`);
}

// ---------------- 종족 ----------------
const species = speciesDoc.species;
if (species.length !== 6) err(`종족 수 ${species.length} ≠ 6`);
const spIds = new Set();
for (const s of species) {
  const w = `species ${s.id}`;
  if (!Object.values(SPECIES_PREFIX).includes(s.id)) { err(`${w}: ID`); continue; }
  if (spIds.has(s.id)) err(`${w}: 중복`); spIds.add(s.id);
  const prefix = Object.entries(SPECIES_PREFIX).find(([, v]) => v === s.id)[0];
  for (const k of Object.keys(s)) if (!['id', 'name', 'subtitle', 'maxHp', 'relic', 'pouch', 'modifiers', 'triggers', 'unlock', 'sprite', 'portrait', 'desc', 'flavor', 'lines'].includes(k)) err(`${w}: 알 수 없는 키 ${k}`);
  for (const k of ['name', 'subtitle', 'desc', 'sprite', 'portrait']) if (typeof s[k] !== 'string' || !s[k]) err(`${w}: ${k}`);
  if (!isInt(s.maxHp) || s.maxHp < 50 || s.maxHp > 100) err(`${w}: maxHp 50~100`);
  if (s.maxHp !== EXPECT_HP[s.id]) err(`${w}: maxHp ${s.maxHp} ≠ GDD ${EXPECT_HP[s.id]}`);
  if (s.relic !== STARTER_RELIC[s.id]) err(`${w}: relic ${s.relic} ≠ GDD ${STARTER_RELIC[s.id]}`);
  const slug = s.id.slice(3);
  if (s.sprite !== `species_${slug}`) err(`${w}: sprite 는 species_${slug}`);
  if (s.portrait !== `portrait_${slug}`) err(`${w}: portrait 는 portrait_${slug}`);
  if (!Array.isArray(s.pouch)) err(`${w}: pouch`);
  else {
    let sum = 0; const seen = new Set();
    for (const p of s.pouch) {
      if (!byId.has(p.id)) err(`${w}: pouch 코인 ${p.id} 없음`);
      else if (!(p.id.startsWith('BAS_') || p.id.startsWith(prefix + '_'))) err(`${w}: pouch 코인 ${p.id} 는 BAS_ 또는 ${prefix}_ 여야 함`);
      if (!isInt(p.count) || p.count < 1) err(`${w}: pouch count`);
      if (seen.has(p.id)) err(`${w}: pouch 중복 ${p.id}`); seen.add(p.id);
      sum += p.count;
    }
    if (sum !== 10) err(`${w}: pouch 합 ${sum} ≠ 10`);
    for (const c of coins) if (c.species === s.id && !seen.has(c.id)) err(`${w}: 전용 코인 ${c.id} 가 시작 주머니에 없음`);
    const basics = { BAS_jab: 3, BAS_shell: 2, BAS_penny: 1 };
    for (const [id, n] of Object.entries(basics)) if ((s.pouch.find((p) => p.id === id)?.count ?? 0) !== n) err(`${w}: ${id} ×${n} 이어야 함`);
  }
  if (s.modifiers) for (const [k, v] of Object.entries(s.modifiers)) {
    if (!MODIFIER_KEYS.has(k)) err(`${w}: modifier ${k}`);
    if (typeof v !== 'number' && typeof v !== 'boolean' && typeof v !== 'object') err(`${w}: modifier ${k} 값`);
  }
  if (s.triggers) s.triggers.forEach((t, i) => checkTrigger(t, `${w}.triggers[${i}]`, { req: new Set(), opt: new Set(), coinRefs: [] }, SPECIES_TRIGGER_ON));
  if (!s.unlock || typeof s.unlock !== 'object') err(`${w}: unlock 객체`);
  else if (s.unlock.ach && !ACH_IDS.has(s.unlock.ach)) err(`${w}: unlock.ach`);
  const expectUnlock = { SP_null: 'ACH_act3', SP_echo: 'ACH_house_down' };
  if ((s.unlock?.ach ?? null) !== (expectUnlock[s.id] ?? null)) err(`${w}: unlock 이 GDD 와 다름`);
  if (!Array.isArray(s.lines) || s.lines.length !== 3 || s.lines.some((l) => typeof l !== 'string' || !l)) err(`${w}: lines 는 대사 3줄`);
}
// 종족 패시브가 GDD 와 맞는지(핵심 키)
const sp = Object.fromEntries(species.map((s) => [s.id, s]));
if (sp.SP_glim?.modifiers?.luckBase !== 10 || sp.SP_glim?.modifiers?.calls !== 1) err('SP_glim: luckBase 10, calls 1');
if (sp.SP_moog?.modifiers?.tripSafe !== 1 || sp.SP_moog?.modifiers?.bustDamagePct !== 0 || sp.SP_moog?.modifiers?.dazedOnBust !== 1) err('SP_moog: tripSafe 1, bustDamagePct 0, dazedOnBust 1');
if (sp.SP_carapace?.modifiers?.keepBlockPct !== 25 || !sp.SP_carapace?.triggers?.some((t) => t.on === 'combatStart')) err('SP_carapace: keepBlockPct 25 + combatStart 가시');
if (sp.SP_moog?.modifiers?.tripMulBonus !== -1) err('SP_moog: tripMulBonus −1 (BAL1 배수 −0.1)');
if (sp.SP_zizi?.modifiers?.drawPerTurn !== 1 || !sp.SP_zizi?.triggers?.some((t) => t.on === 'streak' && t.filter?.min === 3 && t.oncePerTurn)) err('SP_zizi: drawPerTurn 1 + streak≥3 oncePerTurn');
if (sp.SP_null?.modifiers?.luckBase !== -20 || sp.SP_null?.modifiers?.tailsBonus !== 2 || !sp.SP_null?.triggers?.some((t) => t.on === 'tossed' && t.filter?.face === 'T' && t.perTurn === 1)) err('SP_null: luckBase −20, tailsBonus 2, tossed T perTurn 1');
if (!sp.SP_echo?.triggers?.some((t) => t.on === 'call' && t.filter?.hit === true && t.once) || !sp.SP_echo?.triggers?.some((t) => t.on === 'cloned')) err('SP_echo: call hit once + cloned');

// ---------------- 다른 에이전트 파일과 교차 검증(있을 때만, 읽기 전용) ----------------
import { existsSync } from 'node:fs';
if (existsSync(resolve(ROOT, 'data/relics.json'))) {
  try {
    const relics = JSON.parse(read('data/relics.json')).relics;
    for (const s of species) { const r = relics.find((x) => x.id === s.relic); if (!r) err(`${s.id}: 시작 유물 ${s.relic} 이 relics.json 에 없음`); else if (r.kind !== 'starter' || r.species !== s.id) err(`${s.id}: ${s.relic} kind/species 불일치`); }
  } catch (e) { warn(`relics.json 읽기 실패: ${e.message}`); }
}
if (existsSync(resolve(ROOT, 'data/achievements.json'))) {
  try {
    const ach = JSON.parse(read('data/achievements.json')).achievements;
    for (const c of coins) if (c.unlock?.ach) { const a = ach.find((x) => x.id === c.unlock.ach); if (!a) err(`${c.id}: 업적 ${c.unlock.ach} 없음`); else if (a.reward?.id !== c.id) err(`${c.id}: 업적 ${c.unlock.ach} 의 보상이 이 코인이 아님`); }
    for (const s of species) if (s.unlock?.ach) { const a = ach.find((x) => x.id === s.unlock.ach); if (!a) err(`${s.id}: 업적 없음`); else if (a.reward?.id !== s.id) err(`${s.id}: 업적 보상 불일치`); }
  } catch (e) { warn(`achievements.json 읽기 실패: ${e.message}`); }
}
if (existsSync(resolve(ROOT, 'data/coin_glyphs.json'))) {
  try {
    const g = JSON.parse(read('data/coin_glyphs.json'));
    const keys = new Set(Array.isArray(g) ? g.map((x) => x.id) : Object.keys(g.coins ?? g));
    for (const c of coins) if (!keys.has(c.id) && !keys.has(c.art)) warn(`${c.id}: coin_glyphs.json 에 엠블럼 정의 없음`);
  } catch (e) { warn(`coin_glyphs.json 읽기 실패: ${e.message}`); }
}

// ---------------- 결과 ----------------
const customE = coins.filter((c) => c.faces.E).length;
console.log(`코인 ${coins.length} (기본 ${counts.basic} 저주 ${counts.curse} 종족 ${counts.species} 일반 ${counts.common} 희귀 ${counts.uncommon} 전설 ${counts.rare}), 종족 ${species.length}`);
console.log(`가장자리 전용 면 ${customE}개, 조건·스케일·복제·플립·비전·소멸·보존 메커닉 코인 ${uniqueMechanics.length}개`);
if (process.argv.includes('--mech')) console.log(uniqueMechanics.join('\n'));
for (const w of warns) console.log(`WARN ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(errors.length ? `실패: 오류 ${errors.length}, 경고 ${warns.length}` : `통과: 오류 0, 경고 ${warns.length}`);
process.exit(errors.length ? 1 : 0);
