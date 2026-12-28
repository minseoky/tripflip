// 이벤트·런 문맥 DSL — 계약 §12, §11.9, §20 #27·#28. 입력 불변(진입 시 structuredClone 한 draft 를 고친다).
import { createRng } from './rng.js';
import { evalCond } from './dsl.js';
import {
  addCoin as pouchAddCoin, removeCoin, upgradeFace, upgradableFaces, mergeCandidates, mergeCoins, swapFaces,
  transformCoin, reforgeFace, transformCandidates, countById,
} from './pouch.js';
import { REWARD_RARITIES } from './constants.js';
import { coinBias, pickBiased } from './v2/jobbias.js';

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

// 이 모듈은 content 없이 주머니를 훑는 runVar 용 — 저주는 ID 접두(CUR_)로 판정(COIN_PREFIX_RARITY).
const curseShim = { getCoin: (id) => ({ rarity: id.startsWith('CUR_') ? 'curse' : 'common' }) };

export function runVar(run, name, content = null) {
  switch (name) {
    case 'gold': return run.gold;
    case 'hp': return run.hp;
    case 'maxHp': return run.maxHp;
    case 'pouchSize': return run.pouch.cards.length;
    case 'act': return run.act;
    case 'dose': return run.dose;
    case 'relicCount': return run.relics.length;
    case 'pairs': return mergeCandidates(curseShim, run.pouch).length;
    case 'curses': return run.pouch.cards.filter((c) => c.id.startsWith('CUR_')).length;
    case 'curseRelics': return content?.relicRarity ? run.relics.filter((id) => content.relicRarity(id) === 'curse').length : 0;
    default:
      if (typeof name === 'string') {
        if (name.startsWith('hasFlag:')) return run.flags.includes(name.slice(8)) ? 1 : 0;
        if (name.startsWith('hasRelic:')) return run.relics.includes(name.slice(9)) ? 1 : 0;
      }
      return 0;
  }
}

// CURSE_V2: 저주 코인 18종에서 시점 균등 → 시점 안 균등으로 1종(g = rng 스트림). v1 콘텐츠에는 curse 필드가 없어 쓰이지 않는다.
export function pickRandomCurse(content, g) {
  const list = content.listCoins({ rarity: 'curse' }).filter((c) => c.curse);
  const timings = [...new Set(list.map((c) => c.curse.timing))];
  if (!timings.length) return null;
  const t = g.pick(timings);
  return g.pick(list.filter((c) => c.curse.timing === t)).id;
}

// 유물 후보를 등급 가중(weights: {rarity: w})으로 1개 뽑는다. weights 가 없거나 등급 정보가 없으면 균등(v1 과 같은 스트림 소비).
export function rollRelicByRarity(content, g, cands, weights) {
  if (!weights || !content.relicRarity) return g.pick(cands);
  const ks = Object.keys(weights).filter((k) => weights[k] > 0 && cands.some((id) => content.relicRarity(id) === k));
  if (!ks.length) return g.pick(cands);
  const k = ks[g.weighted(ks.map((x) => weights[x]))];
  return g.pick(cands.filter((id) => content.relicRarity(id) === k));
}

export function eventView(content, run, eventId) {
  const ev = content.getEvent(eventId);
  const getVar = (n) => runVar(run, n, content);
  return {
    id: ev.id,
    name: ev.name,
    art: ev.art,
    text: ev.text,
    choices: ev.choices.map((ch) => ({
      label: ch.label,
      enabled: !ch.require || evalCond(ch.require, getVar),
      chance: ch.chance ? { p: Math.round(ch.chance.p * 100), tossFx: Boolean(ch.chance.tossFx) } : null,
    })),
  };
}

// ---------------------------------------------------------------- draft 헬퍼(run.js 도 사용)

export function createDraft(run) {
  return { run: structuredClone(run), events: [], pending: null, combat: null, shop: null };
}

export function finishDraft(st) {
  return { run: st.run, events: st.events, pending: st.pending, combat: st.combat, shop: st.shop };
}

export function rollWith(r, name, fn) {
  const g = createRng(r.rng[name]);
  const v = fn(g);
  r.rng[name] = g.getState();
  return v;
}

export function runModsToList(runMods) {
  return runMods.map(({ key, n }) => ({ [key]: n }));
}

export function expectedModifiers(content, run) {
  return content.modifiersFor({ speciesId: run.speciesId, relics: run.relics, dose: run.dose, extra: runModsToList(run.runMods) });
}

// 수정자 재계산 + maxHp·소모품 슬롯 변화분 반영(계약 §11.1 gainRelic).
export function syncModifiers(content, st) {
  const r = st.run;
  const old = r.modifiers;
  const m = structuredClone(expectedModifiers(content, r));
  r.modifiers = m;
  const dMax = m.maxHp - old.maxHp;
  if (dMax !== 0) {
    r.maxHp = Math.max(1, r.maxHp + dMax);
    if (dMax > 0) r.hp += dMax;
    r.hp = Math.min(r.hp, r.maxHp);
    if (r.hp < 1 && r.outcome === null) r.hp = 1;
  }
  const want = content.constants.ITEM_SLOTS + m.itemSlots;
  while (r.items.length < want) r.items.push(null);
  if (r.items.length > want) r.items.length = Math.max(0, want);
}

// 유물 추가(+수정자 반영). 이미 있으면 []. 돌려주는 것 = 이 유물의 pickup 트리거 효과(호출자가 해결).
export function addRelicDraft(content, st, id) {
  const relic = content.getRelic(id);
  const r = st.run;
  if (r.relics.includes(id)) return [];
  r.relics.push(id);
  st.events.push({ t: 'relicGained', id });
  syncModifiers(content, st);
  return (relic.triggers ?? []).filter((t) => t.on === 'pickup').flatMap((t) => t.effects);
}

export function relicTriggerEffects(content, run, on) {
  return run.relics.flatMap((id) => (content.getRelic(id).triggers ?? []).filter((t) => t.on === on).flatMap((t) => t.effects));
}

export function addGold(st, n) {
  const r = st.run;
  const next = Math.max(0, r.gold + n);
  const delta = next - r.gold;
  r.gold = next;
  if (delta !== 0) st.events.push({ t: 'gold', delta, gold: r.gold });
}

export function addHp(st, delta) {
  const r = st.run;
  const next = Math.min(r.maxHp, Math.max(0, r.hp + delta));
  const d = next - r.hp;
  r.hp = next;
  if (d !== 0) st.events.push({ t: 'hp', delta: d, hp: r.hp, maxHp: r.maxHp });
}

function defeat(st) {
  const r = st.run;
  r.hp = 0;
  r.outcome = 'defeat';
  r.screen = 'over';
  for (const k of ['battle', 'reward', 'shop', 'event', 'rest', 'pending']) r[k] = null;
  st.pending = null;
}

export function addCoinDraft(content, st, id, up) {
  const { pouch, inst } = pouchAddCoin(content, st.run.pouch, id, up ? { up } : {});
  st.run.pouch = pouch;
  st.events.push({ t: 'coinAdded', inst, id });
  return inst;
}

// 첫 빈 슬롯에 소모품. 없으면 -1.
export function gainItemDraft(st, id) {
  const slot = st.run.items.indexOf(null);
  if (slot < 0) return -1;
  st.run.items[slot] = id;
  st.events.push({ t: 'itemGained', slot, id });
  return slot;
}

// §11.5 코인 절차(rewards 스트림 g). weights = {common, uncommon, rare}.
// bias(v2 jobbias.coinBias) 가 null 이면 현행 g.pick — v1 런·보정 끔은 바이트 단위로 같다. 마지막 슬롯은 자유 슬롯.
export function rollCoinChoices(content, run, g, count, weights, bias = null) {
  const pool = content.rewardCoinPool({ speciesId: run.speciesId, unlockedCoins: run.unlocks.coins });
  const delta = run.modifiers.rarityDelta ?? {};
  let w = REWARD_RARITIES.map((k) => Math.max(0, (weights[k] ?? 0) + (delta[k] ?? 0)));
  if (!(w.reduce((a, b) => a + b, 0) > 0)) w = REWARD_RARITIES.map((k) => Math.max(0, weights[k] ?? 0));
  const out = [];
  for (let i = 0; i < count; i++) {
    const rar = REWARD_RARITIES[g.weighted(w)];
    const avail = (k) => pool[k].filter((id) => !out.includes(id) && countById(run.pouch, id) < 3);
    let cands = avail(rar);
    if (!cands.length) for (const k of ['rare', 'uncommon', 'common']) if ((cands = avail(k)).length) break;
    if (!cands.length) break;
    out.push(pickBiased(g, cands, bias, { free: i === count - 1, prev: out }));
  }
  return out;
}

function openPending(st, pending, queue) {
  pending.rest = queue.slice();
  st.run.pending = pending;
  st.pending = pending;
  st.events.push({ t: 'choiceOpened', kind: pending.kind, pending });
}

const nonCurseInsts = (content, run) => run.pouch.cards.filter((c) => content.getCoin(c.id).rarity !== 'curse').map((c) => c.inst);

function coinOf(run, inst) {
  return run.pouch.cards.find((c) => c.inst === inst);
}

function applyUpgrade(content, st, inst, face) {
  st.run.pouch = upgradeFace(content, st.run.pouch, inst, face);
  st.events.push({ t: 'coinUpgraded', inst, id: coinOf(st.run, inst).id, face });
}

function applyTransform(content, st, inst, rarity, face) {
  const r = st.run;
  const card = coinOf(r, inst);
  const cands = transformCandidates(content, card.id, { speciesId: r.speciesId, unlockedCoins: r.unlocks.coins, rarity });
  if (!cands.length) return;
  const to = rollWith(r, 'events', (g) => g.pick(cands));
  if (face) {
    r.pouch = reforgeFace(content, r.pouch, inst, face, to);
    st.events.push({ t: 'coinReforged', inst, face, from: to });
  } else {
    r.pouch = transformCoin(content, r.pouch, inst, to);
    st.events.push({ t: 'coinTransformed', inst, from: card.id, to });
  }
}

function applyMerge(content, st, a, b) {
  const ca = coinOf(st.run, a);
  const cb = coinOf(st.run, b);
  const keep = st.run.pouch.cards.indexOf(ca) < st.run.pouch.cards.indexOf(cb) ? ca : cb;
  const gone = keep === ca ? cb : ca;
  st.run.pouch = mergeCoins(content, st.run.pouch, a, b);
  st.run.stats.merges += 1;
  st.events.push({ t: 'coinMerged', inst: keep.inst, removed: gone.inst, id: keep.id });
}

function loseRelicDraft(content, st, id, gold) {
  const r = st.run;
  r.relics = r.relics.filter((x) => x !== id);
  st.events.push({ t: 'relicLost', id });
  syncModifiers(content, st);
  if (gold) addGold(st, gold);
}

// 효과 하나를 적용. true 를 돌려주면 중단(pending·전투·상점 요청·패배).
function applyOne(content, st, eff, queue, depth) {
  const r = st.run;
  const K = content.constants;
  switch (eff.op) {
    case 'gold':
      addGold(st, eff.n ?? 0);
      return false;
    case 'heal':
      addHp(st, Math.max(0, eff.n ?? 0));
      return false;
    case 'loseHp':
      addHp(st, -(eff.n ?? 0));
      if (r.hp <= 0) {
        defeat(st);
        return true;
      }
      return false;
    case 'maxHp': {
      const n = eff.n ?? 0;
      const before = r.maxHp;
      r.maxHp = Math.max(1, r.maxHp + n);
      if (n > 0) r.hp += n;
      r.hp = Math.min(r.hp, r.maxHp);
      st.events.push({ t: 'hp', delta: r.maxHp - before, hp: r.hp, maxHp: r.maxHp, max: true });
      return false;
    }
    case 'addCoin': {
      const n = eff.n ?? 1;
      for (let i = 0; i < n; i++) {
        let id = eff.coin;
        if (id === 'randomCurse') id = rollWith(r, 'events', (g) => pickRandomCurse(content, g));
        else if (id === 'randomPool') {
          const weights = eff.weights ?? K.RARITY_WEIGHTS.normal;
          const pool = content.rewardCoinPool({ speciesId: r.speciesId, unlockedCoins: r.unlocks.coins });
          id = rollWith(r, 'events', (g) => {
            const w = REWARD_RARITIES.map((k) => Math.max(0, weights[k] ?? 0));
            let rar = REWARD_RARITIES[g.weighted(w.some((x) => x > 0) ? w : [1, 1, 1])];
            if (!pool[rar].length) rar = REWARD_RARITIES.find((k) => pool[k].length);
            return g.pick(pool[rar]);
          });
        }
        addCoinDraft(content, st, id, eff.up);
      }
      return false;
    }
    case 'foresee':
      r.nextCombat.foresight += eff.n ?? 0;
      st.events.push({ t: 'foresightQueued', n: eff.n ?? 0 });
      return false;
    case 'relic': {
      let id = eff.id;
      if (!id) {
        const kind = eff.kind ?? 'any';
        const owned = new Set(r.relics);
        const ul = r.unlocks.relics;
        let pool;
        let weights = null;
        if (eff.rarity) {
          const kinds = kind === 'any' ? ['common', 'boss', 'event'] : [kind];
          pool = content.listRelics().filter((x) => kinds.includes(x.kind) && (x.rarity ?? 'common') === eff.rarity && (!x.unlock?.ach || ul.includes(x.id))).map((x) => x.id);
        } else {
          pool = kind === 'any'
            ? [...content.relicPool({ kind: 'common', unlockedRelics: ul }), ...content.relicPool({ kind: 'boss', unlockedRelics: ul })]
            : content.relicPool({ kind, unlockedRelics: ul });
          weights = K.RELIC_RARITY_WEIGHTS?.[kind === 'boss' ? 'boss' : 'common'] ?? null;
        }
        const cands = pool.filter((x) => !owned.has(x));
        if (!cands.length) {
          addGold(st, K.RELIC_FALLBACK_GOLD ?? 50);
          return false;
        }
        id = rollWith(r, 'rewards', (g) => rollRelicByRarity(content, g, cands, weights));
      }
      queue.unshift(...addRelicDraft(content, st, id));
      return false;
    }
    case 'item': {
      const id = eff.id ?? rollWith(r, 'rewards', (g) => g.pick(content.listItems().map((i) => i.id)));
      if (gainItemDraft(st, id) < 0) {
        openPending(st, { kind: 'itemReplace', item: id }, queue);
        return true;
      }
      return false;
    }
    case 'coinChoice': {
      const count = eff.count ?? 3;
      const bias = coinBias(content, r);
      let coins;
      if (eff.rarity) {
        const pool = content.rewardCoinPool({
          speciesId: eff.species === false ? null : r.speciesId, unlockedCoins: r.unlocks.coins,
        })[eff.rarity] ?? [];
        coins = rollWith(r, 'rewards', (g) => {
          const left = [...pool];
          const out = [];
          while (out.length < count && left.length) {
            const id = bias ? pickBiased(g, left, bias, { free: out.length === count - 1, prev: out }) : left[Math.floor(g.next() * left.length)];
            left.splice(left.indexOf(id), 1);
            out.push(id);
          }
          return out;
        });
      } else {
        coins = rollWith(r, 'rewards', (g) => rollCoinChoices(content, r, g, count, K.RARITY_WEIGHTS.normal, bias));
      }
      if (!coins.length) return false;
      openPending(st, { kind: 'coinChoice', coins, skippable: true, ...(bias ? { coinMarks: coins.map((id) => bias.mark(id)) } : {}) }, queue);
      return true;
    }
    case 'upgradeFace': {
      const face = eff.face ?? 'any';
      const opts = upgradableFaces(content, r.pouch).filter((o) => face === 'any' || o.face === face);
      if (!opts.length) return false;
      if ((eff.scope ?? 'choose') === 'random') {
        const o = rollWith(r, 'events', (g) => g.pick(opts));
        applyUpgrade(content, st, o.inst, o.face);
        return false;
      }
      openPending(st, { kind: 'upgradeFace', options: opts }, queue);
      return true;
    }
    case 'removeCoin': {
      const scope = eff.scope ?? 'choose';
      if (scope === 'allCurses') {
        for (const c of r.pouch.cards.filter((x) => content.getCoin(x.id).rarity === 'curse')) {
          r.pouch = removeCoin(r.pouch, c.inst);
          st.events.push({ t: 'coinRemoved', inst: c.inst, id: c.id });
        }
        return false;
      }
      const options = r.pouch.cards.filter((c) => eff.tag !== 'curse' || content.getCoin(c.id).rarity === 'curse').map((c) => c.inst);
      if (scope === 'random') {
        if (!options.length) return false;
        const inst = rollWith(r, 'events', (g) => g.pick(options));
        const c = coinOf(r, inst);
        r.pouch = removeCoin(r.pouch, inst);
        st.events.push({ t: 'coinRemoved', inst, id: c.id });
        return false;
      }
      if (!options.length) return false;
      openPending(st, { kind: 'removeCoin', options, remaining: eff.n ?? 1, sameId: Boolean(eff.sameId) }, queue);
      return true;
    }
    case 'mergeCoin': {
      const options = mergeCandidates(content, r.pouch);
      if (!options.length) return false;
      openPending(st, { kind: 'merge', options }, queue);
      return true;
    }
    case 'transformCoin': {
      const options = eff.tag === 'curse' ? r.pouch.cards.filter((c) => content.getCoin(c.id).rarity === 'curse').map((c) => c.inst) : nonCurseInsts(content, r);
      if (!options.length) return false;
      if ((eff.scope ?? 'choose') === 'random') {
        const inst = rollWith(r, 'events', (g) => g.pick(options));
        applyTransform(content, st, inst, eff.rarity ?? null, eff.face ?? null);
        return false;
      }
      openPending(st, { kind: 'transform', options, rarity: eff.rarity ?? null, face: eff.face ?? null }, queue);
      return true;
    }
    case 'swapFaces': {
      const options = r.pouch.cards.map((c) => c.inst);
      if (!options.length) return false;
      openPending(st, { kind: 'swapFaces', options }, queue);
      return true;
    }
    case 'combat':
      st.combat = { encounter: [...eff.encounter], rewards: eff.rewards ? { ...eff.rewards } : {}, playerStatus: eff.playerStatus ? { ...eff.playerStatus } : {} };
      st.events.push({ t: 'combatQueued', encounter: [...eff.encounter], playerStatus: eff.playerStatus ? { ...eff.playerStatus } : {} });
      return true;
    case 'shop':
      st.shop = { discountPct: eff.discountPct ?? 0, single: Boolean(eff.single) };
      return true;
    case 'setFlag':
      if (!r.flags.includes(eff.flag)) {
        r.flags.push(eff.flag);
        st.events.push({ t: 'flagSet', flag: eff.flag });
      }
      return false;
    case 'modifier':
      r.runMods.push({ key: eff.key, n: eff.n });
      syncModifiers(content, st);
      st.events.push({ t: 'modifierAdded', key: eff.key, n: eff.n });
      return false;
    case 'loseRelic': {
      const options = r.relics.filter((id) => content.getRelic(id).kind !== 'starter' && (!eff.rarity || (content.getRelic(id).rarity ?? 'common') === eff.rarity));
      if (!options.length) return false;
      if ((eff.scope ?? 'choose') === 'random') {
        const id = rollWith(r, 'events', (g) => g.pick(options));
        loseRelicDraft(content, st, id, eff.gold ?? 0);
        return false;
      }
      openPending(st, { kind: 'loseRelic', options, gold: eff.gold ?? 0 }, queue);
      return true;
    }
    case 'nextCombat':
      r.nextCombat.playerStatus[eff.status] = (r.nextCombat.playerStatus[eff.status] ?? 0) + (eff.n ?? 0);
      st.events.push({ t: 'nextCombatStatus', status: eff.status, n: eff.n ?? 0 });
      return false;
    default:
      st.events.push({ t: 'ignored', op: eff.op });
      return false;
  }
}

// 효과 목록을 순서대로(if/repeat 는 펼침). 중단 조건이면 true.
export function execList(content, st, effects, depth = 0) {
  const queue = [...effects];
  const getVar = (n) => runVar(st.run, n, content);
  let guard = 0;
  while (queue.length) {
    if (++guard > 5000) throw err('BAD_STATE', '효과 펼침 한도 초과');
    const eff = queue.shift();
    if (eff.op === 'if') {
      const branch = evalCond(eff.cond, getVar) ? eff.then : eff.else;
      queue.unshift(...(branch ?? []));
      continue;
    }
    if (eff.op === 'repeat') {
      for (let i = 0; i < (eff.n ?? 1); i++) queue.unshift(...(eff.effects ?? []));
      continue;
    }
    if (applyOne(content, st, eff, queue, depth)) return true;
  }
  return false;
}

export function applyRunEffects(content, run, effects, { source } = {}) { // eslint-disable-line no-unused-vars
  const st = createDraft(run);
  execList(content, st, effects);
  return finishDraft(st);
}

const rejected = (run, action, reason) => ({
  run, events: [{ t: 'rejected', action, code: 'BAD_ACTION', reason, detail: null }], pending: null, combat: null, shop: null,
});

export function chooseEventOption(content, run, index) {
  if (!run.event || run.event.chosen !== null) return rejected(run, 'eventChoice', 'alreadyTaken');
  const ev = content.getEvent(run.event.id);
  const ch = ev.choices[index];
  if (!Number.isInteger(index) || !ch) return rejected(run, 'eventChoice', 'badIndex');
  if (ch.require && !evalCond(ch.require, (n) => runVar(run, n, content))) return rejected(run, 'eventChoice', 'requireFailed');

  const st = createDraft(run);
  const r = st.run;
  let effects = [...ch.effects];
  let text = ch.resultText ?? '';
  let success = null;
  let toss = null;
  if (ch.chance) {
    const p100 = Math.round(ch.chance.p * 100);
    const roll = rollWith(r, 'events', (g) => g.pct());
    success = roll < p100;
    effects = [...effects, ...((success ? ch.chance.effects : ch.chance.else) ?? [])];
    text = (success ? ch.chance.resultText : ch.chance.elseText) ?? '';
    if (ch.chance.tossFx) toss = { p: p100, r: roll, face: success ? 'H' : 'T' };
  }
  r.event = { ...r.event, chosen: index, result: text, success, toss };
  st.events.push({ t: 'eventResult', index, text, success, toss });
  execList(content, st, effects);
  return finishDraft(st);
}

// 런 pending 해소(`choose` 행동). 잘못된 선택 → 같은 참조 + rejected badArg.
export function resolvePending(content, run, choice) {
  const bad = () => rejected(run, 'choose', 'badArg');
  const pend = run.pending;
  if (!pend) return rejected(run, 'choose', 'noPending');
  const c = choice ?? {};
  const st = createDraft(run);
  const r = st.run;
  r.pending = null;
  const rest = pend.rest ?? [];
  let cont = rest;
  try {
    switch (pend.kind) {
      case 'coinChoice': {
        if (c.skip) break;
        if (!Number.isInteger(c.index) || c.index < 0 || c.index >= pend.coins.length) return bad();
        addCoinDraft(content, st, pend.coins[c.index]);
        break;
      }
      case 'relicChoice': {
        if (c.skip) break;
        if (!Number.isInteger(c.index) || c.index < 0 || c.index >= pend.relics.length) return bad();
        cont = [...addRelicDraft(content, st, pend.relics[c.index]), ...rest];
        break;
      }
      case 'upgradeFace': {
        if (!pend.options.some((o) => o.inst === c.inst && o.face === c.face)) return bad();
        applyUpgrade(content, st, c.inst, c.face);
        break;
      }
      case 'removeCoin': {
        if (!pend.options.includes(c.inst)) return bad();
        const card = coinOf(r, c.inst);
        r.pouch = removeCoin(r.pouch, c.inst);
        st.events.push({ t: 'coinRemoved', inst: c.inst, id: card.id });
        if (pend.remaining > 1) {
          const options = r.pouch.cards.filter((x) => !pend.sameId || x.id === card.id).map((x) => x.inst);
          if (options.length) {
            openPending(st, { kind: 'removeCoin', options, remaining: pend.remaining - 1, sameId: pend.sameId }, rest);
            return finishDraft(st);
          }
        }
        break;
      }
      case 'merge': {
        const ok = pend.options.some((o) => o.insts.includes(c.a) && o.insts.includes(c.b)) && c.a !== c.b;
        if (!ok) return bad();
        applyMerge(content, st, c.a, c.b);
        break;
      }
      case 'transform': {
        if (!pend.options.includes(c.inst)) return bad();
        applyTransform(content, st, c.inst, pend.rarity, pend.face);
        break;
      }
      case 'swapFaces': {
        if (!pend.options.includes(c.inst)) return bad();
        r.pouch = swapFaces(r.pouch, c.inst);
        st.events.push({ t: 'coinSwapped', inst: c.inst, swapped: Boolean(coinOf(r, c.inst).swapped) });
        break;
      }
      case 'itemReplace': {
        if (c.skip) break;
        if (!Number.isInteger(c.slot) || c.slot < 0 || c.slot >= r.items.length) return bad();
        const old = r.items[c.slot];
        if (old !== null) st.events.push({ t: 'itemDiscarded', slot: c.slot, id: old });
        r.items[c.slot] = pend.item;
        st.events.push({ t: 'itemGained', slot: c.slot, id: pend.item });
        break;
      }
      case 'loseRelic': {
        if (!pend.options.includes(c.relicId)) return bad();
        loseRelicDraft(content, st, c.relicId, pend.gold);
        break;
      }
      default:
        return bad();
    }
  } catch (e) {
    if (e && e.code && e.code !== 'BAD_STATE') return bad();
    throw e;
  }
  if (cont.length) execList(content, st, cont);
  return finishDraft(st);
}

