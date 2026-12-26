#!/usr/bin/env node
// C2 자체 점검: data/relics.json · items.json · achievements.json · constants.json
// 실행: node tools/validate_relics.mjs   (의존성 0, 실패 시 종료 코드 1)
// 검사: JSON 파싱, ID 규칙·유일성, 수량, 스키마 필수 키, op 단계 제약(DATA_SCHEMA §3.1), 상태·대상·cond·scale 어휘,
//       트리거 on/filter 어휘, 수정자 키, 특수 op 위치(cancelBust/keepTable=beforeBust, rewindTurn=manual),
//       art ID 규칙(ART_BIBLE §12.1), text 수치 ↔ 효과 수치 일치, 업적 조건 DSL·보상 참조, 상수 = RULES §1·§13.
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
// --data <dir> 로 다른 데이터 디렉터리 검사(음성 테스트용). 기본 data/
const dataArg = process.argv.indexOf('--data');
const DATA_DIR = dataArg >= 0 ? new URL(`${process.argv[dataArg + 1].replace(/\/?$/, '/')}`, `file://${process.cwd()}/`) : new URL('data/', ROOT);
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

function load(name) {
  const url = new URL(`${name}.json`, DATA_DIR);
  if (!existsSync(url)) { err(`파일 없음: ${url.pathname}`); return null; }
  try { return JSON.parse(readFileSync(url, 'utf8')); } catch (e) { err(`JSON 파싱 실패 data/${name}.json: ${e.message}`); return null; }
}

// ---------- 어휘(DATA_SCHEMA §2·§3) ----------
const ID_RE = /^[A-Z]+_[a-z0-9_]+$/;
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
const STATUS_KEYS = ['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked',
  'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype'];
const TARGETS = ['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner'];
const FLIP_TARGETS = ['last', 'prev', 'choose', 'allTails', 'allHeads', 'all'];
const RETOSS_TARGETS = ['last', 'prev', 'choose', 'allTails'];
const CLONE_TARGETS = ['last', 'prev'];
const SCALE_SOURCES = ['trip', 'luck', 'streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount', 'block',
  'mojo', 'missingHp', 'strength', 'handSize', 'callsLeft', 'stacks'];
const COND_VARS = [...SCALE_SOURCES, 'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'called', 'hit', 'pushed',
  'trip', 'tripSafe', 'luck', 'foresight', 'lastFace', 'gold', 'maxHp', 'pouchSize', 'calls'];
const COND_OPS = ['<', '<=', '==', '>=', '>', '!='];
const PATTERN_RE = /^[HTE]{1,6}$/;
// op → 허용 단계 집합. I=instant P=payout R=런 B=적 행동 T=트리거(I∪P∪B). 특수: X(beforeBust 전용), M(manual 전용)
const OPS = {
  damage: 'PBT', block: 'PBT', heal: 'PBRT', loseHp: 'IPBRT', maxHp: 'RPT', apply: 'IPBT', cleanse: 'IPBT', doubleStatus: 'PT',
  draw: 'IT', mojo: 'IT', luck: 'IBT', trip: 'IT', calls: 'IT', flip: 'IT', retoss: 'IT', clone: 'IT', vanishCoin: 'IT', discard: 'IT',
  addCoin: 'IRT', vision: 'I', foresee: 'IRT', cancelBust: 'X', keepTable: 'X', summon: 'BT', gold: 'RPT', relic: 'R', item: 'RT',
  coinChoice: 'R', upgradeFace: 'R', removeCoin: 'R', mergeCoin: 'R', transformCoin: 'R', swapFaces: 'R', combat: 'R', setFlag: 'R',
  modifier: 'R', rewindTurn: 'M', if: '*', repeat: '*',
};
const TRIGGER_ON_RELIC = ['combatStart', 'turnStart', 'turnEnd', 'tossed', 'streak', 'edge', 'call', 'cloned', 'beforeCashout', 'afterCashout',
  'beforeBust', 'afterBust', 'shuffle', 'enemyKilled', 'damageTaken', 'combatEnd', 'rest', 'pickup', 'shop'];
const RUN_TRIGGERS = ['rest', 'pickup', 'shop'];
const FILTER_KEYS = ['face', 'pushed', 'called', 'hit', 'min', 'tag'];
const TAGS = ['strike', 'guard', 'luck', 'trick', 'combo', 'trip', 'vision', 'edge'];
const MODIFIER_KEYS = ['maxHp', 'mojoPerTurn', 'firstTurnMojo', 'drawPerTurn', 'firstTurnDraw', 'handMax', 'tableMax', 'luckBase', 'luckPerTurn',
  'headsBonus', 'edgeBonus', 'tripSafe', 'tripMulBonus', 'calls', 'callMulPct', 'streakBonus', 'keepBlockPct', 'bustDamagePct', 'tailsBonus',
  'headsPayoutBonus', 'payoutBonus', 'damageTakenFlat', 'damageTakenPct', 'shopDiscountPct', 'rewardChoices', 'rarityDelta', 'restHealBonus',
  'goldBonusPct', 'skipGoldBonus', 'itemSlots', 'ignoreFirstVibe', 'tiltImmune', 'noTrip', 'dazedOnBust', 'swapAllFaces',
  // API_CONTRACT §4.5 (src/shared/constants.js MODIFIER_DEFAULTS) 확장 키
  'mergedEdgeBonus', 'vibeReveal', 'startSpikes', 'startForesight'];
const BOOL_MODIFIERS = ['ignoreFirstVibe', 'tiltImmune', 'noTrip', 'swapAllFaces', 'vibeReveal'];
// text 수치 검사에서 제외하는 수정자(텍스트에 배수·비율로 적는 것)
const TEXT_SKIP_MODIFIERS = ['callMulPct', 'bustDamagePct', 'rarityDelta', ...BOOL_MODIFIERS];
const RELIC_KINDS = ['starter', 'common', 'boss', 'event'];

// 업적 조건 어휘(RULES §1.1 stats · DATA_SCHEMA §11 stats)
const ACH_STATS = {
  combat: ['tosses', 'heads', 'tails', 'edges', 'busts', 'maxStreak', 'maxTrip', 'calls', 'callHits'],
  turn: ['tosses', 'heads', 'tails', 'edges', 'busts', 'maxStreak', 'maxTrip', 'calls', 'callHits'],
  run: ['floors', 'kills', 'elites', 'bosses', 'tosses', 'heads', 'tails', 'edges', 'busts', 'maxStreak', 'maxTrip', 'calls', 'callHits', 'timeMs'],
  account: ['runs', 'wins', 'tosses', 'heads', 'tails', 'edges', 'busts', 'calls', 'callHits', 'maxStreak', 'maxTrip', 'kills', 'gold', 'playSec'],
};
// 엔진(achievements.js)이 구현해야 하는 custom 조건 이름 — 이 목록이 정본(BALANCE_NOTES_C2.md §4 에 의미 설명)
const ACH_CUSTOM = ['all_species_win', 'win_no_bust', 'call_hit_streak_5', 'all_tails_cashout_5', 'all_heads_cashout_5', 'luck_reach_60',
  'luck_reach_m60', 'run_merges_3', 'win_pouch_le_8', 'win_pouch_ge_30', 'boss_kill_turn_1', 'win_dose_5', 'win_dose_10', 'daily_runs_7',
  'win_under_20min', 'boss_kill_full_hp', 'codex_coins_full'];
const REWARD_TYPES = ['species', 'coin', 'relic', 'avatar', 'title'];
// GDD §7 코인 ID(coins.json 이 없을 때 참조 검사용 최소 집합)
const KNOWN_COINS = ['COM_cool_breeze', 'RAR_golden_edge', 'RAR_house_key', 'RAR_singularity', 'RAR_dealer_glove', 'RAR_overdose'];
const GDD_UNLOCK_COINS = ['RAR_golden_edge', 'RAR_house_key', 'RAR_singularity', 'RAR_dealer_glove', 'RAR_overdose'];

// ---------- 효과 DSL 검사 ----------
function numbersIn(text) {
  const s = String(text).replace(/[−–]/g, '-');
  return new Set((s.match(/\d+(?:\.\d+)?/g) || []).map(Number));
}
function checkCond(c, where) {
  if (!c || typeof c !== 'object') return err(`${where}: cond 가 객체가 아님`);
  if ('all' in c) return Array.isArray(c.all) ? c.all.forEach((x, i) => checkCond(x, `${where}.all[${i}]`)) : err(`${where}: all 배열 아님`);
  if ('any' in c) return Array.isArray(c.any) ? c.any.forEach((x, i) => checkCond(x, `${where}.any[${i}]`)) : err(`${where}: any 배열 아님`);
  if ('not' in c) return checkCond(c.not, `${where}.not`);
  if ('pattern' in c) return PATTERN_RE.test(c.pattern) ? undefined : err(`${where}: pattern 형식 오류 ${c.pattern}`);
  if (!('var' in c)) return err(`${where}: cond 종류 불명 ${JSON.stringify(c)}`);
  const v = c.var;
  const ok = COND_VARS.includes(v) || /^targetStatus:[a-z]+$/.test(v) || /^hasFlag:[a-z0-9_]+$/.test(v) || /^hasRelic:REL_[a-z0-9_]+$/.test(v);
  if (!ok) err(`${where}: 알 수 없는 var ${v}`);
  if (v.startsWith('targetStatus:') && !STATUS_KEYS.includes(v.slice(13))) err(`${where}: targetStatus 상태 오타 ${v}`);
  if (!COND_OPS.includes(c.op)) err(`${where}: cond op 오류 ${c.op}`);
  if (!Number.isInteger(c.value)) err(`${where}: cond value 정수 아님`);
}
function checkScale(s, where) {
  if (!s || typeof s !== 'object') return err(`${where}: scale 객체 아님`);
  const ok = SCALE_SOURCES.includes(s.by) || /^targetStatus:[a-z]+$/.test(s.by || '');
  if (!ok) err(`${where}: scale.by 오류 ${s.by}`);
  if (s.div !== undefined && !(Number.isInteger(s.div) && s.div >= 1)) err(`${where}: scale.div ≥ 1 이어야 함`);
  if (s.consume && ['streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount', 'missingHp', 'strength', 'handSize', 'stacks'].includes(s.by)) err(`${where}: ${s.by} 는 consume 불가`);
}
// stage: 'I' | 'P' | 'R' | 'T' | 'M' | 'X'(beforeBust 트리거 = T 에 X 추가)
function checkEffects(list, stage, where, collect) {
  if (!Array.isArray(list)) return err(`${where}: 효과 목록이 배열 아님`);
  list.forEach((e, i) => checkEffect(e, stage, `${where}[${i}]`, collect));
}
function checkEffect(e, stage, where, collect) {
  if (!e || typeof e !== 'object' || typeof e.op !== 'string') return err(`${where}: op 없음`);
  const allowed = OPS[e.op];
  if (allowed === undefined) return err(`${where}: 알 수 없는 op ${e.op}`);
  const stageLetters = stage === 'X' ? 'TX' : stage === 'M' ? 'IM' : stage;
  const ok = allowed === '*' || [...stageLetters].some((l) => allowed.includes(l));
  if (!ok) err(`${where}: op ${e.op} 는 단계 ${stage} 에서 불가(허용 ${allowed})`);
  if (e.target !== undefined) {
    const list = e.op === 'flip' ? FLIP_TARGETS : e.op === 'retoss' ? RETOSS_TARGETS : e.op === 'clone' ? CLONE_TARGETS : TARGETS;
    if (!list.includes(e.target)) err(`${where}: target 오류 ${e.target}`);
  }
  if (['flip', 'retoss', 'clone'].includes(e.op) && e.target === undefined) err(`${where}: ${e.op} 는 target 필수`);
  if (e.status !== undefined && !(STATUS_KEYS.includes(e.status) || (e.op === 'cleanse' && e.status === 'debuffs'))) err(`${where}: status 오타 ${e.status}`);
  if (['apply', 'doubleStatus'].includes(e.op) && e.status === undefined) err(`${where}: ${e.op} 는 status 필수`);
  if (e.n !== undefined && !Number.isInteger(e.n)) err(`${where}: n 정수 아님`);
  if (['damage', 'block', 'heal', 'loseHp', 'maxHp', 'apply', 'draw', 'mojo', 'luck', 'trip', 'calls', 'foresee', 'gold'].includes(e.op) && e.n === undefined) err(`${where}: ${e.op} 는 n 필수`);
  if (e.scale) checkScale(e.scale, `${where}.scale`);
  if (e.timesScale) checkScale(e.timesScale, `${where}.timesScale`);
  if (e.op === 'if') {
    checkCond(e.cond, `${where}.cond`);
    checkEffects(e.then, stage, `${where}.then`, collect);
    if (e.else) checkEffects(e.else, stage, `${where}.else`, collect);
  } else if (e.op === 'repeat') {
    checkEffects(e.effects, stage, `${where}.effects`, collect);
  } else if (e.op === 'vision') {
    err(`${where}: vision 은 코인 instant 전용`);
  } else if (collect && e.n !== undefined && !(e.op === 'clone' && e.n === 1)) {
    collect.push(Math.abs(e.n));
  }
}
function checkTrigger(t, where, collect) {
  if (!TRIGGER_ON_RELIC.includes(t.on)) err(`${where}: 유물이 가질 수 없는 트리거 on=${t.on}`);
  if (t.filter) {
    for (const k of Object.keys(t.filter)) if (!FILTER_KEYS.includes(k)) err(`${where}: filter 키 오류 ${k}`);
    if (t.filter.face !== undefined && !['H', 'T', 'E'].includes(t.filter.face)) err(`${where}: filter.face 오류`);
    if (t.filter.tag !== undefined && !TAGS.includes(t.filter.tag)) err(`${where}: filter.tag 오류`);
    if (t.filter.min !== undefined && !Number.isInteger(t.filter.min)) err(`${where}: filter.min 정수 아님`);
    const filterFor = { tossed: ['face', 'pushed', 'called', 'hit', 'tag'], streak: ['min'], call: ['hit'] };
    const allowed = filterFor[t.on];
    if (!allowed) err(`${where}: ${t.on} 트리거는 filter 를 받지 않음`);
    else for (const k of Object.keys(t.filter)) if (!allowed.includes(k)) err(`${where}: ${t.on} 트리거 filter 에 ${k} 불가`);
  }
  for (const k of Object.keys(t)) if (!['on', 'filter', 'effects', 'once', 'oncePerTurn', 'perTurn'].includes(k)) err(`${where}: 트리거 키 오류 ${k}`);
  const stage = t.on === 'beforeBust' ? 'X' : RUN_TRIGGERS.includes(t.on) ? 'R' : 'T';
  checkEffects(t.effects, stage, `${where}.effects`, collect);
  // cancelBust/keepTable 은 beforeBust 전용(단계 X 로 이미 보장) — 역방향: beforeBust 에 다른 op 도 허용
}
function checkModifiers(m, where, collect) {
  if (!m || typeof m !== 'object') return err(`${where}: modifiers 객체 아님`);
  for (const [k, v] of Object.entries(m)) {
    if (!MODIFIER_KEYS.includes(k)) { err(`${where}: 알 수 없는 수정자 ${k}`); continue; }
    if (BOOL_MODIFIERS.includes(k)) { if (v !== true) err(`${where}: ${k} 는 true 만`); continue; }
    if (k === 'rarityDelta') {
      for (const [r, d] of Object.entries(v)) if (!['common', 'uncommon', 'rare'].includes(r) || !Number.isInteger(d)) err(`${where}: rarityDelta 오류`);
      continue;
    }
    if (!Number.isInteger(v)) err(`${where}: ${k} 정수 아님`);
    if (k === 'luckBase' && Math.abs(v) > 15) err(`${where}: luckBase ±15 초과(설계 규칙)`);
    if (k === 'bustDamagePct' && v < 0) err(`${where}: bustDamagePct 음수`);
    if (collect && !TEXT_SKIP_MODIFIERS.includes(k)) collect.push(Math.abs(v));
  }
}
function checkTextNumbers(id, text, nums) {
  const present = numbersIn(text);
  for (const n of nums) if (!present.has(n)) err(`${id}: text 에 수치 ${n} 이(가) 없음 — "${text}"`);
}

// ---------- 유물 ----------
const allIds = new Map();
function regId(id, file) {
  if (typeof id !== 'string' || !ID_RE.test(id)) err(`${file}: ID 규칙 위반 ${id}`);
  if (allIds.has(id)) err(`${file}: ID 중복 ${id}(먼저 ${allIds.get(id)})`);
  allIds.set(id, file);
}
const relicsRaw = load('relics');
const relics = relicsRaw?.relics ?? [];
if (relicsRaw) {
  if (!Array.isArray(relics)) err('relics.json: 최상위 {relics: []} 아님');
  const kindCount = { starter: 0, common: 0, boss: 0, event: 0 };
  const starterSpecies = new Set();
  for (const r of relics) {
    const id = r.id;
    regId(id, 'relics');
    if (!id?.startsWith('REL_')) err(`${id}: 접두 REL_ 아님`);
    for (const k of ['name', 'kind', 'text', 'art']) if (typeof r[k] !== 'string' || !r[k]) err(`${id}: ${k} 누락`);
    for (const k of Object.keys(r)) if (!['id', 'name', 'kind', 'species', 'text', 'art', 'flavor', 'triggers', 'modifiers', 'manual', 'unlock'].includes(k)) err(`${id}: 알 수 없는 키 ${k}`);
    if (!RELIC_KINDS.includes(r.kind)) err(`${id}: kind 오류 ${r.kind}`); else kindCount[r.kind] += 1;
    if (r.kind === 'starter') {
      if (!SPECIES.includes(r.species)) err(`${id}: starter 는 species 필수`);
      else if (starterSpecies.has(r.species)) err(`${id}: 종족 ${r.species} 시작 유물 중복`); else starterSpecies.add(r.species);
    } else if (r.species !== undefined) err(`${id}: starter 아닌데 species 있음`);
    if (r.art !== `relic_${id.slice(4).toLowerCase()}`) err(`${id}: art 는 relic_${id.slice(4).toLowerCase()} 이어야 함(ART_BIBLE §12.1), 현재 ${r.art}`);
    if (!r.flavor) warn(`${id}: flavor 없음`);
    if (r.text && r.text.length > 70) warn(`${id}: text 70자 초과(${r.text.length})`);
    const nums = [];
    if (r.triggers) {
      if (!Array.isArray(r.triggers) || r.triggers.length === 0) err(`${id}: triggers 배열 아님/비어 있음`);
      else r.triggers.forEach((t, i) => checkTrigger(t, `${id}.triggers[${i}]`, nums));
    }
    if (r.modifiers) checkModifiers(r.modifiers, `${id}.modifiers`, nums);
    if (r.manual) {
      if (typeof r.manual.label !== 'string' || !Number.isInteger(r.manual.perCombat) || r.manual.perCombat < 1) err(`${id}: manual 형식 오류`);
      checkEffects(r.manual.effects, 'M', `${id}.manual.effects`, nums);
      const pc = r.manual.perCombat;
      if (!numbersIn(r.text).has(pc)) err(`${id}: text 에 perCombat ${pc} 없음`);
    }
    if (!r.triggers && !r.modifiers && !r.manual) err(`${id}: 효과 없음(triggers/modifiers/manual 중 하나 필요)`);
    if (r.unlock && !(typeof r.unlock.ach === 'string')) err(`${id}: unlock.ach 형식 오류`);
    checkTextNumbers(id, r.text, nums);
  }
  if (relics.length !== 60) err(`유물 수 ${relics.length} ≠ 60`);
  const want = { starter: 6, common: 38, boss: 12, event: 4 };
  for (const [k, n] of Object.entries(want)) if (kindCount[k] !== n) err(`유물 kind ${k} 수 ${kindCount[k]} ≠ ${n}`);
  // rewindTurn 은 manual 밖에서 금지 — 트리거 안에서 쓰면 OPS 'M' 때문에 단계 오류로 이미 잡힌다.
  // "빌드를 바꾸는" 유물 비율(설계 지침: 절반 이상) — 단순 스탯(maxHp·골드·할인·회복·슬롯·드로우만)으로 분류
  const STAT_ONLY = new Set(['REL_fat_wallet', 'REL_discount_card', 'REL_extra_pocket', 'REL_neon_heart', 'REL_snack_bag', 'REL_lucky_cat',
    'REL_spare_change', 'REL_big_hand', 'REL_first_sip', 'REL_fourth_choice', 'REL_gilded_frame']);
  const statOnly = relics.filter((r) => STAT_ONLY.has(r.id)).length;
  if (statOnly * 2 > relics.length) err(`단순 스탯 유물이 절반 초과(${statOnly}/${relics.length})`);
  else console.log(`유물: 빌드 변경형 ${relics.length - statOnly} / 단순 스탯 ${statOnly}`);
}

// ---------- 소모품 ----------
const itemsRaw = load('items');
const items = itemsRaw?.items ?? [];
if (itemsRaw) {
  for (const it of items) {
    const id = it.id;
    regId(id, 'items');
    if (!id?.startsWith('ITM_')) err(`${id}: 접두 ITM_ 아님`);
    for (const k of ['name', 'text', 'art']) if (typeof it[k] !== 'string' || !it[k]) err(`${id}: ${k} 누락`);
    for (const k of Object.keys(it)) if (!['id', 'name', 'text', 'art', 'price', 'effects', 'target', 'flavor'].includes(k)) err(`${id}: 알 수 없는 키 ${k}`);
    if (!(Number.isInteger(it.price) && it.price >= 40 && it.price <= 60)) err(`${id}: price 40~60 아님(${it.price})`);
    if (it.art !== `consum_${id.slice(4).toLowerCase()}`) err(`${id}: art 는 consum_${id.slice(4).toLowerCase()} 이어야 함(ART_BIBLE §12.1), 현재 ${it.art}`);
    if (it.target !== undefined && !['none', 'tableCoin'].includes(it.target)) err(`${id}: target 오류`);
    const nums = [];
    checkEffects(it.effects, 'T', `${id}.effects`, nums); // I∪P (= T 와 같은 집합)
    const needsTable = JSON.stringify(it.effects).includes('"choose"');
    if (needsTable && it.target !== 'tableCoin') err(`${id}: choose 효과는 target:"tableCoin" 필요`);
    if (!needsTable && it.target === 'tableCoin') err(`${id}: tableCoin 인데 choose 효과 없음`);
    if (!Array.isArray(it.effects) || it.effects.length === 0) err(`${id}: effects 비어 있음`);
    checkTextNumbers(id, it.text, nums);
  }
  if (items.length !== 15) err(`소모품 수 ${items.length} ≠ 15`);
}

// ---------- 업적 ----------
const achRaw = load('achievements');
const achs = achRaw?.achievements ?? [];
const coinsRaw = existsSync(new URL('coins.json', DATA_DIR)) ? load('coins') : null;
const coinIds = coinsRaw ? new Set(coinsRaw.coins.map((c) => c.id)) : new Set(KNOWN_COINS);
const relicIds = new Set(relics.map((r) => r.id));
const achIds = new Set(achs.map((a) => a.id));
const rewardedCoins = new Set();
if (achRaw) {
  for (const a of achs) {
    const id = a.id;
    regId(id, 'achievements');
    if (!id?.startsWith('ACH_')) err(`${id}: 접두 ACH_ 아님`);
    for (const k of ['name', 'text', 'icon']) if (typeof a[k] !== 'string' || !a[k]) err(`${id}: ${k} 누락`);
    for (const k of Object.keys(a)) if (!['id', 'name', 'text', 'icon', 'cond', 'reward'].includes(k)) err(`${id}: 알 수 없는 키 ${k}`);
    if (a.icon !== `badge_${id.toLowerCase()}`) err(`${id}: icon 은 badge_${id.toLowerCase()} 이어야 함, 현재 ${a.icon}`);
    const c = a.cond;
    if (!c || typeof c !== 'object') err(`${id}: cond 누락`);
    else if ('custom' in c) {
      if (Object.keys(c).length !== 1) err(`${id}: custom 조건은 custom 키만`);
      if (!ACH_CUSTOM.includes(c.custom)) err(`${id}: 알 수 없는 custom ${c.custom}`);
    } else {
      for (const k of Object.keys(c)) if (!['stat', 'op', 'value', 'scope'].includes(k)) err(`${id}: cond 키 오류 ${k}`);
      if (!['>=', '=='].includes(c.op)) err(`${id}: cond.op 는 >= 또는 ==`);
      if (!Number.isInteger(c.value) || c.value < 0) err(`${id}: cond.value 오류`);
      if (!ACH_STATS[c.scope]) err(`${id}: scope 오류 ${c.scope}`);
      else if (!ACH_STATS[c.scope].includes(c.stat)) err(`${id}: scope ${c.scope} 에 stat ${c.stat} 없음`);
      if (!numbersIn(a.text).has(c.value) && c.value > 1) err(`${id}: text 에 조건 수치 ${c.value} 없음`);
    }
    if (a.reward !== undefined) {
      const rw = a.reward;
      if (!REWARD_TYPES.includes(rw?.type) || typeof rw?.id !== 'string') err(`${id}: reward 형식 오류`);
      else if (rw.type === 'species' && !SPECIES.includes(rw.id)) err(`${id}: reward 종족 없음 ${rw.id}`);
      else if (rw.type === 'coin') { if (!coinIds.has(rw.id)) err(`${id}: reward 코인 없음 ${rw.id}`); rewardedCoins.add(rw.id); }
      else if (rw.type === 'relic' && !relicIds.has(rw.id)) err(`${id}: reward 유물 없음 ${rw.id}`);
      else if (rw.type === 'avatar' && !/^AV_[a-z0-9_]+$/.test(rw.id)) err(`${id}: 아바타 ID 규칙 ${rw.id}`);
      else if (rw.type === 'title' && !/^TITLE_[a-z0-9_]+$/.test(rw.id)) err(`${id}: 타이틀 ID 규칙 ${rw.id}`);
    }
  }
  if (achs.length !== 30) err(`업적 수 ${achs.length} ≠ 30`);
  // 해금 코인은 반드시 어떤 업적의 보상에 등장(DATA_SCHEMA §12-9)
  const unlockCoins = coinsRaw ? coinsRaw.coins.filter((c) => c.unlock?.ach).map((c) => c) : GDD_UNLOCK_COINS.map((id) => ({ id }));
  for (const c of unlockCoins) {
    if (!rewardedCoins.has(c.id)) err(`해금 코인 ${c.id} 가 어떤 업적 보상에도 없음`);
    if (c.unlock?.ach && !achIds.has(c.unlock.ach)) err(`코인 ${c.id} 의 unlock.ach ${c.unlock.ach} 업적 없음`);
    if (c.unlock?.ach) {
      const a = achs.find((x) => x.id === c.unlock.ach);
      if (a && !(a.reward?.type === 'coin' && a.reward.id === c.id)) err(`코인 ${c.id} 의 unlock.ach ${c.unlock.ach} 보상이 그 코인이 아님`);
    }
  }
  for (const r of relics) if (r.unlock?.ach && !achIds.has(r.unlock.ach)) err(`유물 ${r.id} 의 unlock.ach ${r.unlock.ach} 업적 없음`);
  // GDD §8.3 보상 표와 대조
  const GDD_REWARDS = {
    ACH_act3: ['species', 'SP_null'], ACH_house_down: ['species', 'SP_echo'], ACH_edge_10: ['coin', 'RAR_golden_edge'], ACH_trip_12: ['coin', 'RAR_overdose'],
    ACH_no_bust_run: ['coin', 'RAR_house_key'], ACH_call_10: ['coin', 'RAR_dealer_glove'], ACH_one_turn_boss: ['coin', 'RAR_singularity'],
    ACH_streak_8: ['relic', 'REL_pattern_book'], ACH_first_bust: ['coin', 'COM_cool_breeze'], ACH_all_species: ['avatar', 'AV_rainbow'],
    ACH_dose_10: ['title', 'TITLE_house_nightmare'], ACH_codex_coins: ['avatar', 'AV_golden_coin'],
  };
  for (const [aid, [type, rid]] of Object.entries(GDD_REWARDS)) {
    const a = achs.find((x) => x.id === aid);
    if (!a) err(`GDD 업적 ${aid} 없음`);
    else if (a.reward?.type !== type || a.reward?.id !== rid) err(`${aid}: 보상이 GDD(${type} ${rid})와 다름`);
  }
}

// ---------- 상수(RULES §1·§13·GDD §6.5 와 정확히 일치) ----------
const constants = load('constants');
if (constants) {
  const EXPECT = {
    BASE_MOJO: 3, BASE_DRAW: 5, HAND_MAX: 10, TABLE_MAX: 10, LUCK_MIN: -60, LUCK_MAX: 60, P_MIN: 5, P_MAX: 95, EDGE_BASE: 2, EDGE_MAX: 50,
    TRIP_SAFE: 4, TRIP_MAX: 12, BUST_STEP: 20, BUST_CAP: 95, PUSH_TRIP: 2, CALLS_PER_TURN: 1, CALL_MUL_PCT: 150, STREAK_BONUS: 2, ENEMY_MAX: 3,
    ITEM_SLOTS: 3, MAX_TRIGGER_DEPTH: 16, START_GOLD: 99, REST_HEAL_PCT: 30, ACT_HEAL_PCT: 25, REMOVE_BASE: 60, REMOVE_STEP: 20, SKIP_GOLD: 5,
    GOLD: { normal: [10, 18], elite: [25, 35], boss: [70, 90] }, ITEM_DROP_PCT: { normal: 25, elite: 50 },
    RARITY_WEIGHTS: { normal: { common: 62, uncommon: 31, rare: 7 }, elite: { common: 50, uncommon: 38, rare: 12 }, boss: { common: 0, uncommon: 50, rare: 50 } },
    SHOP: { coinPrice: { common: 45, uncommon: 70, rare: 110 }, relicPrice: { common: 140, boss: 200 }, coins: [3, 1, 1], relics: 2, items: 3,
      itemPrice: [40, 60], service: { upgrade: 75, merge: 50, reforge: 45 }, priceVarPct: [90, 110] },
    SCORE: { kill: 10, elite: 50, boss: 200, floor: 5, hpMul: 2, goldDiv: 2, edge: 25, streak: 15, timeBase: 2700, timeDiv: 10 },
    RUN_ROWS: { act: 10, final: 3 }, MAP_COLS: 3, BUST_DAMAGE_PCT: 100, CALL_LUCK_DELTA: 5, MERGED_HEADS: 5, MERGED_EDGE: 3, RELIC_FALLBACK_GOLD: 50,
    STREAK_TIERS: { bonus: 2, draw: 3, mojo: 4, call: 5 },
  };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [k, v] of Object.entries(EXPECT)) if (!eq(constants[k], v)) err(`constants.${k} = ${JSON.stringify(constants[k])} ≠ RULES ${JSON.stringify(v)}`);
  // 도즈 1~10 연속·GDD §6.5
  const doses = constants.DOSES;
  if (!Array.isArray(doses) || doses.length !== 10) err('constants.DOSES 는 10개');
  else doses.forEach((d, i) => { if (d.n !== i + 1) err(`DOSES[${i}].n ≠ ${i + 1}`); if (typeof d.text !== 'string') err(`DOSES[${i}] text 없음`); if (d.modifiers) checkModifiers(d.modifiers, `DOSES[${i}].modifiers`, null); });
  const dose = (n) => doses?.[n - 1] ?? {};
  if (dose(1).enemyHpPct !== 110) err('도즈 1 적 체력 +10%');
  if (dose(2).extraElite !== true) err('도즈 2 정예 추가');
  if (dose(3).startGold !== 60) err('도즈 3 시작 골드 60');
  if (dose(4).modifiers?.tripSafe !== -1) err('도즈 4 안전선 −1');
  if (dose(5).bossHpPct !== 120 || dose(5).bossDmgPct !== 110) err('도즈 5 보스 +20%/+10%');
  if (dose(6).restHealPct !== 20) err('도즈 6 휴식 20%');
  if (dose(7).edgeBase !== 1) err('도즈 7 가장자리 1%');
  if (dose(8).modifiers?.calls !== -1 || dose(8).startCurse !== 'CUR_lead_slug') err('도즈 8 콜 0·저주 1장');
  if (dose(9).enemyStrength !== 1) err('도즈 9 힘 +1');
  if (dose(10).houseHp !== 400 || dose(10).sealRelic !== true) err('도즈 10 하우스 400·봉인');
  // 상태 범위 = RULES §5
  const SR = { strength: [-99, 99], dexterity: [-99, 99], weak: [0, 99], vulnerable: [0, 99], frail: [0, 99], melt: [0, 99], spikes: [0, 99], regen: [0, 99],
    stun: [0, 1], marked: [0, 99], blessed: [0, 12], jinx: [0, 12], glitch: [0, 9], hex: [0, 9], dazed: [0, 5], tilt: [0, 4], chill: [0, 9], hype: [0, 9] };
  if (!eq(constants.STATUS_RANGE, SR)) err('constants.STATUS_RANGE ≠ RULES §5');
}

// ---------- 결과 ----------
for (const w of warns) console.log(`경고: ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`오류: ${e}`);
  console.error(`\n실패: 오류 ${errors.length}건, 경고 ${warns.length}건`);
  process.exit(1);
}
console.log(`통과: 유물 ${relics.length}(시작 6·일반 38·보스 12·이벤트 4), 소모품 ${items.length}, 업적 ${achs.length}, 상수 OK, 경고 ${warns.length}건` +
  (coinsRaw ? ` (coins.json ${coinsRaw.coins.length}장과 교차 검사)` : ' (coins.json 없음 — GDD 코인 ID 로 검사)'));
