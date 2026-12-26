#!/usr/bin/env node
// TRIPFLIP C4 자체 점검: data/events.json · data/acts.json · data/flavor.json · data/lore.json
// 실행: node tools/validate_events.mjs   (의존성 0, 오류가 있으면 종료 코드 1)
// 검사: ID 유일성·정규식, 미정의 참조(코인·유물·소모품·적·종족·이벤트·에셋 슬러그), R 단계 op 제약,
//       chance.p 범위, require var, 수량(25 = 공용 13 + 막별 4), label 수치 ↔ 효과 수치 일치,
//       acts(rowTemplates 길이·템플릿 이름·도즈 1~10 연속), flavor 풀 크기, lore 커버리지(적 42·보스 7·종족 6).
// 다른 에이전트의 data/coins.json 등이 있으면 그 ID 로도 교차 확인하고, 없으면 GDD §7 의 ID 목록(아래)을 믿는다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

function loadJson(name) {
  const p = path.join(DATA, name);
  if (!fs.existsSync(p)) { err(`${name}: 파일 없음`); return null; }
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { err(`${name}: JSON.parse 실패 — ${e.message}`); return null; }
}

// ---------------------------------------------------------------- GDD §7 ID 목록(정본 참조용)
const GDD = {
  coins: `BAS_jab BAS_shell BAS_penny CUR_lead_slug CUR_bad_vibe
GLM_star_chart GLM_fortune_dart GLM_oracle_eye GLM_wish_bell MOG_spore_bomb MOG_mushroom_drum MOG_chill_spore MOG_cap_shield
CAR_shell_slam CAR_spike_curl CAR_tide_pool CAR_claw ZIZ_spark_chain ZIZ_eel_tail ZIZ_pulse ZIZ_current
NUL_shade_blade NUL_inverse_coin NUL_void_drum NUL_shadow_mirror ECH_twin_coin ECH_jelly_wall ECH_echo_bell ECH_resonator
COM_laser_lollipop COM_bubble_shield COM_streak_hammer COM_lucky_clover COM_double_dip COM_glow_worm COM_neon_dart COM_slime_sling
COM_mushroom_tea COM_wobble COM_flipflop COM_mojo_bean COM_cool_breeze COM_hype_horn COM_tail_tack COM_heads_hammer COM_rubber_wall
COM_glitter_bomb COM_call_card COM_dizzy_disc COM_pocket_sun COM_pocket_moon COM_sticky_gum COM_vanish_star COM_echo_drop COM_peek_lens
COM_bless_bead COM_edge_file
UNC_mirror UNC_loaded_die UNC_triple_threat UNC_bank_vault UNC_hot_streak UNC_jackpot_lever UNC_insurance_chip UNC_fortune_cookie
UNC_tails_tax UNC_heads_up UNC_blink UNC_duplicator UNC_spike_shell UNC_acid_rain UNC_void_coin UNC_time_warp UNC_glitch_coin
UNC_chill_pill UNC_rally_cry UNC_marked_card UNC_safety_net UNC_prophecy
RAR_third_eye RAR_golden_edge RAR_infinity_coin RAR_house_key RAR_fate_dial RAR_chain_lightning RAR_wild_coin RAR_phoenix
RAR_dealer_glove RAR_overdose RAR_singularity`,
  relics: `REL_lucky_antenna REL_spore_cap REL_chitin_plate REL_eel_coil REL_void_pupil REL_twin_bell
REL_insurance REL_chill_stone REL_hot_sauce REL_weighted_coin REL_tails_charm REL_rabbit_foot REL_crystal_ball REL_callers_ring
REL_double_or_nothing REL_edge_grinder REL_fat_wallet REL_discount_card REL_extra_pocket REL_big_hand REL_mojo_jar REL_first_sip
REL_neon_heart REL_snack_bag REL_lucky_cat REL_pair_pin REL_triple_crown REL_pattern_book REL_spike_bracelet REL_slime_armor
REL_moon_dust REL_laser_pointer REL_tail_lamp REL_flip_glove REL_retoss_token REL_spare_change REL_gilded_frame REL_fourth_choice
REL_hex_breaker REL_tilt_guard REL_bust_battery REL_shadow_dice REL_sun_dice REL_merge_glue
REL_house_chip REL_loaded_pouch REL_void_dial REL_greed_engine REL_monks_calm REL_edge_lord REL_prophets_tongue REL_echo_chamber
REL_infinite_bag REL_blood_chips REL_time_loop REL_croupier_badge
REL_cracked_mirror REL_moth_wings REL_dealers_eye REL_lucky_sevens`,
  items: `ITM_trip_candy ITM_luck_drop ITM_mirror_candy ITM_retoss_jelly ITM_mojo_soda ITM_heal_jelly ITM_bubble_wrap ITM_chill_mint
ITM_hype_pepper ITM_bless_incense ITM_clone_jelly ITM_oracle_lens ITM_antidote ITM_firecracker ITM_call_token`,
  enemies: `EN_slime_slot EN_spore_puff EN_moon_snail EN_gloop_twins EN_cap_dancer EN_drip_bat EN_mush_knight EN_neon_tadpole EN_puddle_mime EN_lantern_jelly
EN_mirror_cactus EN_sand_scorp EN_prism_hawk EN_mirage_fox EN_dune_worm EN_glass_beetle EN_fractal_lizard EN_kaleido_moth EN_oasis_frog EN_sand_dealer_jr
EN_pixel_monk EN_static_choir_boy EN_stained_ghost EN_error_gargoyle EN_scanline_snake EN_glitch_cherub EN_404_acolyte EN_chroma_wisp EN_bell_golem EN_corrupted_jelly`,
  elites: `EL_mush_shaman EL_slot_golem EL_moon_rabbit EL_gloop_mother EL_mirror_knight EL_sand_sphinx EL_kaleido_queen EL_dune_colossus
EL_bishop_shadow EL_choir_master EL_glitch_seraph EL_pit_boss`,
  bosses: `BOSS_slime_croupier BOSS_moon_moth BOSS_mirage_twins BOSS_sand_dealer BOSS_bishop_404 BOSS_choir_static BOSS_the_house`,
  species: `SP_glim SP_moog SP_carapace SP_zizi SP_null SP_echo`,
  events: `EV_coin_well EV_street_flipper EV_mushroom_tea_house EV_lost_tourist EV_mirror_booth EV_vending_alien EV_forge_of_faces EV_pawn_shop
EV_tarot_slug EV_bad_trip_memory EV_coin_collector EV_zen_garden EV_gacha_machine
EV_melting_clock EV_spore_cloud EV_moon_pool EV_jelly_wedding EV_mirage_market EV_sand_oracle EV_glass_desert EV_cactus_duel
EV_confession_booth EV_broken_stained_glass EV_glitch_altar EV_pit_boss_office`,
  actEvents: {
    1: ['EV_melting_clock', 'EV_spore_cloud', 'EV_moon_pool', 'EV_jelly_wedding'],
    2: ['EV_mirage_market', 'EV_sand_oracle', 'EV_glass_desert', 'EV_cactus_duel'],
    3: ['EV_confession_booth', 'EV_broken_stained_glass', 'EV_glitch_altar', 'EV_pit_boss_office'],
  },
  actBosses: { 1: ['BOSS_slime_croupier', 'BOSS_moon_moth'], 2: ['BOSS_mirage_twins', 'BOSS_sand_dealer'], 3: ['BOSS_bishop_404', 'BOSS_choir_static'], 4: ['BOSS_the_house'] },
};
const setOf = (s) => new Set(s.split(/\s+/).filter(Boolean));
const IDS = {
  coins: setOf(GDD.coins), relics: setOf(GDD.relics), items: setOf(GDD.items),
  enemies: new Set([...setOf(GDD.enemies), ...setOf(GDD.elites)]), bosses: setOf(GDD.bosses), species: setOf(GDD.species), events: setOf(GDD.events),
};
if (IDS.coins.size !== 90) err(`GDD 코인 목록이 90개가 아님(${IDS.coins.size}) — 검증기 자체 오류`);
if (IDS.relics.size !== 60) err(`GDD 유물 목록이 60개가 아님(${IDS.relics.size})`);
if (IDS.items.size !== 15) err(`GDD 소모품 목록이 15개가 아님(${IDS.items.size})`);
if (IDS.enemies.size !== 42) err(`GDD 적 목록이 42개가 아님(${IDS.enemies.size})`);

// 다른 담당 파일이 있으면 교차 확인(읽기만)
function crossCheck(file, key, set, label) {
  const p = path.join(DATA, file);
  if (!fs.existsSync(p)) return;
  try {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const ids = new Set((j[key] || []).map((x) => x.id));
    const party = new Set((j[key] || []).flatMap((x) => x.party || []));   // 다개체 보스·정예의 동반 개체 ID 는 GDD 표에 없다
    for (const id of set) if (!ids.has(id)) warn(`${label} ${id} 가 ${file} 에 없음(GDD 에는 있음)`);
    for (const id of ids) if (!set.has(id) && !party.has(id)) warn(`${file} 의 ${id} 는 GDD 목록에 없음(검증기 목록 갱신 필요)`);
  } catch (e) { warn(`${file} 교차 확인 실패: ${e.message}`); }
}
crossCheck('coins.json', 'coins', IDS.coins, '코인');
crossCheck('relics.json', 'relics', IDS.relics, '유물');
crossCheck('items.json', 'items', IDS.items, '소모품');
crossCheck('enemies.json', 'enemies', IDS.enemies, '적');
crossCheck('bosses.json', 'bosses', IDS.bosses, '보스');
crossCheck('species.json', 'species', IDS.species, '종족');

// ---------------------------------------------------------------- DSL(R 단계) 검사
const ID_RE = /^[A-Z]+_[a-z0-9_]+$/;
const RARITIES = new Set(['common', 'uncommon', 'rare']);
// 엔진 계약(src/shared/constants.js, O0)이 있으면 그 목록을 정본으로 쓴다(수정자 키·R 단계 op·런 조건 변수·템플릿). 없으면 DATA_SCHEMA 기본 목록.
let MODIFIER_KEYS = new Set(['maxHp', 'mojoPerTurn', 'firstTurnMojo', 'drawPerTurn', 'firstTurnDraw', 'handMax', 'tableMax', 'luckBase', 'luckPerTurn',
  'headsBonus', 'edgeBonus', 'tripSafe', 'tripMulBonus', 'calls', 'callMulPct', 'streakBonus', 'keepBlockPct', 'bustDamagePct', 'tailsBonus',
  'headsPayoutBonus', 'payoutBonus', 'damageTakenFlat', 'damageTakenPct', 'shopDiscountPct', 'rewardChoices', 'rarityDelta', 'restHealBonus',
  'goldBonusPct', 'skipGoldBonus', 'itemSlots', 'ignoreFirstVibe', 'tiltImmune', 'noTrip', 'dazedOnBust', 'swapAllFaces', 'startSpikes', 'startForesight']);
let RUN_OPS = new Set(['heal', 'loseHp', 'maxHp', 'addCoin', 'foresee', 'gold', 'relic', 'item', 'coinChoice', 'upgradeFace', 'removeCoin', 'mergeCoin',
  'transformCoin', 'swapFaces', 'combat', 'setFlag', 'modifier', 'loseRelic', 'nextCombat', 'shop', 'if', 'repeat']);
let RUN_VARS = new Set(['gold', 'hp', 'maxHp', 'pouchSize', 'act', 'dose', 'relicCount', 'pairs', 'curses']);
let PLAYER_STATUSES = new Set(['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
let ENGINE_TEMPLATES = null;
try {
  const C = await import(path.join(ROOT, 'src', 'shared', 'constants.js'));
  if (C.MODIFIER_KEYS) MODIFIER_KEYS = new Set(C.MODIFIER_KEYS);
  if (C.OPS) RUN_OPS = new Set(Object.keys(C.OPS).filter((k) => C.OPS[k].includes('R')));
  if (C.COND_EXTRA_VARS) RUN_VARS = new Set(['gold', 'hp', 'maxHp', 'pouchSize', ...C.COND_EXTRA_VARS.filter((v) => ['act', 'dose', 'relicCount', 'pairs', 'curses'].includes(v))]);
  if (C.STATUS_KEYS) PLAYER_STATUSES = new Set(C.STATUS_KEYS.filter((s) => !(C.ENEMY_ONLY_STATUSES || []).includes(s)));
  if (C.ROW_TEMPLATES) ENGINE_TEMPLATES = new Set(C.ROW_TEMPLATES);
  console.log('엔진 계약 constants.js 로드됨 — R op/수정자/조건 변수/템플릿 목록을 계약 기준으로 검사');
} catch { console.log('constants.js 없음 — DATA_SCHEMA 기본 목록으로 검사'); }
const SCALE_BY = new Set(['trip', 'luck', 'streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount', 'block', 'mojo', 'missingHp',
  'strength', 'handSize', 'callsLeft', 'stacks']);
const REQUIRE_VARS = RUN_VARS;
const COND_OPS = new Set(['<', '<=', '==', '>=', '>', '!=']);
const isInt = (v) => Number.isInteger(v);

function checkCond(c, where) {
  if (!c || typeof c !== 'object') return err(`${where}: cond 객체 아님`);
  if (c.all) return c.all.forEach((x, i) => checkCond(x, `${where}.all[${i}]`));
  if (c.any) return c.any.forEach((x, i) => checkCond(x, `${where}.any[${i}]`));
  if (c.not) return checkCond(c.not, `${where}.not`);
  if (c.pattern) return err(`${where}: 이벤트 require 에 pattern 사용 불가`);
  if (typeof c.var !== 'string') return err(`${where}: var 없음`);
  if (!COND_OPS.has(c.op)) err(`${where}: op '${c.op}' 불명`);
  if (!isInt(c.value)) err(`${where}: value 정수 아님`);
  if (c.var.startsWith('hasRelic:')) { const id = c.var.slice(9); if (!IDS.relics.has(id)) err(`${where}: 미정의 유물 ${id}`); return; }
  if (c.var.startsWith('hasFlag:')) return;
  if (!REQUIRE_VARS.has(c.var)) err(`${where}: 이벤트 require 에 허용되지 않는 var '${c.var}'`);
}

// 효과를 순회하며 (op, 인자) 검사. refs 에 참조 ID 수집. 반환: 효과 요약 목록(수치 일치 검사용)
function checkEffects(list, where, out) {
  if (!Array.isArray(list)) return err(`${where}: effects 배열 아님`);
  list.forEach((e, i) => checkEffect(e, `${where}[${i}]`, out));
}
function checkEffect(e, where, out) {
  if (!e || typeof e !== 'object' || typeof e.op !== 'string') return err(`${where}: 효과 객체/op 없음`);
  if (!RUN_OPS.has(e.op)) return err(`${where}: op '${e.op}' 는 런(R) 단계에서 허용되지 않음`);
  const need = (k, pred, msg) => { if (!pred(e[k])) err(`${where}(${e.op}): ${k} ${msg}`); };
  switch (e.op) {
    case 'heal':
      need('n', isInt, '정수 필요');
      if (e.scale) { if (!SCALE_BY.has(e.scale.by)) err(`${where}: scale.by '${e.scale.by}' 불명`); if (e.scale.div !== undefined && e.scale.div < 1) err(`${where}: scale.div ≥ 1`); }
      else if (e.n <= 0) err(`${where}: heal n ≤ 0`);
      out.push({ op: 'heal', n: e.n, scaled: !!e.scale || e.n >= 999 }); break;   // n ≥ 999 = "전부 회복"(maxHp 로 잘림, 계약 §12.2)
    case 'loseRelic':
      if (e.scope !== undefined && !['choose', 'random'].includes(e.scope)) err(`${where}: loseRelic scope`);
      if (e.gold !== undefined && !(isInt(e.gold) && e.gold >= 0)) err(`${where}: loseRelic gold`);
      out.push({ op: 'loseRelic', gold: e.gold ?? 0 }); break;
    case 'nextCombat':
      if (!PLAYER_STATUSES.has(e.status)) err(`${where}: nextCombat status '${e.status}' 불명/플레이어 불가`);
      if (!(isInt(e.n) && e.n !== 0)) err(`${where}: nextCombat n`);
      out.push({ op: 'nextCombat', status: e.status, n: e.n }); break;
    case 'shop':
      if (e.discountPct !== undefined && !(isInt(e.discountPct) && e.discountPct >= 0 && e.discountPct <= 90)) err(`${where}: shop discountPct 0~90`);
      if (e.single !== undefined && typeof e.single !== 'boolean') err(`${where}: shop single boolean`);
      out.push({ op: 'shop', discountPct: e.discountPct ?? 0 }); break;
    case 'loseHp': need('n', (v) => isInt(v) && v > 0, '양의 정수 필요'); out.push({ op: 'loseHp', n: e.n }); break;
    case 'maxHp': need('n', (v) => isInt(v) && v !== 0, '0 아닌 정수 필요'); out.push({ op: 'maxHp', n: e.n }); break;
    case 'gold': need('n', (v) => isInt(v) && v !== 0, '0 아닌 정수 필요'); out.push({ op: 'gold', n: e.n }); break;
    case 'foresee': need('n', (v) => isInt(v) && v > 0, '양의 정수 필요'); out.push({ op: 'foresee', n: e.n }); break;
    case 'addCoin':
      if (!IDS.coins.has(e.coin)) err(`${where}: 미정의 코인 ${e.coin}`);
      if (e.to !== 'pouch') err(`${where}: R 단계 addCoin 은 to:"pouch" 만 허용(현재 ${e.to})`);
      if (e.temp !== false) err(`${where}: 주머니 영구 추가는 temp:false 명시`);
      if (e.n !== undefined && !(isInt(e.n) && e.n >= 1)) err(`${where}: n ≥ 1`);
      if (e.up) for (const f of Object.keys(e.up)) if (!['H', 'T'].includes(f) || ![0, 1].includes(e.up[f])) err(`${where}: up 형식 오류`);
      out.push({ op: 'addCoin', coin: e.coin }); break;
    case 'relic':
      if (!['common', 'boss', 'any'].includes(e.kind)) err(`${where}: relic.kind '${e.kind}' 불명`);
      if (e.id !== undefined && !IDS.relics.has(e.id)) err(`${where}: 미정의 유물 ${e.id}`);
      out.push({ op: 'relic', kind: e.kind, id: e.id }); break;
    case 'item':
      if (e.id !== undefined && !IDS.items.has(e.id)) err(`${where}: 미정의 소모품 ${e.id}`);
      out.push({ op: 'item', id: e.id }); break;
    case 'coinChoice':
      if (e.count !== undefined && !(isInt(e.count) && e.count >= 1 && e.count <= 4)) err(`${where}: count 1~4`);
      if (e.rarity !== undefined && !RARITIES.has(e.rarity)) err(`${where}: rarity '${e.rarity}' 불명`);
      out.push({ op: 'coinChoice', count: e.count ?? 3, rarity: e.rarity }); break;
    case 'upgradeFace':
      if (!['choose', 'random'].includes(e.scope)) err(`${where}: scope 불명`);
      if (!['H', 'T', 'any'].includes(e.face)) err(`${where}: face 불명`);
      out.push({ op: 'upgradeFace' }); break;
    case 'removeCoin':
      if (!['choose', 'allCurses'].includes(e.scope ?? 'choose')) err(`${where}: removeCoin scope 는 choose|allCurses`);
      if (e.scope === 'allCurses') { if (e.n !== undefined || e.sameId !== undefined) err(`${where}: allCurses 에는 n/sameId 없음`); out.push({ op: 'removeCoin', all: true }); break; }
      if (!(isInt(e.n ?? 1) && (e.n ?? 1) >= 1 && (e.n ?? 1) <= 3)) err(`${where}: n 1~3`);
      if (e.sameId !== undefined && (typeof e.sameId !== 'boolean' || (e.sameId && (e.n ?? 1) < 2))) err(`${where}: sameId 는 boolean, n ≥ 2 일 때만`);
      out.push({ op: 'removeCoin', n: e.n ?? 1 }); break;
    case 'mergeCoin': out.push({ op: 'mergeCoin' }); break;
    case 'transformCoin':
      if (!['choose', 'random'].includes(e.scope)) err(`${where}: scope 불명`);
      if (e.rarity !== undefined && !RARITIES.has(e.rarity)) err(`${where}: rarity 불명`);
      if (e.face !== undefined && !['H', 'T'].includes(e.face)) err(`${where}: face 불명`);
      out.push({ op: 'transformCoin', rarity: e.rarity, face: e.face }); break;
    case 'swapFaces': if (e.scope !== 'choose') err(`${where}: swapFaces scope 는 choose`); out.push({ op: 'swapFaces' }); break;
    case 'combat': {
      if (!Array.isArray(e.encounter) || e.encounter.length < 1 || e.encounter.length > 3) err(`${where}: encounter 1~3`);
      else for (const id of e.encounter) if (!IDS.enemies.has(id) && !IDS.bosses.has(id)) err(`${where}: 미정의 적 ${id}`);
      if (e.rewards) {
        for (const k of Object.keys(e.rewards)) if (!['gold', 'coinChoice', 'relic', 'item'].includes(k)) err(`${where}: rewards.${k} 불명`);
        if (e.rewards.gold !== undefined && !(isInt(e.rewards.gold) && e.rewards.gold >= 0)) err(`${where}: rewards.gold`);
        if (e.rewards.relic !== undefined && !['common', 'boss'].includes(e.rewards.relic)) err(`${where}: rewards.relic`);
      }
      if (e.playerStatus) for (const [k, v] of Object.entries(e.playerStatus)) { if (!PLAYER_STATUSES.has(k)) err(`${where}: playerStatus.${k} 불명`); if (!(isInt(v) && v > 0)) err(`${where}: playerStatus.${k} 양의 정수`); }
      out.push({ op: 'combat', encounter: e.encounter, rewards: e.rewards, playerStatus: e.playerStatus }); break;
    }
    case 'setFlag': if (typeof e.flag !== 'string' || !/^[a-z0-9_]+$/.test(e.flag)) err(`${where}: flag 이름 형식`); out.push({ op: 'setFlag', flag: e.flag }); break;
    case 'modifier':
      if (!MODIFIER_KEYS.has(e.key)) err(`${where}: modifier key '${e.key}' 불명`);
      if (!isInt(e.n) || e.n === 0) err(`${where}: n 0 아닌 정수`);
      out.push({ op: 'modifier', key: e.key, n: e.n }); break;
    case 'if':
      checkCond(e.cond, `${where}.cond`); checkEffects(e.then, `${where}.then`, out); if (e.else) checkEffects(e.else, `${where}.else`, out); break;
    case 'repeat':
      if (!(isInt(e.n) && e.n >= 1)) err(`${where}: repeat n`); checkEffects(e.effects, `${where}.effects`, out); break;
    default:
      err(`${where}: op '${e.op}' 는 계약에는 있으나 이 검증기가 모르는 R op(검증기 갱신 필요)`);
  }
}

// label 의 숫자와 효과 수치 비교
function numbersInLabel(label) {
  return new Set((label.match(/\d+/g) || []).map(Number));
}
function expectNumber(label, n, where, what) {
  if (!numbersInLabel(label).has(Math.abs(n))) err(`${where}: label 에 ${what} 수치 ${Math.abs(n)} 이 없음 — "${label}"`);
}
function checkLabelNumbers(label, summaries, where) {
  for (const s of summaries) {
    if (s.op === 'gold' || s.op === 'loseHp' || s.op === 'maxHp') expectNumber(label, s.n, where, s.op);
    if (s.op === 'heal' && !s.scaled) expectNumber(label, s.n, where, 'heal');
    if (s.op === 'modifier') expectNumber(label, s.n, where, `modifier ${s.key}`);
    if (s.op === 'removeCoin' && !s.all) expectNumber(label, s.n, where, 'removeCoin');
    if (s.op === 'loseRelic' && s.gold) expectNumber(label, s.gold, where, 'loseRelic gold');
    if (s.op === 'nextCombat') expectNumber(label, s.n, where, `nextCombat ${s.status}`);
    if (s.op === 'shop' && s.discountPct) expectNumber(label, s.discountPct, where, 'shop discountPct');
    if (s.op === 'combat' && s.playerStatus) for (const [k, v] of Object.entries(s.playerStatus)) expectNumber(label, v, where, `playerStatus ${k}`);
    // 이벤트 전투의 보상 골드는 label 에 쓰면 일치해야 하고, 안 쓰면 전투 후 보상 화면이 보여 준다
    if (s.op === 'combat' && s.rewards?.gold && /\+\d+/.test(label)) expectNumber(label, s.rewards.gold, where, 'combat gold');
  }
}

// ---------------------------------------------------------------- events.json
const ev = loadJson('events.json');
const eventIds = new Set();
const eventActs = {};
if (ev) {
  if (!Array.isArray(ev.events)) err('events.json: events 배열 없음');
  else {
    if (ev.events.length !== 25) err(`이벤트 수 ${ev.events.length} ≠ 25`);
    for (const e of ev.events) {
      const w = `events[${e.id}]`;
      if (!ID_RE.test(e.id || '') || !e.id.startsWith('EV_')) err(`${w}: ID 형식`);
      if (eventIds.has(e.id)) err(`${w}: 중복 ID`); eventIds.add(e.id);
      if (!IDS.events.has(e.id)) err(`${w}: GDD §7.12 에 없는 이벤트 ID`);
      if (typeof e.name !== 'string' || !e.name) err(`${w}: name`);
      const slug = e.id.slice(3).toLowerCase();
      if (e.art !== `event_${slug}`) err(`${w}: art 는 event_${slug} 여야 함(현재 ${e.art})`);
      if (!Array.isArray(e.text) || e.text.length < 1 || e.text.length > 4) err(`${w}: text 1~4 줄`);
      else e.text.forEach((t, i) => { if (typeof t !== 'string' || t.length < 8) err(`${w}: text[${i}] 너무 짧음`); if (t.length > 90) warn(`${w}: text[${i}] ${t.length}자(90 초과, 줄바꿈 확인)`); });
      if (e.acts !== undefined) {
        if (!Array.isArray(e.acts) || e.acts.length === 0 || e.acts.some((a) => ![1, 2, 3, 4].includes(a))) err(`${w}: acts ⊆ {1,2,3,4}`);
        else e.acts.forEach((a) => { (eventActs[a] ||= []).push(e.id); });
      } else (eventActs.common ||= []).push(e.id);
      if (!Array.isArray(e.choices) || e.choices.length < 2 || e.choices.length > 3) err(`${w}: 선택지 2~3`);
      else {
        let free = 0;
        e.choices.forEach((c, ci) => {
          const cw = `${w}.choices[${ci}]`;
          if (typeof c.label !== 'string' || !c.label) err(`${cw}: label`);
          else if (c.label.length > 44) warn(`${cw}: label ${c.label.length}자(44 초과)`);
          if (c.require !== undefined) checkCond(c.require, `${cw}.require`); else free++;
          const sum = [];
          checkEffects(c.effects, `${cw}.effects`, sum);
          if (typeof c.resultText !== 'string') err(`${cw}: resultText 문자열`);
          if (c.chance) {
            const ch = c.chance;
            if (!(typeof ch.p === 'number' && ch.p > 0 && ch.p < 1)) err(`${cw}.chance: p ∈ (0,1)`);
            else if (Math.round(ch.p * 100) !== ch.p * 100) err(`${cw}.chance: p 는 정수 퍼센트`);
            else expectNumber(c.label, Math.round(ch.p * 100), cw, 'chance %');
            const sumA = [], sumB = [];
            checkEffects(ch.effects, `${cw}.chance.effects`, sumA);
            checkEffects(ch.else, `${cw}.chance.else`, sumB);
            if (typeof ch.resultText !== 'string' || !ch.resultText) err(`${cw}.chance: resultText`);
            if (typeof ch.elseText !== 'string' || !ch.elseText) err(`${cw}.chance: elseText`);
            if (ch.tossFx !== true) err(`${cw}.chance: 확률 선택지는 tossFx:true(토스 연출)`);
            for (const k of Object.keys(ch)) if (!['p', 'effects', 'resultText', 'else', 'elseText', 'tossFx'].includes(k)) err(`${cw}.chance: 알 수 없는 키 ${k}`);
            checkLabelNumbers(c.label, [...sum, ...sumA, ...sumB], cw);
          } else {
            if (!c.resultText) err(`${cw}: chance 없는 선택지는 resultText 필수`);
            checkLabelNumbers(c.label, sum, cw);
          }
          for (const k of Object.keys(c)) if (!['label', 'require', 'effects', 'resultText', 'chance'].includes(k)) err(`${cw}: 알 수 없는 키 ${k}`);
        });
        if (free === 0) err(`${w}: 조건 없는 선택지가 하나도 없음(막힐 수 있음)`);
      }
      for (const k of Object.keys(e)) if (!['id', 'name', 'art', 'text', 'acts', 'choices'].includes(k)) err(`${w}: 알 수 없는 키 ${k}`);
    }
    for (const id of IDS.events) if (!eventIds.has(id)) err(`GDD 이벤트 ${id} 누락`);
    if ((eventActs.common || []).length !== 13) err(`막 공용 이벤트 ${(eventActs.common || []).length} ≠ 13`);
    for (const a of [1, 2, 3]) {
      const got = (eventActs[a] || []).slice().sort(), want = GDD.actEvents[a].slice().sort();
      if (JSON.stringify(got) !== JSON.stringify(want)) err(`${a}막 전용 이벤트 불일치: ${got.join(',')} vs GDD ${want.join(',')}`);
    }
    if (eventActs[4]) err('최종막에는 이벤트 노드가 없다(acts 에 4 금지)');
  }
}

// ---------------------------------------------------------------- acts.json
const TEMPLATES = ENGINE_TEMPLATES || new Set(['combatWeak', 'combatWeakOrEvent', 'shopGuaranteed', 'eliteGuaranteed', 'restGuaranteed', 'combatStrongOrEvent', 'shopOrRestOnly', 'rest', 'elite']);
const DOSE_KEYS = new Set(['n', 'name', 'text', 'modifiers', 'enemyHpPct', 'bossHpPct', 'bossDmgPct', 'startGold', 'extraElite', 'restHealPct', 'edgeBase', 'startCurse', 'enemyStrength', 'houseHp', 'sealRelic']);
const acts = loadJson('acts.json');
if (acts) {
  if (!Array.isArray(acts.acts) || acts.acts.length !== 4) err('acts: 4개 필요');
  else acts.acts.forEach((a, i) => {
    const w = `acts[${a.id}]`;
    if (a.id !== `ACT_${i + 1}` || a.n !== i + 1) err(`${w}: id/n 순서(ACT_${i + 1})`);
    if (![10, 10, 10, 3][i] === a.rows) err(`${w}: rows`);
    if (!Array.isArray(a.rowTemplates) || a.rowTemplates.length !== a.rows - 1) err(`${w}: rowTemplates.length ≠ rows−1`);
    else a.rowTemplates.forEach((t, r) => { if (!TEMPLATES.has(t)) err(`${w}: 템플릿 '${t}' 불명(행 ${r + 1})`); });
    if (i === 3 && JSON.stringify(a.rowTemplates) !== JSON.stringify(['rest', 'elite'])) err(`${w}: 최종막은 ["rest","elite"]`);
    if (i < 3 && a.rowTemplates[0] !== 'combatWeak') err(`${w}: 1층은 combatWeak`);
    if (i < 3 && a.rowTemplates[8] !== 'shopOrRestOnly') err(`${w}: 9층은 shopOrRestOnly`);
    for (const k of ['title', 'bg', 'bgm', 'bossBgm', 'shopkeeper']) if (typeof a[k] !== 'string' || !a[k]) err(`${w}: ${k}`);
    if (a.bg !== (i === 3 ? 'bg_final' : `bg_act${i + 1}`)) err(`${w}: bg ID(ART_BIBLE §6.1)`);
    const bosses = GDD.actBosses[i + 1];
    if (JSON.stringify((a.bosses || []).slice().sort()) !== JSON.stringify(bosses.slice().sort())) err(`${w}: bosses 는 ${bosses.join(',')}`);
    const evs = i < 3 ? GDD.actEvents[i + 1] : [];
    if (JSON.stringify((a.events || []).slice().sort()) !== JSON.stringify(evs.slice().sort())) err(`${w}: events 는 ${evs.join(',') || '없음'}`);
  });
  if (acts.rowTemplateDefs) for (const t of TEMPLATES) if (!acts.rowTemplateDefs[t]) err(`rowTemplateDefs: '${t}' 정의 없음`);
  if (!Array.isArray(acts.doses) || acts.doses.length !== 10) err('doses: 10개 필요');
  else acts.doses.forEach((d, i) => {
    const w = `doses[${i}]`;
    if (d.n !== i + 1) err(`${w}: n 은 1~10 연속`);
    if (typeof d.text !== 'string' || !d.text) err(`${w}: text`);
    for (const k of Object.keys(d)) if (!DOSE_KEYS.has(k)) err(`${w}: 알 수 없는 키 ${k}`);
    if (d.modifiers) for (const k of Object.keys(d.modifiers)) if (!MODIFIER_KEYS.has(k)) err(`${w}: modifiers.${k} 불명`);
    if (d.startCurse !== undefined && !(IDS.coins.has(d.startCurse) && d.startCurse.startsWith('CUR_'))) err(`${w}: startCurse 는 저주 코인`);
    const hasEffect = Object.keys(d).some((k) => !['n', 'name', 'text'].includes(k));
    if (!hasEffect) err(`${w}: 효과 필드 없음`);
  });
  // GDD §6.5 정확 수치
  const D = Object.fromEntries((acts.doses || []).map((d) => [d.n, d]));
  const expect = [[1, 'enemyHpPct', 110], [3, 'startGold', 60], [5, 'bossHpPct', 120], [5, 'bossDmgPct', 110], [6, 'restHealPct', 20], [7, 'edgeBase', 1], [9, 'enemyStrength', 1], [10, 'houseHp', 400]];
  for (const [n, k, v] of expect) if (D[n]?.[k] !== v) err(`도즈 ${n}: ${k} 는 ${v}`);
  if (D[2]?.extraElite !== true) err('도즈 2: extraElite');
  if (D[4]?.modifiers?.tripSafe !== -1) err('도즈 4: tripSafe −1');
  if (D[8]?.modifiers?.calls !== -1 || !D[8]?.startCurse) err('도즈 8: calls −1 + startCurse');
  if (D[10]?.sealRelic !== true) err('도즈 10: sealRelic');
}

// ---------------------------------------------------------------- flavor.json
const fl = loadJson('flavor.json');
function pool(obj, key, min, where) {
  const arr = obj?.[key];
  if (!Array.isArray(arr)) return err(`${where}.${key}: 배열 없음`);
  if (arr.length < min) err(`${where}.${key}: ${arr.length}줄 < ${min}`);
  const seen = new Set();
  arr.forEach((s, i) => {
    if (typeof s !== 'string' || s.length < 4) err(`${where}.${key}[${i}]: 문자열/길이`);
    if (seen.has(s)) err(`${where}.${key}[${i}]: 중복 문장`); seen.add(s);
    if (s.length > 110) warn(`${where}.${key}[${i}]: ${s.length}자(110 초과)`);
  });
}
if (fl) {
  if (fl.shop?.npc !== '문어 딜러') err('shop.npc 는 문어 딜러');
  if (!/^portrait_[a-z0-9_]+$/.test(fl.shop?.art || '')) err('shop.art 는 portrait_<slug>');
  for (const k of ['greet', 'browse', 'buy', 'poor', 'remove', 'upgrade', 'merge', 'reforge', 'leave']) pool(fl.shop, k, 8, 'shop');
  pool(fl.shop, 'discount', 4, 'shop');
  for (const k of ['enter', 'heal', 'upgrade', 'merge']) pool(fl.rest, k, 8, 'rest');
  for (const k of ['gold', 'coin', 'skip', 'relic', 'item']) pool(fl.reward, k, 8, 'reward');
  for (const k of ['badTrip', 'edge', 'victory', 'defeat']) pool(fl, k, 8, 'flavor');
  pool(fl, 'tips', 30, 'flavor');
  if ((fl.tips || []).length !== 30) err(`tips ${(fl.tips || []).length} ≠ 30`);
  for (const a of ['ACT_1', 'ACT_2', 'ACT_3', 'ACT_4']) {
    const it = fl.actIntro?.[a];
    if (!it || typeof it.title !== 'string' || !Array.isArray(it.lines) || it.lines.length < 2) err(`actIntro.${a}: title + lines ≥ 2`);
    else if (acts) { const act = acts.acts.find((x) => x.id === a); if (act && act.title !== it.title) err(`actIntro.${a}.title '${it.title}' ≠ acts.json '${act.title}'`); }
  }
  for (const b of IDS.bosses) if (typeof fl.bossIntro?.[b] !== 'string') err(`bossIntro.${b} 없음`);
  for (const k of Object.keys(fl.bossIntro || {})) if (!IDS.bosses.has(k)) err(`bossIntro: 미정의 보스 ${k}`);
  for (const s of IDS.species) if (typeof fl.speciesVictory?.[s] !== 'string') err(`speciesVictory.${s} 없음`);
  const end = fl.ending;
  if (!end || typeof end.victory?.title !== 'string' || !Array.isArray(end.victory?.lines) || end.victory.lines.length < 4) err('ending.victory: title + lines ≥ 4');
  const eps = end?.epilogues || {};
  if (Object.keys(eps).length !== 3) err(`ending.epilogues ${Object.keys(eps).length} ≠ 3`);
  for (const [k, ep] of Object.entries(eps)) {
    if (!/^dose_\d+$/.test(k)) err(`epilogues.${k}: 키 형식 dose_<n>`);
    if (typeof ep.title !== 'string' || !isInt(ep.minDose) || ep.minDose < 1 || ep.minDose > 10 || !Array.isArray(ep.lines) || ep.lines.length < 3) err(`epilogues.${k}: title/minDose(1~10)/lines ≥ 3`);
    if (ep.minDose !== Number(k.slice(5))) err(`epilogues.${k}: minDose ≠ 키 숫자`);
  }
}

// ---------------------------------------------------------------- lore.json
const lo = loadJson('lore.json');
function loreMap(obj, want, label, maxLen = 160) {
  if (!obj || typeof obj !== 'object') return err(`lore.${label}: 객체 없음`);
  for (const id of want) {
    const s = obj[id];
    if (typeof s !== 'string' || s.length < 20) err(`lore.${label}.${id}: 없음/너무 짧음`);
    else {
      if (s.length > maxLen) warn(`lore.${label}.${id}: ${s.length}자(${maxLen} 초과)`);
      const sentences = (s.match(/[.!?。]/g) || []).length;
      if (sentences > 4) warn(`lore.${label}.${id}: 문장 ${sentences}개(1~2줄 권장)`);
    }
  }
  for (const id of Object.keys(obj)) if (!want.has(id)) err(`lore.${label}: 미정의 ID ${id}`);
}
if (lo) {
  loreMap(lo.species, IDS.species, 'species');
  loreMap(lo.enemies, IDS.enemies, 'enemies');
  loreMap(lo.bosses, IDS.bosses, 'bosses', 200);
  if (lo.npcs && typeof lo.npcs.octo_dealer !== 'string') err('lore.npcs.octo_dealer');
}

// ---------------------------------------------------------------- 요약
const counts = {
  events: eventIds.size, common: (eventActs.common || []).length, act1: (eventActs[1] || []).length, act2: (eventActs[2] || []).length, act3: (eventActs[3] || []).length,
  chanceChoices: ev ? ev.events.reduce((n, e) => n + e.choices.filter((c) => c.chance).length, 0) : 0,
  acts: acts?.acts?.length ?? 0, doses: acts?.doses?.length ?? 0,
  tips: fl?.tips?.length ?? 0, loreEnemies: Object.keys(lo?.enemies || {}).length, loreBosses: Object.keys(lo?.bosses || {}).length, loreSpecies: Object.keys(lo?.species || {}).length,
};
console.log('C4 validate — ' + Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' '));
for (const w of warns) console.log('WARN ' + w);
for (const e of errors) console.log('ERR  ' + e);
console.log(errors.length ? `실패: 오류 ${errors.length}건, 경고 ${warns.length}건` : `통과: 오류 0건, 경고 ${warns.length}건`);
process.exit(errors.length ? 1 : 0);
