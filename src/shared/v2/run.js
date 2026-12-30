// Rules v2 런 어댑터 — v1 run.js 의 복사본에서 전투 경계(createBattle·정산 통계)와 v2 차이(상점 서비스·삭제 행동)만 바꿨다.
// 계약: API_CONTRACT_V2 §12. 맵·보상·상점·이벤트 절차는 v1 과 같다.
// (원본: 런 상태 머신 — 계약 §11. 런 상태 = 스냅샷 그 자체(JSON). 입력 불변(거부는 같은 참조).
import { createStreams } from '../rng.js';
import { createBattle, dispatch as battleDispatch, legalActions as battleLegal, battleResult, encounterMaxHp } from './battle.js';
import {
  createStartingPouch, addCoin as pouchAddCoin, removeCoin, upgradeFace, upgradableFaces, mergeCandidates, mergeCoins,
  transformCandidates, removeCost,
} from '../pouch.js';
import { generateMap, getNode, reachable } from '../runmap.js';
import {
  runVar, eventView, chooseEventOption, resolvePending, createDraft, finishDraft, execList, addRelicDraft, addCoinDraft,
  gainItemDraft, rollWith, rollCoinChoices, relicTriggerEffects, expectedModifiers, addGold, addHp, syncModifiers, rollRelicByRarity, pickRandomCurse,
} from '../events.js';
import { coinBias, marksOf, pickBiased } from './jobbias.js';
import { DEFAULT_CONSTANTS_V2 } from './constants.js';
import { migrateRunSnapshot } from './legacy.js';
import { RUN_VERSION_V2 as RUN_VERSION, BATTLE_VERSION_V2 as BATTLE_VERSION, RULES_VERSION, MODIFIER_DEFAULTS, RUN_STATS } from './constants.js';
import { RUN_SCREENS, STREAMS } from '../constants.js';

export { runVar };

function err(code, msg, extra) {
  const e = new Error(msg);
  e.code = code;
  if (extra) Object.assign(e, extra);
  return e;
}

// ---------------------------------------------------------------- 도즈(§11.6)

export function doseEffects(content, dose) {
  const K = content.constants;
  const out = {
    modifiers: null, enemyHpPct: 100, bossHpPct: 100, bossDmgPct: 100, startGold: K.START_GOLD, extraElite: false,
    restHealPct: K.REST_HEAL_PCT, startCurses: [], enemyStrength: 0, houseHp: null, sealRelic: false,
  };
  const mods = [];
  for (let n = 1; n <= dose; n++) {
    const d = content.listDoses().find((x) => x.n === n);
    if (!d) continue;
    if (d.modifiers) mods.push(d.modifiers);
    for (const k of ['enemyHpPct', 'bossHpPct', 'bossDmgPct', 'startGold', 'restHealPct', 'enemyStrength', 'houseHp']) {
      if (d[k] !== undefined) out[k] = d[k];
    }
    if (d.extraElite) out.extraElite = true;
    if (d.sealRelic) out.sealRelic = true;
    if (d.startCurse !== undefined) out.startCurses.push(d.startCurse);
    if (Array.isArray(d.startCurses)) out.startCurses.push(...d.startCurses);
  }
  out.modifiers = structuredClone(content.aggregateModifiers(mods));
  return out;
}

const enemyScaleOf = (de) => ({
  hpPct: de.enemyHpPct, bossHpPct: de.bossHpPct, bossDmgPct: de.bossDmgPct, strength: de.enemyStrength, houseHp: de.houseHp, sealRelic: de.sealRelic,
});

/** 이 런(도즈)에서 적 `id` 가 전투에 나올 때의 최대 체력 — 지도·도감 표시용. 전투 생성과 같은 `enemyMaxHp` 를 쓴다(FX24-4). */
export function runEnemyMaxHp(content, dose, id) {
  return encounterMaxHp(content, id, enemyScaleOf(doseEffects(content, dose ?? 0)));
}

// ---------------------------------------------------------------- 생성

const zeroStats = () => Object.fromEntries(RUN_STATS.map((k) => [k, 0]));

// DP1: 런 모드. 스토리 = 도즈 0(Depth 없음), 도전(AFTER TRIP) = Trip Depth 1~10(= 도즈 n). 일일 도전은 도전 쪽(게이트에 안 셈).
export const RUN_MODES = Object.freeze(['story', 'challenge']);
export const modeForDose = (dose, daily = null) => (dose > 0 || daily ? 'challenge' : 'story');
const modeFits = (mode, dose, daily) => RUN_MODES.includes(mode) && (mode === 'story' ? dose === 0 && !daily : dose > 0 || !!daily);

export function createRun(content, { seed, speciesId, dose = 0, daily = null, mode, unlocks = { coins: [], relics: [] } } = {}) {
  const species = content.getSpecies(speciesId); // UNKNOWN_ID
  mode ??= modeForDose(dose, daily);
  if (!Number.isInteger(dose) || dose < 0 || dose > 10) throw err('BAD_ARG', 'createRun: dose 는 0~10 정수');
  if (!modeFits(mode, dose, daily)) throw err('BAD_ARG', `createRun: mode ${mode} 는 도즈 ${dose} 와 맞지 않는다(스토리 = 도즈 0, 도전 = 1~10)`);
  if (!(Number.isInteger(seed) || (typeof seed === 'string' && /^\d+$/.test(seed)))) throw err('BAD_ARG', 'createRun: seed 는 정수 또는 10진 문자열');
  const rng = createStreams(seed);
  const de = doseEffects(content, dose);
  const relics = [species.relic];
  const modifiers = structuredClone(content.modifiersFor({ speciesId, relics, dose }));
  let pouch = createStartingPouch(content, speciesId);
  for (const id of de.startCurses) pouch = pouchAddCoin(content, pouch, id).pouch;
  const g = generateMap(content, { act: 1, rngState: rng.map, extraElite: de.extraElite, seenEvents: [], seenElites: [], flags: [] });
  rng.map = g.rngState;
  const maxHp = species.maxHp + modifiers.maxHp;
  const run = {
    v: RUN_VERSION, rulesVersion: RULES_VERSION, seed: String(seed), daily, speciesId, dose, mode, rng,
    act: 1, map: g.map, nodeId: null, visitedNodes: [],
    hp: maxHp, maxHp, gold: de.startGold,
    pouch, relics, relicUses: {},
    items: Array(content.constants.ITEM_SLOTS + modifiers.itemSlots).fill(null),
    modifiers, runMods: [], removals: 0, flags: [], seenEvents: [], seenElites: [],
    unlocks: { coins: [...(unlocks?.coins ?? [])], relics: [...(unlocks?.relics ?? [])] },
    nextCombat: { playerStatus: {} },
    screen: 'map', battle: null, reward: null, shop: null, rest: null, event: null, pending: null,
    stats: zeroStats(), outcome: null, x: {},
  };
  const st = createDraft(run);
  execList(content, st, relicTriggerEffects(content, st.run, 'pickup'));
  return { run: st.run, events: st.events };
}

export function gainRelic(content, run, relicId) {
  const st = createDraft(run);
  execList(content, st, addRelicDraft(content, st, relicId));
  return { run: st.run, events: st.events };
}

// ---------------------------------------------------------------- 요약(§11.8)

export function computeScore(input, K = DEFAULT_CONSTANTS_V2) {
  const { kills = 0, elites = 0, bosses = 0, floors = 0, hp = 0, gold = 0, jackpots = 0, maxHeat = 0, victory = false, timeSec = 0, dose = 0 } = input ?? {};
  const nums = { kills, elites, bosses, floors, hp, gold, jackpots, maxHeat, timeSec };
  for (const [k, v] of Object.entries(nums)) {
    if (!Number.isInteger(v) || v < 0) throw err('BAD_ARG', `computeScore: ${k} 는 0 이상의 정수여야 한다`);
  }
  if (!Number.isInteger(dose) || dose < 0 || dose > 10) throw err('BAD_ARG', 'computeScore: dose 는 0~10 정수여야 한다');
  const S = K.SCORE;
  const parts = {
    kills: kills * S.kill, elites: elites * S.elite, bosses: bosses * S.boss, floors: floors * S.floor, hp: hp * S.hpMul,
    gold: Math.floor(gold / S.goldDiv), jackpots: jackpots * S.jackpot, heat: maxHeat * S.heat,
    time: victory ? Math.floor(Math.max(0, S.timeBase - timeSec) / S.timeDiv) : 0,
  };
  const base = Object.values(parts).reduce((a, b) => a + b, 0);
  const mult = 10 + dose;
  return { total: Math.floor((base * mult) / 10), base, mult, parts };
}

/** 막 안의 현재 층 = 지금 노드의 row(맵 HUD 와 같은 정의). 막 시작 직후·노드 선택 전은 0. floors 는 런 누적. */
function actFloorOf(run) {
  const n = run.nodeId && run.map ? run.map.nodes.find((q) => q.id === run.nodeId) : null;
  return n ? n.row : 0;
}
export function summarizeRun(content, run) {
  const victory = run.outcome === 'victory';
  const timeSec = Math.floor(run.stats.timeMs / 1000);
  const st = run.stats;
  const stats = {
    ...st, victory: victory ? 1 : 0, pouchSize: run.pouch.cards.length, timeSec, dose: run.dose, doseWin: victory ? run.dose : -1,
    // v1 호환 별칭(업적·해금·세이브 통계 합집합용, 계약 §12.3)
    edges: st.jackpots, maxTrip: st.maxHeat, maxCashoutTrip: st.maxHeat, calls: 0, callHits: 0, maxCallStreak: 0, maxLuck: 0, minLuck: 0,
  };
  const score = computeScore({
    kills: st.kills, elites: st.elites, bosses: st.bosses, floors: st.floors, hp: run.hp, gold: run.gold,
    jackpots: st.jackpots, maxHeat: st.maxHeat, victory, timeSec, dose: run.dose,
  }, content.constants);
  return {
    outcome: run.outcome, victory, abandoned: !!(run.x && run.x.abandoned), speciesId: run.speciesId, dose: run.dose, mode: run.mode, daily: run.daily, act: run.act, floors: st.floors, actFloor: actFloorOf(run),
    hp: run.hp, maxHp: run.maxHp, gold: run.gold, timeSec, pouchSize: run.pouch.cards.length, pouch: run.pouch.cards.map((c) => c.id), relics: [...run.relics], stats, score, // pouch: RS1 결과 화면 '최종 주머니'
  };
}

// ---------------------------------------------------------------- 전투 시작·정산(§11.4)

function startBattle(content, st, kind, encounter, extra = {}) {
  const r = st.run;
  const de = doseEffects(content, r.dose);
  const playerStatus = { ...r.nextCombat.playerStatus };
  for (const [k, v] of Object.entries(extra.playerStatus ?? {})) playerStatus[k] = (playerStatus[k] ?? 0) + v;
  const { state, events } = createBattle(content, {
    rng: { toss: r.rng.toss, bust: r.rng.bust, combat: r.rng.combat },
    kind, speciesId: r.speciesId, player: { hp: r.hp, maxHp: r.maxHp }, pouch: r.pouch.cards, enemies: encounter,
    relics: r.relics, items: r.items, modifiers: r.modifiers, extraModifiers: [],
    enemyScale: enemyScaleOf(de), playerStatus, flags: r.flags,
  });
  r.nextCombat = { playerStatus: {} };
  r.screen = 'battle';
  r.battle = state;
  r.rng.toss = state.rng.toss;
  r.rng.bust = state.rng.bust;
  r.rng.combat = state.rng.combat;
  st.events.push({ t: 'battleStarted', kind, encounter: [...encounter] });
  if (state.phase === 'over') settleBattle(content, st);
  return events;
}

function mergeBattleStats(r, b) {
  const st = r.stats;
  for (const k of ['tosses', 'heads', 'tails', 'jackpots', 'busts', 'bustChecks', 'bustOdds', 'allHeads5', 'allTails5']) st[k] += b[k] ?? 0;
  for (const k of ['maxStreak', 'maxHeat']) st[k] = Math.max(st[k], b[k] ?? 0);
  // RS1: 옛 세이브엔 없는 키 → 0 에서 시작
  for (const k of ['damageDealt', 'blockGained']) st[k] = (st[k] ?? 0) + (b[k] ?? 0);
  st.maxMult = Math.max(st.maxMult ?? 0, b.maxMult ?? 0);
  st.coinUses = { ...(st.coinUses ?? {}) };
  for (const [id, n] of Object.entries(b.coinUses ?? {})) st.coinUses[id] = (st.coinUses[id] ?? 0) + n;
}

function endRun(content, st, outcome) {
  const r = st.run;
  r.outcome = outcome;
  r.screen = 'over';
  for (const k of ['battle', 'reward', 'shop', 'event', 'rest', 'pending']) r[k] = null;
}

function emitRunEnded(content, st) {
  st.events.push({ t: 'runEnded', outcome: st.run.outcome, summary: summarizeRun(content, st.run) });
}

function settleBattle(content, st) {
  const r = st.run;
  const state = r.battle;
  const res = battleResult(state);
  const kind = state.kind;
  const node = r.nodeId ? getNode(r.map, r.nodeId) : null;
  mergeBattleStats(r, res.stats);
  r.battle = null;
  r.items = [...res.items];
  r.maxHp = res.maxHp;
  r.rng.toss = res.rng.toss;
  r.rng.bust = res.rng.bust;
  r.rng.combat = res.rng.combat;
  r.stats.kills += res.killed.filter((k) => k.kind === 'normal').length;
  r.stats.bossBodyKills = (r.stats.bossBodyKills ?? 0) + res.killed.filter((k) => k.kind === 'boss').length; // 옛 세이브엔 없다 → 0 에서 시작
  if (res.outcome === 'defeat') {
    r.hp = 0;
    st.events.push({ t: 'battleEnded', outcome: 'defeat' });
    endRun(content, st, 'defeat');
    emitRunEnded(content, st);
    return;
  }
  r.hp = Math.max(1, res.hp);
  const before = r.gold;
  r.gold = Math.max(0, r.gold + res.goldDelta);
  if (r.gold !== before) st.events.push({ t: 'gold', delta: r.gold - before, gold: r.gold });
  for (const add of res.pouchAdds) addCoinDraft(content, st, add.id, add.up);
  if (kind === 'elite') {
    r.stats.elites += 1;
    const key = node?.encounter?.join(',');
    if (key && !r.seenElites.includes(key)) r.seenElites.push(key);
  }
  if (kind === 'boss') {
    r.stats.bosses += 1;
    r.stats.actsCleared = r.act;
    if (res.oneTurnBoss) r.stats.oneTurnBoss += 1;
    if (res.fullHpBoss) r.stats.fullHpBoss += 1;
  }
  st.events.push({ t: 'battleEnded', outcome: 'victory' });
  if (kind === 'boss' && r.act === 4) {
    endRun(content, st, 'victory');
    emitRunEnded(content, st);
    return;
  }
  const rewards = r.x.eventRewards ?? null;
  r.x = {};
  makeReward(content, st, kind, rewards);
}

// ---------------------------------------------------------------- 보상(§11.5)

function makeReward(content, st, kind, rewards) {
  const r = st.run;
  const K = content.constants;
  const rw = { kind, gold: 0, coins: [], item: null, relics: [], relicAuto: false, taken: { coins: false, item: false, relic: false } };
  const rollRelicCands = (rk) => content.relicPool({ kind: rk, unlockedRelics: r.unlocks.relics }).filter((id) => !r.relics.includes(id));
  const curseCount = runVar(r, 'curses');
  let autoRelic = null;
  let fallbackGold = 0;
  const bias = coinBias(content, r);

  rollWith(r, 'rewards', (g) => {
    if (kind === 'event') rw.gold = rewards?.gold ?? 0;
    else {
      const [lo, hi] = K.GOLD[kind];
      rw.gold = Math.floor((g.int(lo, hi) * (100 + r.modifiers.goldBonusPct)) / 100);
    }
    if (kind !== 'event' || rewards?.coinChoice) {
      rw.coins = rollCoinChoices(content, r, g, 3 + r.modifiers.rewardChoices, K.RARITY_WEIGHTS[kind === 'event' ? 'normal' : kind], bias);
    }
    // CURSE_V2 curseRewardOffer(검은 봉투): 후보의 마지막 1장을 저주 묶음 { curse, upgrades } 로 바꾼다. 저주 ≥ SOFTCAP 이면 없음
    if (r.modifiers.curseRewardOffer && rw.coins.length > 0 && curseCount < K.CURSE_POUCH_SOFTCAP) {
      const id = pickRandomCurse(content, g);
      if (id) rw.coins[rw.coins.length - 1] = { curse: id, upgrades: K.CURSE_REWARD_UPGRADES };
    }
    if (kind === 'normal' || kind === 'elite') {
      if (g.pct() < K.ITEM_DROP_PCT[kind]) rw.item = g.pick(content.listItems().map((i) => i.id));
    } else if (kind === 'event' && rewards?.item) rw.item = g.pick(content.listItems().map((i) => i.id));
    const relicKind = kind === 'elite' || (kind === 'event' && rewards?.relic === 'common') ? 'common'
      : kind === 'boss' || (kind === 'event' && rewards?.relic === 'boss') ? 'boss' : null;
    if (relicKind === 'common') {
      const cands = rollRelicCands('common');
      if (cands.length) autoRelic = rollRelicByRarity(content, g, cands, K.RELIC_RARITY_WEIGHTS?.common);
      else fallbackGold = K.RELIC_FALLBACK_GOLD ?? 50;
    } else if (relicKind === 'boss') {
      const cands = rollRelicCands('boss');
      // 계약 §11.5-4: 보스 유물 후보가 없으면 골드 50(RELIC_FALLBACK_GOLD).
      const w = K.RELIC_RARITY_WEIGHTS?.boss;
      while (rw.relics.length < 3 && cands.length) {
        const id = w ? rollRelicByRarity(content, g, cands, w) : cands[Math.floor(g.next() * cands.length)];
        cands.splice(cands.indexOf(id), 1);
        rw.relics.push(id);
      }
      // 보스 3택에는 희귀가 1개 이상(없으면 마지막 후보를 남은 희귀로 다시 뽑는다)
      if (w && rw.relics.length && !rw.relics.some((id) => content.relicRarity(id) === 'rare')) {
        const rares = cands.filter((id) => content.relicRarity(id) === 'rare');
        if (rares.length) rw.relics[rw.relics.length - 1] = g.pick(rares);
      }
      if (!rw.relics.length) fallbackGold = K.RELIC_FALLBACK_GOLD ?? 50;
    }
    // curseRelicOffer(전당표): 정예·보스 유물 후보 끝에 { relic: 저주 유물, coinChoice: 'rare' } 묶음
    if (r.modifiers.curseRelicOffer && (kind === 'elite' || kind === 'boss')) {
      const cc = content.listRelics({ rarity: 'curse' }).map((x) => x.id).filter((id) => !r.relics.includes(id));
      if (cc.length) rw.relics.push({ relic: g.pick(cc), coinChoice: 'rare' });
    }
  });
  rw.coinMarks = marksOf(bias, rw.coins);
  const bundled = rw.relics.some((x) => typeof x !== 'string');
  if (autoRelic && bundled) rw.relics.unshift(autoRelic);
  // 보스 보상 「저주 유물 1 해제」: 유물을 받지 않는 대신 보유 저주 유물 하나를 푼다
  if (kind === 'boss') {
    const held = r.relics.filter((id) => content.relicRarity(id) === 'curse');
    if (held.length) rw.release = held;
  }

  if (rw.gold) addGold(st, rw.gold);
  if (autoRelic && !bundled) {
    rw.relics = [autoRelic]; // FX37: 자동 유물도 보상 화면에서는 보류 — takeRelic 으로 받거나 skipRelic 으로 거절한다
    rw.relicAuto = true;
  }
  rw.taken = { coins: rw.coins.length === 0, item: rw.item === null, relic: rw.relics.length === 0 && !rw.release };
  r.reward = rw;
  r.screen = 'reward';
  if (fallbackGold) addGold(st, fallbackGold);
  st.events.push({ t: 'rewardReady', reward: rw });
}

/** 시험·도구용: 현재 런 사본에 kind 보상 화면을 만든다. */
export function debugReward(content, run, kind = 'normal', rewards = null) {
  const st = createDraft(run);
  makeReward(content, st, kind, rewards);
  return { run: st.run, events: st.events };
}

// ---------------------------------------------------------------- 상점(§11.5)

function openShop(content, st, { discountPct = 0, single = false } = {}) {
  const r = st.run;
  const K = content.constants;
  const discount = r.modifiers.shopDiscountPct + discountPct;
  const pool = content.rewardCoinPool({ speciesId: r.speciesId, unlockedCoins: r.unlocks.coins });
  const bias = coinBias(content, r);
  const shop = { coins: [], relics: [], items: [], removeCost: removeCost(r.removals, K), removeCurseCost: K.CURSE_REMOVE_PRICE, removeCurseRelicCost: K.CURSE_RELIC_REMOVE_PRICE, removeUsed: false, upgradeUsed: false, services: { ...K.SHOP.service }, single, discountPct };
  rollWith(r, 'shop', (g) => {
    const price = (base) => Math.max(1, Math.floor((Math.floor((base * (90 + g.int(0, 20)) + 50) / 100) * (100 - discount)) / 100));
    const rars = ['common', 'uncommon', 'rare'];
    rars.forEach((rar, i) => {
      for (let n = 0; n < (K.SHOP.coins[i] ?? 0); n++) {
        const cands = pool[rar].filter((id) => !shop.coins.some((c) => c.id === id));
        if (!cands.length) break;
        // 자유 슬롯 = 일반 진열의 마지막 칸(보정 없음)
        const id = pickBiased(g, cands, bias, { free: i === 0 && n === (K.SHOP.coins[0] ?? 0) - 1, prev: shop.coins.map((c) => c.id) });
        shop.coins.push({ id, price: price(K.SHOP.coinPrice[rar]), sold: false, mark: Boolean(bias) && bias.mark(id) });
      }
    });
    for (const rk of ['common', 'boss']) {
      const cands = content.relicPool({ kind: rk, unlockedRelics: r.unlocks.relics }).filter((id) => !r.relics.includes(id));
      if (!cands.length) continue;
      const id = rollRelicByRarity(content, g, cands, K.RELIC_RARITY_WEIGHTS?.[rk]);
      shop.relics.push({ id, price: price(K.SHOP.relicPriceByRarity?.[content.relicRarity(id)] ?? K.SHOP.relicPrice[rk]), sold: false });
    }
    const all = content.listItems().map((i) => i.id);
    for (let n = 0; n < K.SHOP.items; n++) {
      const cands = all.filter((id) => !shop.items.some((x) => x.id === id));
      if (!cands.length) break;
      const id = g.pick(cands);
      shop.items.push({ id, price: price(content.getItem(id).price), sold: false });
    }
    // curseShopSlot(뒷골목 명함): 일반 코인 진열 1칸을 저주 딜러 진열로 바꾼다(받으면 칩 +bonusGold). 저주 ≥ SOFTCAP 이면 없음
    if (r.modifiers.curseShopSlot && runVar(r, 'curses') < K.CURSE_POUCH_SOFTCAP) {
      const id = pickRandomCurse(content, g);
      if (id) {
        shop.dealer = { id, bonusGold: K.CURSE_DEALER_GOLD, taken: false };
        if (shop.coins.length) shop.coins.shift();
      }
    }
  });
  r.shop = shop;
  r.screen = 'shop';
  st.events.push({ t: 'shopOpened', shop });
}

// ---------------------------------------------------------------- 이벤트 결과 후처리(전투·상점 요청, 패배)

function afterEffects(content, st) {
  const r = st.run;
  if (r.outcome !== null) return [];
  if (st.combat) {
    const c = st.combat;
    st.combat = null;
    r.event = null;
    r.x = { ...r.x, eventRewards: c.rewards };
    return startBattle(content, st, 'event', c.encounter, { playerStatus: c.playerStatus });
  }
  if (st.shop) {
    const s = st.shop;
    st.shop = null;
    // 이벤트에서 열린 상점: 닫히면 이벤트 종료창으로 돌아오도록 맥락을 남긴다(finishEventShop).
    r.x = { ...r.x, eventShop: { id: r.event.id, index: r.event.chosen, bought: [] } };
    r.event = null;
    openShop(content, st, s);
  }
  return [];
}

const fromRes = (res) => ({ run: res.run, events: res.events, pending: res.pending, combat: res.combat, shop: res.shop });

// ---------------------------------------------------------------- dispatchRun

const ACTIONS = [
  'selectNode', 'battle', 'takeCoin', 'skipCoins', 'takeItem', 'takeRelic', 'skipRelic', 'proceed', 'restHeal', 'restUpgrade',
  'buyCoin', 'buyRelic', 'buyItem', 'buyRemove', 'buyUpgrade', 'leaveShop', 'eventChoice', 'choose',
  'discardItem', 'time', 'abandon', 'takeDealer', 'releaseRelic',
];
const SCREEN_OF = {
  selectNode: ['map'], battle: ['battle'], takeCoin: ['reward'], skipCoins: ['reward'], takeItem: ['reward'], takeRelic: ['reward'], skipRelic: ['reward'],
  proceed: ['reward', 'event'], restHeal: ['rest'], restUpgrade: ['rest'],
  takeDealer: ['shop'], releaseRelic: ['reward'], buyCoin: ['shop'], buyRelic: ['shop'], buyItem: ['shop'], buyRemove: ['shop'], buyUpgrade: ['shop'], leaveShop: ['shop'], eventChoice: ['event'],
};

// CURSE_V2 이벤트 등장 조건·가중. 맵은 런 상태 없이 생성되므로 노드에 들어갈 때 조건을 본다(맞지 않으면 같은 막의 다른 이벤트로 교체).
const CURSE_EVENT_RULES = {
  EV_backalley_dealer: { ok: (r) => runVar(r, 'curses') <= 7, w: (r) => (r.relics.includes('REL_hexed_compass') ? 2 : 1) },
  EV_overdue_notice: { ok: (r, c) => runVar(r, 'curseRelics', c) >= 1 || runVar(r, 'curses') >= 2, w: () => 3 },
  EV_curse_shrine: { ok: (r) => runVar(r, 'curses') >= 1, w: () => 1 },
  EV_ominous_gift: { ok: (r) => runVar(r, 'curses') <= 7, w: () => 1 },
  EV_curse_market: { ok: (r) => r.relics.includes('REL_hexed_compass'), w: () => 1 },
  EV_debt_octopus: { ok: (r) => runVar(r, 'curses') >= 3, w: (r) => (runVar(r, 'curses') >= 5 ? 2 : 1) },
  EV_hex_tattoo: { ok: () => true, w: () => 1 },
};

export function resolveEventNode(content, r, id) {
  const rule = (x) => CURSE_EVENT_RULES[x];
  const okOf = (x) => !rule(x) || rule(x).ok(r, content);
  const weightOf = (x) => (rule(x) ? rule(x).w(r) : 1);
  const fresh = content.listEvents({ act: r.act }).map((e) => e.id).filter((x) => x !== id && !r.seenEvents.includes(x) && okOf(x));
  const boosted = fresh.filter((x) => rule(x) && weightOf(x) > 1);
  if (okOf(id) && !boosted.length) return id;
  return rollWith(r, 'events', (g) => {
    if (okOf(id)) return g.pct() < 40 ? boosted[g.weighted(boosted.map(weightOf))] : id;
    return fresh.length ? fresh[g.weighted(fresh.map(weightOf))] : id;
  });
}

const NODE_KIND = { combat: 'normal', elite: 'elite', boss: 'boss' };
const isIdx = (n, len) => Number.isInteger(n) && n >= 0 && n < len;

export function dispatchRun(content, run, action) {
  const type = action && typeof action.type === 'string' ? action.type : null;
  const reject = (reason, detail = null) => ({
    run, events: [{ t: 'rejected', action: type, code: 'BAD_ACTION', reason, detail }], battleEvents: [],
  });
  if (run.outcome !== null) return reject('runOver');
  if (!ACTIONS.includes(type)) return reject('unknownAction');

  if (type === 'time') {
    if (!Number.isInteger(action.ms) || action.ms < 0) return reject('badArg');
    return { run: { ...run, stats: { ...run.stats, timeMs: run.stats.timeMs + action.ms } }, events: [], battleEvents: [] };
  }
  if (type === 'abandon') {
    const st = createDraft(run);
    st.run.battle = null;
    st.run.x = { ...st.run.x, abandoned: true }; // HW-14: 포기는 패배·신기록으로 세지 않는다
    endRun(content, st, 'defeat');
    emitRunEnded(content, st);
    return { run: st.run, events: st.events, battleEvents: [] };
  }
  if (run.pending && type !== 'choose') return reject('pendingChoice');
  if (type === 'choose') {
    if (!run.pending) return reject('noPending');
  } else if (type === 'discardItem') {
    if (run.screen === 'battle') return reject('wrongScreen');
  } else if (!SCREEN_OF[type].includes(run.screen)) return reject('wrongScreen');

  // 전투 행동 — 전투 중에는 가벼운 얕은 복사만(맵 등은 그대로 공유, 변경 없음)
  if (type === 'battle') {
    const act = action.action;
    const res = battleDispatch(content, run.battle, act);
    if (res.events[0]?.t === 'rejected') return reject('battleRejected', res.events[0].reason);
    const state = res.state;
    if (state.phase !== 'over') {
      return {
        run: { ...run, battle: state, rng: { ...run.rng, toss: state.rng.toss, bust: state.rng.bust, combat: state.rng.combat } },
        events: [], battleEvents: res.events,
      };
    }
    const st = createDraft({ ...run, battle: null });
    st.run.battle = state;
    settleBattle(content, st);
    return { run: st.run, events: st.events, battleEvents: res.events };
  }

  const st = createDraft(run);
  const r = st.run;
  let battleEvents = [];
  const rej = (reason, detail = null) => reject(reason, detail);

  switch (type) {
    case 'selectNode': {
      if (!reachable(r.map, r.nodeId).includes(action.node)) return rej('badNode');
      const node = getNode(r.map, action.node);
      r.nodeId = node.id;
      r.visitedNodes.push(node.id);
      node.visited = true;
      r.stats.floors += 1;
      st.events.push({ t: 'nodeEntered', node: node.id, type: node.type });
      if (NODE_KIND[node.type]) battleEvents = startBattle(content, st, NODE_KIND[node.type], node.encounter);
      else if (node.type === 'rest') {
        r.rest = {};
        r.screen = 'rest';
      } else if (node.type === 'shop') {
        openShop(content, st);
        execList(content, st, relicTriggerEffects(content, r, 'shop'));
      } else if (node.type === 'event') {
        node.event = resolveEventNode(content, r, node.event);
        if (!r.seenEvents.includes(node.event)) r.seenEvents.push(node.event);
        r.event = { id: node.event, chosen: null, result: null, success: null, toss: null };
        r.screen = 'event';
        st.events.push({ t: 'eventStarted', id: node.event });
      }
      break;
    }
    case 'takeCoin': {
      const rw = r.reward;
      if (rw.taken.coins) return rej('alreadyTaken');
      if (!isIdx(action.index, rw.coins.length)) return rej('badIndex');
      const pick = rw.coins[action.index];
      rw.taken.coins = true;
      rw.coinResult = { result: 'picked', index: action.index, id: typeof pick === 'string' ? pick : pick.curse }; // FX24-1: 화면 문구의 정본(재진입·이어하기에도 남는다)
      st.events.push({ t: 'rewardPicked', index: action.index, id: rw.coinResult.id });
      if (typeof pick === 'string') addCoinDraft(content, st, pick);
      else {
        // 저주 묶음: 저주가 주머니에 들어오고 면 강화 n 회(선택 대기)
        addCoinDraft(content, st, pick.curse);
        execList(content, st, Array.from({ length: pick.upgrades ?? 0 }, () => ({ op: 'upgradeFace', scope: 'choose' })));
      }
      break;
    }
    case 'skipCoins': {
      if (r.reward.taken.coins) return rej('alreadyTaken');
      const skipGold = content.constants.SKIP_GOLD + r.modifiers.skipGoldBonus;
      addGold(st, skipGold);
      r.reward.taken.coins = true;
      r.reward.coinResult = { result: 'skipped', gold: skipGold }; // FX29b: 건너뛰기 보상은 전투 보상 합계와 따로 보여 준다
      st.events.push({ t: 'rewardSkipped', gold: skipGold });
      break;
    }
    case 'takeItem': {
      const rw = r.reward;
      if (rw.taken.item || rw.item === null) return rej('alreadyTaken');
      if (gainItemDraft(st, rw.item) >= 0) rw.taken.item = true;
      else {
        const pending = { kind: 'itemReplace', item: rw.item, from: 'reward', rest: [] };
        r.pending = pending;
        st.events.push({ t: 'choiceOpened', kind: 'itemReplace', pending });
      }
      break;
    }
    case 'takeRelic': {
      const rw = r.reward;
      if (rw.taken.relic) return rej('alreadyTaken');
      if (!isIdx(action.index, rw.relics.length)) return rej('badIndex');
      rw.taken.relic = true;
      const pick = rw.relics[action.index];
      if (typeof pick === 'string') execList(content, st, addRelicDraft(content, st, pick));
      else execList(content, st, [...addRelicDraft(content, st, pick.relic), { op: 'coinChoice', count: 3, rarity: pick.coinChoice }]);
      break;
    }
    case 'skipRelic': {
      // FX37: 보상의 유물 부분(자동·선택형·해제형)을 받지 않고 닫는다. 이미 받은 뒤·유물 없는 보상은 alreadyTaken
      const rw = r.reward;
      if (rw.taken.relic || (!rw.relics.length && !(rw.release ?? []).length)) return rej('alreadyTaken');
      const gold = content.constants.RELIC_SKIP_GOLD ?? content.constants.SKIP_GOLD;
      rw.taken.relic = true;
      rw.relicSkipped = true;
      if (gold) addGold(st, gold);
      st.events.push({ t: 'relicSkipped', from: 'reward', auto: !!rw.relicAuto, ids: rw.relics.map((x) => (typeof x === 'string' ? x : x.relic)), gold });
      break;
    }
    case 'releaseRelic': {
      const rw = r.reward;
      if (rw.taken.relic || !rw.release) return rej('alreadyTaken');
      if (!rw.release.includes(action.relicId) || !r.relics.includes(action.relicId)) return rej('badArg');
      rw.taken.relic = true;
      r.relics = r.relics.filter((x) => x !== action.relicId);
      st.events.push({ t: 'relicLost', id: action.relicId });
      syncModifiers(content, st);
      break;
    }
    case 'takeDealer': {
      const d = r.shop.dealer;
      if (!d) return rej('noDealer');
      if (d.taken) return rej('soldOut');
      d.taken = true;
      addCoinDraft(content, st, d.id);
      addGold(st, d.bonusGold);
      st.events.push({ t: 'purchased', kind: 'dealer', id: d.id, price: 0, bonusGold: d.bonusGold });
      if (r.shop.single) closeShop(st);
      break;
    }
    case 'proceed': {
      if (r.screen === 'event') {
        if (r.event.result === null) return rej('wrongScreen');
        r.event = null;
        r.screen = 'map';
        break;
      }
      const boss = r.reward.kind === 'boss';
      r.reward = null;
      r.screen = 'map';
      if (boss) {
        const K = content.constants;
        r.lastBossId = r.map.bossId ?? null; // FX46: 막 전환 쪽지가 실제로 쓰러뜨린 보스를 말하도록(옛 세이브엔 없음)
        r.act += 1;
        addHp(st, Math.floor((r.maxHp * K.ACT_HEAL_PCT + 99) / 100));
        const de = doseEffects(content, r.dose);
        const g = generateMap(content, {
          act: r.act, rngState: r.rng.map, extraElite: de.extraElite, seenEvents: r.seenEvents, seenElites: r.seenElites, flags: r.flags,
        });
        r.map = g.map;
        r.rng.map = g.rngState;
        r.nodeId = null;
        r.visitedNodes = [];
        st.events.push({ t: 'actStarted', act: r.act });
      }
      break;
    }
    case 'restHeal':
    case 'restUpgrade': {
      if (type === 'restUpgrade') {
        if (!r.pouch.cards.some((c) => c.inst === action.inst)) return rej('notInPouch');
        try {
          upgradeFace(content, r.pouch, action.inst, action.face);
        } catch {
          return rej('notUpgradable');
        }
      }
      execList(content, st, relicTriggerEffects(content, r, 'rest'));
      if (r.outcome !== null) break;
      if (type === 'restHeal') {
        const de = doseEffects(content, r.dose);
        const amount = Math.floor((r.maxHp * de.restHealPct + 99) / 100) + r.modifiers.restHealBonus;
        addHp(st, amount);
        st.events.push({ t: 'restDone', choice: 'heal', amount });
      } else if (type === 'restUpgrade') {
        const card = r.pouch.cards.find((c) => c.inst === action.inst);
        r.pouch = upgradeFace(content, r.pouch, action.inst, action.face);
        st.events.push({ t: 'coinUpgraded', inst: action.inst, id: card.id, face: action.face });
        st.events.push({ t: 'restDone', choice: 'upgrade', amount: 0 });
      }
      r.rest = null;
      r.screen = 'map';
      break;
    }
    case 'buyCoin':
    case 'buyRelic':
    case 'buyItem': {
      const key = type === 'buyCoin' ? 'coins' : type === 'buyRelic' ? 'relics' : 'items';
      const list = r.shop[key];
      if (!isIdx(action.index, list.length)) return rej('badIndex');
      const it = list[action.index];
      if (it.sold) return rej('soldOut');
      if (it.price > r.gold) return rej('notEnoughGold');
      // FX29b: 칸이 가득이면 replaceSlot 으로 바꿀 칸을 받는다(교체 구매도 환불 없음 — 값은 그대로 치르고 옛 소모품은 사라진다).
      const swapSlot = type === 'buyItem' && !r.items.includes(null) ? action.replaceSlot : undefined;
      if (type === 'buyItem' && !r.items.includes(null) && !(isIdx(swapSlot, r.items.length) && r.items[swapSlot] !== null)) return rej('itemSlotsFull');
      addGold(st, -it.price);
      it.sold = true;
      if (type === 'buyCoin') addCoinDraft(content, st, it.id);
      else if (type === 'buyRelic') execList(content, st, addRelicDraft(content, st, it.id));
      else if (swapSlot !== undefined) {
        st.events.push({ t: 'itemDiscarded', slot: swapSlot, id: r.items[swapSlot] });
        r.items[swapSlot] = it.id;
        st.events.push({ t: 'itemGained', slot: swapSlot, id: it.id });
      } else gainItemDraft(st, it.id);
      st.events.push({ t: 'purchased', kind: type === 'buyCoin' ? 'coin' : type === 'buyRelic' ? 'relic' : 'item', id: it.id, price: it.price });
      if (r.shop.single) closeShop(st);
      break;
    }
    case 'buyRemove': {
      const sh = r.shop;
      if (sh.removeUsed) return rej('removeUsed');
      const K = content.constants;
      if (action.relicId !== undefined) {
        // CURSE_V2: 「코인 제거」 서비스가 저주 유물도 받는다(고정 가격, 횟수 제한 공유)
        if (!r.relics.includes(action.relicId) || content.relicRarity(action.relicId) !== 'curse') return rej('notInPouch');
        const price = K.CURSE_RELIC_REMOVE_PRICE;
        if (price > r.gold) return rej('notEnoughGold');
        addGold(st, -price);
        r.relics = r.relics.filter((x) => x !== action.relicId);
        st.events.push({ t: 'relicLost', id: action.relicId });
        syncModifiers(content, st);
        sh.removeUsed = true;
        st.events.push({ t: 'purchased', kind: 'remove', id: action.relicId, price, relic: true });
        break;
      }
      const card = r.pouch.cards.find((c) => c.inst === action.inst);
      if (!card) return rej('notInPouch');
      const isCurse = content.getCoin(card.id).rarity === 'curse';
      const price = isCurse ? K.CURSE_REMOVE_PRICE : sh.removeCost;
      if (price > r.gold) return rej('notEnoughGold');
      addGold(st, -price);
      r.pouch = removeCoin(r.pouch, card.inst);
      if (!isCurse) {
        r.removals += 1;
        sh.removeCost = removeCost(r.removals, K);
      }
      sh.removeUsed = true;
      st.events.push({ t: 'coinRemoved', inst: card.inst, id: card.id });
      st.events.push({ t: 'purchased', kind: 'remove', id: card.id, price });
      break;
    }
    case 'buyUpgrade': {
      if (r.shop.upgradeUsed) return rej('upgradeUsed');
      const card = r.pouch.cards.find((c) => c.inst === action.inst);
      if (!card) return rej('notInPouch');
      try {
        upgradeFace(content, r.pouch, action.inst, action.face);
      } catch (e) {
        return rej(e.code === 'BAD_ARG' ? 'badArg' : 'notUpgradable');
      }
      const price = r.shop.services.upgrade;
      if (price > r.gold) return rej('notEnoughGold');
      addGold(st, -price);
      r.pouch = upgradeFace(content, r.pouch, action.inst, action.face);
      r.shop.upgradeUsed = true;
      st.events.push({ t: 'coinUpgraded', inst: action.inst, id: card.id, face: action.face });
      st.events.push({ t: 'purchased', kind: 'upgrade', id: card.id, price });
      break;
    }
    case 'leaveShop':
      closeShop(st);
      break;
    case 'eventChoice': {
      const res = chooseEventOption(content, r, action.index);
      if (res.events[0]?.t === 'rejected') return reject(res.events[0].reason);
      const cur = fromRes(res);
      Object.assign(st, cur);
      battleEvents = afterEffects(content, st);
      recordEventFx(st);
      break;
    }
    case 'choose': {
      const prev = r.pending;
      const res = resolvePending(content, r, action);
      if (res.events[0]?.t === 'rejected') return reject(res.events[0].reason);
      Object.assign(st, fromRes(res));
      if (prev.from === 'reward' && st.run.reward) st.run.reward.taken.item = true;
      battleEvents = afterEffects(content, st);
      recordEventFx(st);
      break;
    }
    case 'discardItem': {
      if (!isIdx(action.slot, r.items.length) || r.items[action.slot] === null) return rej('badIndex');
      const id = r.items[action.slot];
      r.items[action.slot] = null;
      st.events.push({ t: 'itemDiscarded', slot: action.slot, id });
      break;
    }
    default:
      return rej('unknownAction');
  }

  if (st.run.x.eventShop && st.run.outcome === null) {
    if (st.run.screen !== 'shop') finishEventShop(content, st);
    else {
      const es = st.run.x.eventShop;
      const got = st.events.filter((e) => e.t === 'purchased').map((e) => ({ ...e }));
      if (got.length) st.run.x = { ...st.run.x, eventShop: { ...es, bought: [...es.bought, ...got] } };
    }
  }
  if (st.run.outcome !== null && !st.events.some((e) => e.t === 'runEnded')) emitRunEnded(content, st);
  return { run: st.run, events: st.events, battleEvents };
}

const EVENT_FX = new Set(['gold', 'hp', 'foresightQueued', 'nextCombatStatus', 'flagSet', 'coinSwapped', 'purchased', 'relicGained', 'relicLost', 'coinAdded', 'coinRemoved', 'coinUpgraded', 'coinMerged', 'coinTransformed', 'itemGained', 'modifierAdded']);

/** 이벤트 결과 칩을 이어하기에서 복원할 수 있게, 이벤트 중 일어난 효과를 run.event.fx 에 누적한다. */
function recordEventFx(st) {
  const ev = st.run.event;
  if (!ev || ev.chosen === null) return;
  const add = st.events.filter((e) => EVENT_FX.has(e.t)).map((e) => ({ ...e }));
  if (add.length) st.run.event = { ...ev, fx: [...(ev.fx || []), ...add] };
}

/** 이벤트에서 연 상점이 닫혔다 → 맵으로 가지 않고 이벤트 종료창(구매 요약 + shopEndText/shopLeaveText)으로. */
function finishEventShop(content, st) {
  const r = st.run;
  const es = r.x.eventShop;
  const { eventShop, ...rest } = r.x;
  r.x = rest;
  if (r.screen !== 'map') return;
  const bought = [...es.bought, ...st.events.filter((e) => e.t === 'purchased').map((e) => ({ ...e }))];
  let def = null;
  try { def = content.getEvent(es.id); } catch { /* 모르는 이벤트 */ }
  const ch = def?.choices?.[es.index];
  const text = (bought.length ? (ch?.shopEndText ?? def?.shopEndText) : (ch?.shopLeaveText ?? def?.shopLeaveText)) ?? (bought.length ? '거래가 끝났다.' : '아무것도 사지 않고 시장을 나왔다.');
  r.event = { id: es.id, chosen: es.index, result: text, success: null, toss: null, fx: bought.map((e) => ({ ...e })), shopEnd: true };
  r.screen = 'event';
}

function closeShop(st) {
  st.run.shop = null;
  st.run.screen = 'map';
}

// ---------------------------------------------------------------- legalRunActions

export function legalRunActions(content, run) {
  if (run.outcome !== null) return [];
  const out = [];
  if (run.pending) {
    const p = run.pending;
    switch (p.kind) {
      case 'coinChoice':
        p.coins.forEach((_, index) => out.push({ type: 'choose', index }));
        out.push({ type: 'choose', skip: true });
        break;
      case 'relicChoice':
        p.relics.forEach((_, index) => out.push({ type: 'choose', index }));
        out.push({ type: 'choose', skip: true });
        break;
      case 'upgradeFace':
        for (const o of p.options) out.push({ type: 'choose', inst: o.inst, face: o.face });
        break;
      case 'removeCoin':
      case 'transform':
      case 'swapFaces':
        for (const inst of p.options) out.push({ type: 'choose', inst });
        break;
      case 'merge':
        for (const o of p.options) {
          for (let i = 0; i < o.insts.length; i++) for (let j = i + 1; j < o.insts.length; j++) out.push({ type: 'choose', a: o.insts[i], b: o.insts[j] });
        }
        break;
      case 'itemReplace':
        run.items.forEach((_, slot) => out.push({ type: 'choose', slot }));
        out.push({ type: 'choose', skip: true });
        break;
      case 'loseRelic':
        for (const relicId of p.options) out.push({ type: 'choose', relicId });
        break;
      default:
        break;
    }
    return out;
  }
  switch (run.screen) {
    case 'battle':
      for (const action of battleLegal(content, run.battle)) out.push({ type: 'battle', action });
      break;
    case 'map':
      for (const node of reachable(run.map, run.nodeId)) out.push({ type: 'selectNode', node });
      break;
    case 'reward': {
      const rw = run.reward;
      if (!rw.taken.coins) {
        rw.coins.forEach((_, index) => out.push({ type: 'takeCoin', index }));
        out.push({ type: 'skipCoins' });
      }
      if (!rw.taken.item && rw.item !== null) out.push({ type: 'takeItem' });
      if (!rw.taken.relic) {
        rw.relics.forEach((_, index) => out.push({ type: 'takeRelic', index }));
        for (const relicId of rw.release ?? []) out.push({ type: 'releaseRelic', relicId });
        out.push({ type: 'skipRelic' });
      }
      out.push({ type: 'proceed' });
      break;
    }
    case 'rest':
      out.push({ type: 'restHeal' });
      for (const o of upgradableFaces(content, run.pouch)) out.push({ type: 'restUpgrade', inst: o.inst, face: o.face });
      break;
    case 'shop': {
      const sh = run.shop;
      sh.coins.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyCoin', index }); });
      sh.relics.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyRelic', index }); });
      if (run.items.includes(null)) sh.items.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyItem', index }); });
      if (!sh.removeUsed) {
        const K = content.constants;
        for (const c of run.pouch.cards) {
          if ((content.getCoin(c.id).rarity === 'curse' ? K.CURSE_REMOVE_PRICE : sh.removeCost) <= run.gold) out.push({ type: 'buyRemove', inst: c.inst });
        }
        if (K.CURSE_RELIC_REMOVE_PRICE <= run.gold) for (const id of run.relics) if (content.relicRarity(id) === 'curse') out.push({ type: 'buyRemove', relicId: id });
      }
      if (sh.dealer && !sh.dealer.taken) out.push({ type: 'takeDealer' });
      if (!sh.upgradeUsed && sh.services.upgrade <= run.gold) for (const o of upgradableFaces(content, run.pouch)) out.push({ type: 'buyUpgrade', inst: o.inst, face: o.face });
      out.push({ type: 'leaveShop' });
      break;
    }
    case 'event': {
      if (run.event.result === null) {
        const v = eventView(content, run, run.event.id);
        v.choices.forEach((c, index) => { if (c.enabled) out.push({ type: 'eventChoice', index }); });
      } else out.push({ type: 'proceed' });
      break;
    }
    default:
      break;
  }
  return out;
}

// ---------------------------------------------------------------- 스냅샷

export function serializeRun(run) {
  return JSON.stringify(run);
}

const PENDING_KINDS = ['coinChoice', 'relicChoice', 'itemReplace', 'upgradeFace', 'removeCoin', 'merge', 'transform', 'swapFaces', 'loseRelic'];

const REQUIRED_KEYS = [
  'v', 'rulesVersion', 'seed', 'daily', 'speciesId', 'dose', 'rng', 'act', 'map', 'nodeId', 'visitedNodes', 'hp', 'maxHp', 'gold', 'pouch', 'relics',
  'relicUses', 'items', 'modifiers', 'runMods', 'removals', 'flags', 'seenEvents', 'seenElites', 'unlocks', 'nextCombat', 'screen',
  'battle', 'reward', 'shop', 'rest', 'event', 'pending', 'stats', 'outcome', 'x',
];

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

export function restoreRun(content, data) {
  let obj = data;
  if (typeof data === 'string') {
    try {
      obj = JSON.parse(data);
    } catch {
      throw err('BAD_STATE', 'restoreRun: JSON 이 아니다');
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw err('BAD_STATE', 'restoreRun: 객체가 아니다');
  if (obj.rulesVersion !== RULES_VERSION) throw err('BAD_STATE', `restoreRun(v2): rulesVersion ${obj.rulesVersion}`);
  if (obj.v !== RUN_VERSION) throw err('BAD_STATE', `restoreRun: 지원하지 않는 버전 ${obj.v}`);
  for (const k of REQUIRED_KEYS) if (!(k in obj)) throw err('BAD_STATE', `restoreRun: 필수 키 누락 ${k}`);
  const run = migrateRunSnapshot(content, obj, { modifiersFor: (r) => expectedModifiers(content, r) }); // INT1: v7 세이브 호환(복사본을 돌려준다)
  const bad = (m) => err('BAD_STATE', `restoreRun: ${m}`);
  if (typeof run.seed !== 'string') throw bad('seed');
  if (!run.rng || typeof run.rng !== 'object' || Object.keys(run.rng).length !== STREAMS.length
    || !STREAMS.every((s) => Number.isInteger(run.rng[s]))) throw bad('rng');
  if (!Number.isInteger(run.dose) || run.dose < 0 || run.dose > 10) throw bad('dose');
  if (run.mode === undefined) run.mode = modeForDose(run.dose, run.daily); // DP1: 구 스냅샷(mode 없음)은 도즈로 추정
  if (!modeFits(run.mode, run.dose, run.daily)) throw bad('mode');
  // 변조·손상 방어: 수치 필드는 유한한 정수여야 한다(NaN·문자열·소수가 화면 계산을 깨뜨리지 않게)
  for (const k of ['hp', 'maxHp', 'gold']) if (!Number.isInteger(run[k]) || run[k] < 0) throw bad(k);
  if (!Number.isInteger(run.act) || run.act < 1 || run.act > 4) throw bad('act');
  if (run.maxHp < 1 || run.hp > run.maxHp + 500) throw bad('hp 범위');
  if (!run.map || !Array.isArray(run.map.nodes) || !run.pouch || !Array.isArray(run.pouch.cards)) throw bad('map/pouch');
  if (!Array.isArray(run.relics) || !Array.isArray(run.items) || !Array.isArray(run.runMods) || !Array.isArray(run.flags)) throw bad('배열 필드');
  // ID 존재(UNKNOWN_ID)
  content.getSpecies(run.speciesId);
  for (const id of run.relics) content.getRelic(id);
  for (const c of run.pouch.cards) {
    content.getCoin(c.id);
    for (const f of Object.values(c.faceFrom ?? {})) content.getCoin(f);
  }
  for (const id of run.items) if (id !== null) content.getItem(id);
  for (const id of run.seenEvents) content.getEvent(id);
  if (!RUN_SCREENS.includes(run.screen)) throw bad('screen');
  for (const k of ['battle', 'reward', 'shop', 'event', 'rest']) {
    if ((run[k] !== null) !== (run.screen === k)) throw bad(`${k} 와 screen(${run.screen}) 불일치`);
  }
  if ((run.outcome !== null) !== (run.screen === 'over')) throw bad('outcome 과 screen 불일치');
  if (run.battle && run.battle.v !== BATTLE_VERSION) throw bad('battle 버전');
  if (run.screen === 'battle' && run.pending !== null) throw bad('전투 중 pending');
  if (run.pending !== null) { // SV1: 선택 대기도 저장된다 — 모양이 맞는 것만 받는다(전투 밖에서, 알려진 종류·후보 배열)
    const p = run.pending;
    if (!p || typeof p !== 'object' || Array.isArray(p) || !PENDING_KINDS.includes(p.kind) || !Array.isArray(p.rest)) throw bad('pending 모양');
    if (p.kind === 'coinChoice' ? !Array.isArray(p.coins) : p.kind === 'relicChoice' ? !Array.isArray(p.relics) : p.kind !== 'itemReplace' && !Array.isArray(p.options)) throw bad('pending 후보');
  }
  const expected = expectedModifiers(content, run);
  const keys = Object.keys(MODIFIER_DEFAULTS);
  if (!run.modifiers || stable(run.modifiers) !== stable(structuredClone(expected)) || !keys.every((k) => k in run.modifiers)) throw bad('modifiers 불일치');
  return run;
}

export function validateRunSnapshot(content, data) {
  try {
    restoreRun(content, data);
    return { ok: true, errors: [] };
  } catch (e) {
    return { ok: false, errors: [{ code: e?.code ?? 'BAD_STATE', msg: String(e?.message ?? e) }] };
  }
}
