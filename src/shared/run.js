// 런 상태 머신 — 계약 §11. 런 상태 = 스냅샷 그 자체(JSON). 입력 불변(거부는 같은 참조).
import { createStreams } from './rng.js';
import { createBattle, dispatch as battleDispatch, legalActions as battleLegal, battleResult } from './battle.js';
import {
  createStartingPouch, addCoin as pouchAddCoin, removeCoin, upgradeFace, upgradableFaces, mergeCandidates, mergeCoins,
  transformCandidates, removeCost,
} from './pouch.js';
import { generateMap, getNode, reachable } from './runmap.js';
import {
  runVar, eventView, chooseEventOption, resolvePending, createDraft, finishDraft, execList, addRelicDraft, addCoinDraft,
  gainItemDraft, rollWith, rollCoinChoices, relicTriggerEffects, expectedModifiers, addGold, addHp,
} from './events.js';
import { computeScore } from './score.js';
import { RUN_VERSION, BATTLE_VERSION, RUN_SCREENS, STREAMS, MODIFIER_DEFAULTS } from './constants.js';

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
    restHealPct: K.REST_HEAL_PCT, edgeBase: K.EDGE_BASE, startCurses: [], enemyStrength: 0, houseHp: null, sealRelic: false,
  };
  const mods = [];
  for (let n = 1; n <= dose; n++) {
    const d = content.listDoses().find((x) => x.n === n);
    if (!d) continue;
    if (d.modifiers) mods.push(d.modifiers);
    for (const k of ['enemyHpPct', 'bossHpPct', 'bossDmgPct', 'startGold', 'restHealPct', 'edgeBase', 'enemyStrength', 'houseHp']) {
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

// ---------------------------------------------------------------- 생성

const zeroStats = () => ({
  floors: 0, kills: 0, elites: 0, bosses: 0, actsCleared: 0, tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, maxStreak: 0,
  maxTrip: 0, calls: 0, callHits: 0, maxCallStreak: 0, maxLuck: 0, minLuck: 0, maxCashoutTrip: 0, allHeads5: 0, allTails5: 0,
  merges: 0, oneTurnBoss: 0, fullHpBoss: 0, timeMs: 0, bustChecks: 0, bustOdds: 0,
});

export function createRun(content, { seed, speciesId, dose = 0, daily = null, unlocks = { coins: [], relics: [] } } = {}) {
  const species = content.getSpecies(speciesId); // UNKNOWN_ID
  if (!Number.isInteger(dose) || dose < 0 || dose > 10) throw err('BAD_ARG', 'createRun: dose 는 0~10 정수');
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
    v: RUN_VERSION, seed: String(seed), daily, speciesId, dose, rng,
    act: 1, map: g.map, nodeId: null, visitedNodes: [],
    hp: maxHp, maxHp, gold: de.startGold,
    pouch, relics, relicUses: {},
    items: Array(content.constants.ITEM_SLOTS + modifiers.itemSlots).fill(null),
    modifiers, runMods: [], removals: 0, flags: [], seenEvents: [], seenElites: [],
    unlocks: { coins: [...(unlocks?.coins ?? [])], relics: [...(unlocks?.relics ?? [])] },
    nextCombat: { playerStatus: {}, foresight: 0 },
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

/** 막 안의 현재 층 = 지금 노드의 row(맵 HUD 와 같은 정의). 막 시작 직후·노드 선택 전은 0. floors 는 런 누적. */
function actFloorOf(run) {
  const n = run.nodeId && run.map ? run.map.nodes.find((q) => q.id === run.nodeId) : null;
  return n ? n.row : 0;
}
export function summarizeRun(content, run) {
  const victory = run.outcome === 'victory';
  const timeSec = Math.floor(run.stats.timeMs / 1000);
  const stats = { ...run.stats, victory: victory ? 1 : 0, pouchSize: run.pouch.cards.length, timeSec, dose: run.dose, doseWin: victory ? run.dose : -1 };
  const score = computeScore({
    kills: run.stats.kills, elites: run.stats.elites, bosses: run.stats.bosses, floors: run.stats.floors, hp: run.hp, gold: run.gold,
    edges: run.stats.edges, maxStreak: run.stats.maxStreak, victory, timeSec, dose: run.dose,
  }, content.constants);
  return {
    outcome: run.outcome, victory, abandoned: !!(run.x && run.x.abandoned), speciesId: run.speciesId, dose: run.dose, daily: run.daily, act: run.act, floors: run.stats.floors, actFloor: actFloorOf(run),
    hp: run.hp, maxHp: run.maxHp, gold: run.gold, timeSec, pouchSize: run.pouch.cards.length, relics: [...run.relics], stats, score,
  };
}

// ---------------------------------------------------------------- 전투 시작·정산(§11.4)

function startBattle(content, st, kind, encounter, extra = {}) {
  const r = st.run;
  const de = doseEffects(content, r.dose);
  const playerStatus = { ...r.nextCombat.playerStatus };
  for (const [k, v] of Object.entries(extra.playerStatus ?? {})) playerStatus[k] = (playerStatus[k] ?? 0) + v;
  const fs = r.nextCombat.foresight;
  const { state, events } = createBattle(content, {
    rng: { toss: r.rng.toss, bust: r.rng.bust, combat: r.rng.combat },
    kind, speciesId: r.speciesId, player: { hp: r.hp, maxHp: r.maxHp }, pouch: r.pouch.cards, enemies: encounter,
    relics: r.relics, items: r.items, modifiers: r.modifiers, extraModifiers: fs > 0 ? [{ startForesight: fs }] : [],
    enemyScale: enemyScaleOf(de), playerStatus, flags: r.flags,
  });
  r.nextCombat = { playerStatus: {}, foresight: 0 };
  r.screen = 'battle';
  r.battle = state;
  r.rng.toss = state.rng.toss;
  r.rng.bust = state.rng.bust;
  r.rng.combat = state.rng.combat;
  st.events.push({ t: 'battleStarted', kind, encounter: [...encounter] });
  if (state.phase === 'over') settleBattle(content, st);
  return events;
}

function mergeBattleStats(r, s) {
  const st = r.stats;
  for (const k of ['tosses', 'heads', 'tails', 'edges', 'busts', 'calls', 'callHits', 'allHeads5', 'allTails5']) st[k] += s[k] ?? 0;
  for (const k of ['maxStreak', 'maxTrip', 'maxCallStreak', 'maxLuck', 'maxCashoutTrip']) st[k] = Math.max(st[k], s[k] ?? 0);
  st.minLuck = Math.min(st.minLuck, s.minLuck ?? 0);
  for (const k of ['bustChecks', 'bustOdds']) st[k] = (st[k] ?? 0) + (s[k] ?? 0); // [FX9] 옛 세이브엔 없을 수 있다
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
  let autoRelic = null;
  let fallbackGold = 0;

  rollWith(r, 'rewards', (g) => {
    if (kind === 'event') rw.gold = rewards?.gold ?? 0;
    else {
      const [lo, hi] = K.GOLD[kind];
      rw.gold = Math.floor((g.int(lo, hi) * (100 + r.modifiers.goldBonusPct)) / 100);
    }
    if (kind !== 'event' || rewards?.coinChoice) {
      rw.coins = rollCoinChoices(content, r, g, 3 + r.modifiers.rewardChoices, K.RARITY_WEIGHTS[kind === 'event' ? 'normal' : kind]);
    }
    if (kind === 'normal' || kind === 'elite') {
      if (g.pct() < K.ITEM_DROP_PCT[kind]) rw.item = g.pick(content.listItems().map((i) => i.id));
    } else if (kind === 'event' && rewards?.item) rw.item = g.pick(content.listItems().map((i) => i.id));
    const relicKind = kind === 'elite' || (kind === 'event' && rewards?.relic === 'common') ? 'common'
      : kind === 'boss' || (kind === 'event' && rewards?.relic === 'boss') ? 'boss' : null;
    if (relicKind === 'common') {
      const cands = rollRelicCands('common');
      if (cands.length) autoRelic = g.pick(cands);
      else fallbackGold = K.RELIC_FALLBACK_GOLD ?? 50;
    } else if (relicKind === 'boss') {
      const cands = rollRelicCands('boss');
      // 계약 §11.5-4: 보스 유물 후보가 없으면 골드 50(RELIC_FALLBACK_GOLD).
      while (rw.relics.length < 3 && cands.length) rw.relics.push(cands.splice(Math.floor(g.next() * cands.length), 1)[0]);
      if (!rw.relics.length) fallbackGold = K.RELIC_FALLBACK_GOLD ?? 50;
    }
  });

  if (rw.gold) addGold(st, rw.gold);
  if (autoRelic) {
    rw.relics = [autoRelic];
    rw.relicAuto = true;
  }
  rw.taken = { coins: rw.coins.length === 0, item: rw.item === null, relic: rw.relics.length === 0 || rw.relicAuto };
  r.reward = rw;
  r.screen = 'reward';
  if (autoRelic) execList(content, st, addRelicDraft(content, st, autoRelic));
  if (fallbackGold) addGold(st, fallbackGold);
  st.events.push({ t: 'rewardReady', reward: rw });
}

// ---------------------------------------------------------------- 상점(§11.5)

function openShop(content, st, { discountPct = 0, single = false } = {}) {
  const r = st.run;
  const K = content.constants;
  const discount = r.modifiers.shopDiscountPct + discountPct;
  const pool = content.rewardCoinPool({ speciesId: r.speciesId, unlockedCoins: r.unlocks.coins });
  const shop = { coins: [], relics: [], items: [], removeCost: removeCost(r.removals, K), removeUsed: false, services: { ...K.SHOP.service }, single, discountPct };
  rollWith(r, 'shop', (g) => {
    const price = (base) => Math.max(1, Math.floor((Math.floor((base * (90 + g.int(0, 20)) + 50) / 100) * (100 - discount)) / 100));
    const rars = ['common', 'uncommon', 'rare'];
    rars.forEach((rar, i) => {
      for (let n = 0; n < (K.SHOP.coins[i] ?? 0); n++) {
        const cands = pool[rar].filter((id) => !shop.coins.some((c) => c.id === id));
        if (!cands.length) break;
        const id = g.pick(cands);
        shop.coins.push({ id, price: price(K.SHOP.coinPrice[rar]), sold: false });
      }
    });
    for (const rk of ['common', 'boss']) {
      const cands = content.relicPool({ kind: rk, unlockedRelics: r.unlocks.relics }).filter((id) => !r.relics.includes(id));
      if (!cands.length) continue;
      shop.relics.push({ id: g.pick(cands), price: price(K.SHOP.relicPrice[rk]), sold: false });
    }
    const all = content.listItems().map((i) => i.id);
    for (let n = 0; n < K.SHOP.items; n++) {
      const cands = all.filter((id) => !shop.items.some((x) => x.id === id));
      if (!cands.length) break;
      const id = g.pick(cands);
      shop.items.push({ id, price: price(content.getItem(id).price), sold: false });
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
  'selectNode', 'battle', 'takeCoin', 'skipCoins', 'takeItem', 'takeRelic', 'proceed', 'restHeal', 'restUpgrade', 'restMerge',
  'buyCoin', 'buyRelic', 'buyItem', 'buyRemove', 'buyUpgrade', 'buyMerge', 'buyReforge', 'leaveShop', 'eventChoice', 'choose',
  'discardItem', 'time', 'abandon',
];
const SCREEN_OF = {
  selectNode: ['map'], battle: ['battle'], takeCoin: ['reward'], skipCoins: ['reward'], takeItem: ['reward'], takeRelic: ['reward'],
  proceed: ['reward', 'event'], restHeal: ['rest'], restUpgrade: ['rest'], restMerge: ['rest'],
  buyCoin: ['shop'], buyRelic: ['shop'], buyItem: ['shop'], buyRemove: ['shop'], buyUpgrade: ['shop'], buyMerge: ['shop'],
  buyReforge: ['shop'], leaveShop: ['shop'], eventChoice: ['event'],
};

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
      addCoinDraft(content, st, rw.coins[action.index]);
      rw.taken.coins = true;
      break;
    }
    case 'skipCoins': {
      if (r.reward.taken.coins) return rej('alreadyTaken');
      addGold(st, content.constants.SKIP_GOLD + r.modifiers.skipGoldBonus);
      r.reward.taken.coins = true;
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
      if (rw.taken.relic || rw.relicAuto) return rej('alreadyTaken');
      if (!isIdx(action.index, rw.relics.length)) return rej('badIndex');
      rw.taken.relic = true;
      execList(content, st, addRelicDraft(content, st, rw.relics[action.index]));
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
        r.lastBossId = r.map.bossId ?? null; // FX46: 막 전환 쪽지용(옛 세이브엔 없음)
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
    case 'restUpgrade':
    case 'restMerge': {
      if (type === 'restUpgrade') {
        if (!r.pouch.cards.some((c) => c.inst === action.inst)) return rej('notInPouch');
        try {
          upgradeFace(content, r.pouch, action.inst, action.face);
        } catch {
          return rej('notUpgradable');
        }
      } else if (type === 'restMerge') {
        if (!r.pouch.cards.some((c) => c.inst === action.a) || !r.pouch.cards.some((c) => c.inst === action.b)) return rej('notInPouch');
        try {
          mergeCoins(content, r.pouch, action.a, action.b);
        } catch {
          return rej('notMergeable');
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
      } else {
        mergeAction(content, st, action.a, action.b);
        st.events.push({ t: 'restDone', choice: 'merge', amount: 0 });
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
      if (type === 'buyItem' && !r.items.includes(null)) return rej('itemSlotsFull');
      addGold(st, -it.price);
      it.sold = true;
      if (type === 'buyCoin') addCoinDraft(content, st, it.id);
      else if (type === 'buyRelic') execList(content, st, addRelicDraft(content, st, it.id));
      else gainItemDraft(st, it.id);
      st.events.push({ t: 'purchased', kind: type === 'buyCoin' ? 'coin' : type === 'buyRelic' ? 'relic' : 'item', id: it.id, price: it.price });
      if (r.shop.single) closeShop(st);
      break;
    }
    case 'buyRemove': {
      const sh = r.shop;
      if (sh.removeUsed) return rej('removeUsed');
      const card = r.pouch.cards.find((c) => c.inst === action.inst);
      if (!card) return rej('notInPouch');
      if (sh.removeCost > r.gold) return rej('notEnoughGold');
      const price = sh.removeCost;
      addGold(st, -price);
      r.pouch = removeCoin(r.pouch, card.inst);
      r.removals += 1;
      sh.removeUsed = true;
      sh.removeCost = removeCost(r.removals, content.constants);
      st.events.push({ t: 'coinRemoved', inst: card.inst, id: card.id });
      st.events.push({ t: 'purchased', kind: 'remove', id: card.id, price });
      break;
    }
    case 'buyUpgrade': {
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
      st.events.push({ t: 'coinUpgraded', inst: action.inst, id: card.id, face: action.face });
      st.events.push({ t: 'purchased', kind: 'upgrade', id: card.id, price });
      break;
    }
    case 'buyMerge': {
      if (!r.pouch.cards.some((c) => c.inst === action.a) || !r.pouch.cards.some((c) => c.inst === action.b)) return rej('notInPouch');
      try {
        mergeCoins(content, r.pouch, action.a, action.b);
      } catch {
        return rej('notMergeable');
      }
      const price = r.shop.services.merge;
      if (price > r.gold) return rej('notEnoughGold');
      addGold(st, -price);
      const id = r.pouch.cards.find((c) => c.inst === action.a).id;
      mergeAction(content, st, action.a, action.b);
      st.events.push({ t: 'purchased', kind: 'merge', id, price });
      break;
    }
    case 'buyReforge': {
      const card = r.pouch.cards.find((c) => c.inst === action.inst);
      if (!card) return rej('notInPouch');
      if (action.face !== 'H' && action.face !== 'T') return rej('badArg');
      const cands = transformCandidates(content, card.id, { speciesId: r.speciesId, unlockedCoins: r.unlocks.coins });
      if (!cands.length) return rej('notReforgeable');
      const price = r.shop.services.reforge;
      if (price > r.gold) return rej('notEnoughGold');
      addGold(st, -price);
      const to = rollWith(r, 'shop', (g) => g.pick(cands));
      r.pouch = reforgeFaceSafe(content, r.pouch, action.inst, action.face, to);
      st.events.push({ t: 'coinReforged', inst: action.inst, face: action.face, from: to });
      st.events.push({ t: 'purchased', kind: 'reforge', id: card.id, price });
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

function mergeAction(content, st, a, b) {
  const r = st.run;
  const ia = r.pouch.cards.findIndex((c) => c.inst === a);
  const ib = r.pouch.cards.findIndex((c) => c.inst === b);
  const keep = r.pouch.cards[Math.min(ia, ib)];
  const gone = r.pouch.cards[Math.max(ia, ib)];
  r.pouch = mergeCoins(content, r.pouch, a, b);
  r.stats.merges += 1;
  st.events.push({ t: 'coinMerged', inst: keep.inst, removed: gone.inst, id: keep.id });
}

function reforgeFaceSafe(content, pouch, inst, face, to) {
  const cards = pouch.cards.map((c) => ({ ...c, up: { ...c.up }, ...(c.faceFrom ? { faceFrom: { ...c.faceFrom } } : {}) }));
  const c = cards.find((x) => x.inst === inst);
  const ff = { ...(c.faceFrom ?? {}) };
  if (to === c.id) delete ff[face];
  else ff[face] = to;
  if (Object.keys(ff).length) c.faceFrom = ff;
  else delete c.faceFrom;
  return { cards, nextInst: pouch.nextInst };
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
      if (!rw.taken.relic && !rw.relicAuto) rw.relics.forEach((_, index) => out.push({ type: 'takeRelic', index }));
      out.push({ type: 'proceed' });
      break;
    }
    case 'rest':
      out.push({ type: 'restHeal' });
      for (const o of upgradableFaces(content, run.pouch)) out.push({ type: 'restUpgrade', inst: o.inst, face: o.face });
      for (const o of mergeCandidates(content, run.pouch)) {
        for (let i = 0; i < o.insts.length; i++) for (let j = i + 1; j < o.insts.length; j++) out.push({ type: 'restMerge', a: o.insts[i], b: o.insts[j] });
      }
      break;
    case 'shop': {
      const sh = run.shop;
      sh.coins.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyCoin', index }); });
      sh.relics.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyRelic', index }); });
      if (run.items.includes(null)) sh.items.forEach((c, index) => { if (!c.sold && c.price <= run.gold) out.push({ type: 'buyItem', index }); });
      if (!sh.removeUsed && sh.removeCost <= run.gold) for (const c of run.pouch.cards) out.push({ type: 'buyRemove', inst: c.inst });
      if (sh.services.upgrade <= run.gold) for (const o of upgradableFaces(content, run.pouch)) out.push({ type: 'buyUpgrade', inst: o.inst, face: o.face });
      if (sh.services.merge <= run.gold) {
        for (const o of mergeCandidates(content, run.pouch)) {
          for (let i = 0; i < o.insts.length; i++) for (let j = i + 1; j < o.insts.length; j++) out.push({ type: 'buyMerge', a: o.insts[i], b: o.insts[j] });
        }
      }
      if (sh.services.reforge <= run.gold) {
        for (const c of run.pouch.cards) {
          if (!transformCandidates(content, c.id, { speciesId: run.speciesId, unlockedCoins: run.unlocks.coins }).length) continue;
          for (const face of ['H', 'T']) out.push({ type: 'buyReforge', inst: c.inst, face });
        }
      }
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

const REQUIRED_KEYS = [
  'v', 'seed', 'daily', 'speciesId', 'dose', 'rng', 'act', 'map', 'nodeId', 'visitedNodes', 'hp', 'maxHp', 'gold', 'pouch', 'relics',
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
  if (obj.v !== RUN_VERSION) throw err('BAD_STATE', `restoreRun: 지원하지 않는 버전 ${obj.v}`);
  for (const k of REQUIRED_KEYS) if (!(k in obj)) throw err('BAD_STATE', `restoreRun: 필수 키 누락 ${k}`);
  const run = structuredClone(obj);
  const bad = (m) => err('BAD_STATE', `restoreRun: ${m}`);
  if (typeof run.seed !== 'string') throw bad('seed');
  if (!run.rng || typeof run.rng !== 'object' || Object.keys(run.rng).length !== STREAMS.length
    || !STREAMS.every((s) => Number.isInteger(run.rng[s]))) throw bad('rng');
  if (!Number.isInteger(run.dose) || run.dose < 0 || run.dose > 10) throw bad('dose');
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
