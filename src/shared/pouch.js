// 코인 주머니 — 계약 §9, RULES §13.4. 모든 함수 순수(입력 불변), 상태는 JSON 직렬화 가능.
import { DEFAULT_CONSTANTS, RARITIES, TAGS } from './constants.js';

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

const copyCard = (c) => {
  const o = { inst: c.inst, id: c.id, up: { H: c.up?.H ? 1 : 0, T: c.up?.T ? 1 : 0 }, merged: !!c.merged };
  if (c.swapped) o.swapped = true;
  if (c.faceFrom && Object.keys(c.faceFrom).length) o.faceFrom = { ...c.faceFrom };
  return o;
};
const copyPouch = (p) => ({ cards: p.cards.map(copyCard), nextInst: p.nextInst });

function indexOf(pouch, inst) {
  const i = pouch.cards.findIndex((c) => c.inst === inst);
  if (i < 0) throw err('NOT_IN_POUCH', `주머니에 없는 코인: ${inst}`);
  return i;
}

export function createStartingPouch(content, speciesId) {
  const sp = content.getSpecies(speciesId); // 없으면 UNKNOWN_ID
  const cards = [];
  let n = 1;
  for (const e of sp.pouch) {
    for (let i = 0; i < (e.count ?? 1); i++) cards.push({ inst: 'k' + n++, id: e.id, up: { H: 0, T: 0 }, merged: false });
  }
  return { cards, nextInst: cards.length + 1 };
}

export function addCoin(content, pouch, id, { up = { H: 0, T: 0 }, merged = false } = {}) {
  const coin = content.getCoin(id); // UNKNOWN_ID
  const p = copyPouch(pouch);
  const inst = 'k' + p.nextInst;
  const isCurse = coin.rarity === 'curse';
  p.cards.push({
    inst, id,
    up: isCurse ? { H: 0, T: 0 } : { H: up.H ? 1 : 0, T: up.T ? 1 : 0 },
    merged: isCurse ? false : !!merged,
  });
  p.nextInst += 1;
  return { pouch: p, inst };
}

export function removeCoin(pouch, inst) {
  const i = indexOf(pouch, inst);
  const p = copyPouch(pouch);
  p.cards.splice(i, 1);
  return p;
}

export function upgradeFace(content, pouch, inst, face) {
  const i = indexOf(pouch, inst);
  if (face !== 'H' && face !== 'T') throw err('BAD_ARG', 'upgradeFace: face 는 H|T');
  const card = pouch.cards[i];
  const coin = content.getCoin(card.id);
  if (coin.rarity === 'curse') throw err('NOT_UPGRADABLE', '저주 코인은 강화할 수 없다');
  if (card.up?.[face]) throw err('ALREADY_UPGRADED', '이미 강화된 면');
  if (!coin.up || !coin.up[face]) throw err('NOT_UPGRADABLE', '강화 정의가 없는 면');
  const p = copyPouch(pouch);
  p.cards[i].up[face] = 1;
  return p;
}

export function upgradableFaces(content, pouch) {
  const out = [];
  for (const card of pouch.cards) {
    const coin = content.getCoin(card.id);
    if (coin.rarity === 'curse' || card.merged) continue;
    for (const face of ['H', 'T']) {
      if (card.up?.[face]) continue;
      if (!coin.up || !coin.up[face]) continue;
      out.push({ inst: card.inst, face });
    }
  }
  return out;
}

export function mergeCandidates(content, pouch) {
  const order = [];
  const map = new Map();
  for (const card of pouch.cards) {
    if (card.merged) continue;
    if (content.getCoin(card.id).rarity === 'curse') continue;
    if (!map.has(card.id)) {
      map.set(card.id, []);
      order.push(card.id);
    }
    map.get(card.id).push(card.inst);
  }
  return order.filter((id) => map.get(id).length >= 2).map((id) => ({ id, insts: map.get(id) }));
}

export function mergeCoins(content, pouch, a, b) {
  const ia = indexOf(pouch, a);
  const ib = indexOf(pouch, b);
  if (ia === ib) throw err('SAME_INST', '같은 인스턴스');
  const ca = pouch.cards[ia];
  const cb = pouch.cards[ib];
  if (ca.id !== cb.id) throw err('NOT_SAME_ID', '다른 코인');
  if (ca.merged || cb.merged) throw err('ALREADY_MERGED', '이미 합성된 코인');
  if (content.getCoin(ca.id).rarity === 'curse') throw err('NOT_UPGRADABLE', '저주 코인은 합성할 수 없다');
  const keep = Math.min(ia, ib);
  const drop = Math.max(ia, ib);
  const p = copyPouch(pouch);
  p.cards[keep].merged = true;
  p.cards[keep].up = { H: 1, T: 1 };
  p.cards.splice(drop, 1);
  return p;
}

export function swapFaces(pouch, inst) {
  const i = indexOf(pouch, inst);
  const p = copyPouch(pouch);
  if (p.cards[i].swapped) delete p.cards[i].swapped;
  else p.cards[i].swapped = true;
  return p;
}

export function transformCoin(content, pouch, inst, newId) {
  const i = indexOf(pouch, inst);
  content.getCoin(newId); // UNKNOWN_ID
  const p = copyPouch(pouch);
  p.cards[i] = { inst, id: newId, up: { H: 0, T: 0 }, merged: false };
  return p;
}

export function reforgeFace(content, pouch, inst, face, sourceId) {
  const i = indexOf(pouch, inst);
  if (face !== 'H' && face !== 'T') throw err('BAD_ARG', 'reforgeFace: face 는 H|T');
  content.getCoin(sourceId); // UNKNOWN_ID
  const p = copyPouch(pouch);
  const card = p.cards[i];
  const ff = { ...(card.faceFrom ?? {}) };
  if (sourceId === card.id) delete ff[face];
  else ff[face] = sourceId;
  if (Object.keys(ff).length) card.faceFrom = ff;
  else delete card.faceFrom;
  return p;
}

export function transformCandidates(content, coinId, { speciesId = null, unlockedCoins = [], rarity = null } = {}) {
  const coin = content.getCoin(coinId);
  if (coin.rarity === 'curse' && rarity === null) return [];
  const r = rarity ?? (coin.rarity === 'basic' ? 'common' : coin.rarity);
  const pool = content.rewardCoinPool({ speciesId, unlockedCoins })[r] ?? [];
  return pool.filter((id) => id !== coinId);
}

export function countById(pouch, id) {
  return pouch.cards.reduce((n, c) => n + (c.id === id ? 1 : 0), 0);
}

export function removeCost(removals, K = DEFAULT_CONSTANTS) {
  return K.REMOVE_BASE + K.REMOVE_STEP * removals;
}

export function pouchStats(content, pouch) {
  const byRarity = Object.fromEntries(RARITIES.map((r) => [r, 0]));
  const byTag = Object.fromEntries(TAGS.map((t) => [t, 0]));
  let upgradedFaces = 0;
  let merged = 0;
  let curses = 0;
  let costSum = 0;
  let headsSum = 0;
  let edgeCoins = 0;
  for (const card of pouch.cards) {
    const coin = content.getCoin(card.id);
    const view = content.coinView(card);
    byRarity[coin.rarity] += 1;
    for (const t of coin.tags ?? []) if (t in byTag) byTag[t] += 1;
    upgradedFaces += (card.up?.H ? 1 : 0) + (card.up?.T ? 1 : 0);
    if (card.merged) merged += 1;
    if (coin.rarity === 'curse') curses += 1;
    costSum += view.cost;
    headsSum += view.heads;
    if (view.edgeFx) edgeCoins += 1;
  }
  const size = pouch.cards.length;
  return {
    size, byRarity, byTag, upgradedFaces, merged, curses,
    avgCost: size ? Math.round((costSum / size) * 100) / 100 : 0,
    avgHeads: size ? Math.floor(headsSum / size) : 0,
    edgeCoins,
  };
}
