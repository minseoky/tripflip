// 막 노드 맵 생성 — 계약 §10, GDD §6.1. rng.map 소비 순서 고정.
import { createRng } from './rng.js';
import { DEFAULT_CONSTANTS } from './constants.js';

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

const WEAK = new Set(['combatWeak', 'combatWeakOrEvent']);
const ceCombatEvent = ['combat', 'event'];
const restShop = ['rest', 'shop'];

export function generateMap(content, { act, rngState, extraElite = false, seenEvents = [], seenElites = [], flags = [] } = {}) {
  if (!Number.isInteger(rngState)) throw err('BAD_ARG', 'generateMap: rngState 는 정수');
  const actDef = content.getAct(act); // UNKNOWN_ID
  if (!actDef) throw err('UNKNOWN_ID', `막 ${act} 없음`);
  const enc = content.getEncounters(act);
  const K = content.constants ?? DEFAULT_CONSTANTS;
  const cols = K.MAP_COLS ?? 3;
  const rows = actDef.rows;
  const templates = actDef.rowTemplates;
  const rng = createRng(rngState);
  const final = act === 4;

  // 1. 경로 — rowCols[row] = 그 층의 col 집합, edges 는 "from>to" 간선
  const rowCols = new Map();
  const edgeSet = new Set();
  const addNode = (row, col) => {
    if (!rowCols.has(row)) rowCols.set(row, new Set());
    rowCols.get(row).add(col);
  };
  let skipLast = false;
  if (final) {
    skipLast = flags.includes('skip_final_elite') && templates[rows - 2] === 'elite';
    for (let row = 1; row <= rows - 1; row++) {
      if (skipLast && row === rows - 1) break;
      addNode(row, 1);
      if (row > 1) edgeSet.add(`${row - 1},1>${row},1`);
    }
  } else {
    for (let p = 0; p < cols; p++) {
      let col = p;
      addNode(1, col);
      for (let row = 2; row <= rows - 1; row++) {
        let d;
        do d = rng.int(-1, 1);
        while (col + d < 0 || col + d > cols - 1);
        edgeSet.add(`${row - 1},${col}>${row},${col + d}`);
        col += d;
        addNode(row, col);
      }
    }
  }

  const nodes = [];
  const byKey = new Map();
  const lastReal = skipLast ? rows - 2 : rows - 1;
  for (let row = 1; row <= lastReal; row++) {
    for (const col of [...rowCols.get(row)].sort((a, b) => a - b)) {
      const n = { id: `r${row}c${col}`, row, col, type: null, next: [], encounter: null, event: null, visited: false };
      nodes.push(n);
      byKey.set(`${row},${col}`, n);
    }
  }
  const bossNode = { id: 'boss', row: rows, col: 1, type: 'boss', next: [], encounter: null, event: null, visited: false };
  for (const e of edgeSet) {
    const [a, b] = e.split('>');
    byKey.get(a).next.push(byKey.get(b).id);
  }
  const colOf = (id) => (id === 'boss' ? 1 : Number(id.slice(id.indexOf('c') + 1)));
  for (const n of nodes) {
    if (n.row === lastReal) n.next = ['boss'];
    n.next.sort((x, y) => colOf(x) - colOf(y));
  }

  // 2. 타입
  const poolOf = new Map(); // node.id → 'weak' | 'strong'
  for (let row = 1; row <= lastReal; row++) {
    const tpl = templates[row - 1];
    const ns = nodes.filter((n) => n.row === row);
    const k = ns.length;
    const pool = WEAK.has(tpl) ? 'weak' : 'strong';
    for (const n of ns) poolOf.set(n.id, pool);
    switch (tpl) {
      case 'combatWeak':
        for (const n of ns) n.type = 'combat';
        break;
      case 'combatWeakOrEvent':
        for (const n of ns) n.type = rng.pct() < 40 ? 'event' : 'combat';
        break;
      case 'shopGuaranteed': {
        const s = rng.int(0, k - 1);
        ns[s].type = 'shop';
        for (const n of ns) if (!n.type) n.type = rng.pick(ceCombatEvent);
        break;
      }
      case 'eliteGuaranteed': {
        const e = rng.int(0, k - 1);
        for (let i = 0; i < k; i++) ns[i].type = i === e ? 'elite' : 'combat';
        break;
      }
      case 'restGuaranteed': {
        const r = rng.int(0, k - 1);
        ns[r].type = 'rest';
        if (extraElite && k >= 2) {
          const rest = ns.filter((_, i) => i !== r);
          rest[rng.int(0, k - 2)].type = 'elite';
        }
        for (const n of ns) if (!n.type) n.type = rng.pick(ceCombatEvent);
        break;
      }
      case 'combatStrongOrEvent':
        for (const n of ns) n.type = rng.pick(ceCombatEvent);
        break;
      case 'shopOrRestOnly': {
        if (k === 1) {
          ns[0].type = 'rest';
          break;
        }
        const a = rng.int(0, k - 1);
        ns[a].type = 'rest';
        const rest = ns.filter((_, i) => i !== a);
        rest[rng.int(0, k - 2)].type = 'shop';
        for (const n of ns) if (!n.type) n.type = rng.pick(restShop);
        break;
      }
      case 'rest':
        for (const n of ns) n.type = 'rest';
        break;
      case 'elite':
        for (const n of ns) n.type = 'elite';
        break;
      default:
        throw err('BAD_ARG', `알 수 없는 템플릿 ${tpl}`);
    }
  }

  // 3. 내용
  const usedElites = new Set(seenElites);
  const usedEvents = new Set(seenEvents);
  const actEvents = content.listEvents({ act }).map((e) => e.id);
  for (const n of nodes) {
    if (n.type === 'event') {
      const cand = actEvents.filter((id) => !usedEvents.has(id));
      if (cand.length) {
        n.event = rng.pick(cand);
        usedEvents.add(n.event);
        continue;
      }
      n.type = 'combat';
    }
    if (n.type === 'combat') {
      n.encounter = [...rng.pick(enc[poolOf.get(n.id)])];
    } else if (n.type === 'elite') {
      const all = enc.elite;
      const fresh = all.filter((ids) => !usedElites.has(ids.join(',')));
      n.encounter = [...rng.pick(fresh.length ? fresh : all)];
      usedElites.add(n.encounter.join(','));
    }
  }

  // 4. 보스
  const bossId = rng.pick(enc.boss);
  bossNode.encounter = [bossId];
  nodes.push(bossNode);

  const start = nodes.filter((n) => n.row === 1).map((n) => n.id);
  return { map: { act, rows, start, bossId, nodes }, rngState: rng.getState() };
}

export function getNode(map, id) {
  const n = map.nodes.find((x) => x.id === id);
  if (!n) throw err('UNKNOWN_ID', `맵에 없는 노드: ${id}`);
  return n;
}

export function reachable(map, fromId) {
  if (fromId == null) return [...map.start];
  return [...getNode(map, fromId).next];
}
