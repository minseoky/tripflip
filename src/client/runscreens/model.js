// 런 화면 순수 계산(K3): 노드 맵 상태·연결선 점·코인 면 요약·필터/정렬·이벤트 조건 문구·유물 대가 분리. DOM 의존 없음.
import { nodeMapLayout } from '../layout.js';
import { josaQ } from '../josa.js';
import { faceOddsPct } from '../../shared/toss.js';
import { costKey } from '../gfx/coinfaces.js';
import { STATUS_INFO } from '../battle/model.js';
import { coinNameText } from '../coinname.js';
import { refOfEffect } from './eventrefs.js';

// ───────── 노드 맵 ─────────
export const NODE_INFO = Object.freeze({
  combat: { label: '전투', icon: 'battle', desc: '이번 막의 적과 싸워요. 이기면 코인 3장 중 1장을 골라요.' },
  elite: { label: '정예', icon: 'elite', desc: '강한 적이에요. 이기면 코인과 유물을 얻어요.' },
  event: { label: '이벤트', icon: 'event', desc: '무슨 일인지는 들어가 봐야 알아요. 이득도 손해도 있어요.' },
  shop: { label: '상점', icon: 'shop', desc: '문어 딜러의 가게. 코인·유물·소모품을 사요.' },
  rest: { label: '휴식', icon: 'rest', desc: '체력 회복 또는 면 강화 중 하나.' },
  boss: { label: '보스', icon: 'boss', desc: '막의 끝. 쓰러뜨리면 다음 막으로.' },
});

/** FX29b: 휴식 「회복」 선택지 상태. 체력이 가득이면 회색(눌러도 안내만) — 강화할 면도 없으면 막다른 길이라 회복(그냥 쉬기)만 열어 둔다. */
export function restHealState(heal, upgradableCount) {
  return { ok: heal > 0 || upgradableCount === 0, line: heal > 0 ? `체력 +${heal}` : '체력이 가득해요', recommendUpgrade: heal <= 0 && upgradableCount > 0 };
}

/** 노드 상태: 'visited' | 'current' | 'available' | 'locked'. reach = 선택 가능한 노드 ID 배열. */
export function nodeState(run, node, reach) {
  if (run.nodeId === node.id) return 'current';
  if (reach.includes(node.id)) return 'available';
  if (run.visitedNodes.includes(node.id)) return 'visited';
  return 'locked';
}

/** 노드 아이콘 에셋 ID. state 'available' 은 기본(채색) 아이콘. */
export function nodeIconId(type, state) {
  const base = `icon_node_${(NODE_INFO[type] || NODE_INFO.combat).icon}`;
  return state === 'visited' || state === 'current' || state === 'locked' ? `${base}_${state}` : base;
}

/** 맵 좌표(layout 기본 + 세로 가운데 정렬 오프셋). 시작 말 위치 `start` 포함. */
export function placeMap(map, { top = 44, bottom = 330 } = {}) {
  const raw = nodeMapLayout(map);
  const ys = Object.values(raw).map((p) => p.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dy = Math.round((top + bottom) / 2 - (minY + maxY) / 2);
  const pos = {};
  for (const [id, p] of Object.entries(raw)) pos[id] = { x: p.x, y: p.y + dy };
  const start = { x: 320, y: Math.min(354, maxY + dy + 24) };
  return { pos, start, dy };
}

/** 간선 목록 [{a, b}] (a = 아래 층 노드 ID, b = 위 층 노드 ID). */
export function edgeList(map) {
  const out = [];
  for (const n of map.nodes) for (const nx of n.next) out.push({ a: n.id, b: nx });
  for (const s of map.start) out.push({ a: null, b: s });
  return out;
}

/** 두 점 사이 점선의 점 좌표(정수). phase 가 늘어나면 점이 a→b 로 흐른다. */
export function lineDots(a, b, phase = 0, gap = 5) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1, Math.round(Math.hypot(dx, dy)));
  const out = [];
  const off = ((phase % gap) + gap) % gap;
  for (let d = off; d < len; d += gap) out.push({ x: Math.round(a.x + (dx * d) / len), y: Math.round(a.y + (dy * d) / len), u: d / len });
  return out;
}

/** 말 이동 곡선: 시작 a, 끝 b, 진행도 u(0~1), 호 높이 hop. */
export function hopPoint(a, b, u, hop = 10) {
  const e = u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2;
  return { x: Math.round(a.x + (b.x - a.x) * e), y: Math.round(a.y + (b.y - a.y) * e - Math.sin(Math.PI * u) * hop) };
}

/**
 * FX29b: 노드 id 에서 보스까지 이어지는 길(그 노드 포함). 반환 { nodes: Set<id>, edges: Set<`a>b`> }.
 * id 가 null 이면 출발점(시작 노드들 전부)에서. 맵은 층마다 갈래가 합쳐지는 그래프라 DFS 로 모은다.
 */
export function routeToBoss(map, id) {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const nodes = new Set();
  const edges = new Set();
  const walk = (cur) => {
    if (nodes.has(cur)) return;
    nodes.add(cur);
    for (const nx of (byId.get(cur) || { next: [] }).next) { edges.add(`${cur}>${nx}`); walk(nx); }
  };
  if (id === null || id === undefined) for (const s of map.start) walk(s);
  else walk(id);
  return { nodes, edges };
}

/**
 * FX29b: 호버·선택한 노드 `focusId` 의 경로 미리보기 = (지금 자리 `fromId` → 그 노드) 구간 + (그 노드 → 보스) 구간.
 * 간선 키는 `${a ?? 'start'}>${b}`(출발 전 시작 간선은 'start'). 지금 자리에서 닿을 수 없는 노드(이미 지나온 층)면 보스까지만.
 */
export function previewRoute(map, fromId, focusId) {
  const down = routeToBoss(map, focusId);
  const nodes = new Set(down.nodes);
  const edges = new Set(down.edges);
  const fromSet = routeToBoss(map, fromId ?? null).nodes; // fromId 의 자손(출발 전이면 시작 노드의 자손)
  if (fromSet.has(focusId)) {
    const canReach = (u) => routeToBoss(map, u).nodes.has(focusId);
    const byId = new Map(map.nodes.map((n) => [n.id, n]));
    for (const u of fromSet) {
      if (!canReach(u)) continue;
      nodes.add(u);
      for (const nx of byId.get(u).next) if (canReach(nx)) edges.add(`${u}>${nx}`);
    }
  }
  if (fromId === null || fromId === undefined) for (const s of map.start) if (nodes.has(s)) edges.add(`start>${s}`); // 출발 전: 시작 간선
  return { nodes, edges };
}

/** 선택 가능한 노드의 한 줄 설명(툴팁·목록). */
export function nodeLines(content, node) {
  const info = NODE_INFO[node.type] || NODE_INFO.combat;
  const lines = [info.label, info.desc];
  if (node.encounter && node.encounter.length) {
    const names = node.encounter.map((id) => { try { return content.getEnemy(id).name; } catch { return id; } });
    lines.push(`상대: ${names.join(', ')}`);
  }
  // FX29b: 이벤트 노드는 들어가기 전까지 이름을 알리지 않는다(물음표) — 이름이 새는 길(툴팁·호버 패널)은 여기 하나뿐이다.
  return lines;
}

/**
 * FX52: 가리키는 노드가 없을 때(터치·키보드·막 소개 직후) 오른쪽 패널에 보일 길별 한 줄 요약.
 * 예전엔 첫 번째 길의 상대만 '예시'로 보여 줘서, 다른 길을 누르면 예고와 다른 적이 나온 것처럼 보였다.
 * 항목: { id, label, opponent(없으면 null) } — 선택 가능한 노드 순서 그대로.
 */
export function reachPreview(content, nodes) {
  return nodes.map((n) => {
    const opp = nodeLines(content, n).find((l) => l.startsWith('상대: '));
    return { id: n.id, label: (NODE_INFO[n.type] || NODE_INFO.combat).label, opponent: opp ? opp.slice(4) : null };
  });
}

// ───────── 코인 ─────────
const SUMMARY_SHEET = { damage: 'fx_num_dmg', block: 'fx_num_block', heal: 'fx_num_heal', luck: 'fx_num_luck' };

/** 코인 한 면의 요약 숫자: { kind, n, sheet } 또는 null(숫자 효과 없음). 한 면에 같은 종류가 여러 개면 합산. */
export function faceSummary(view, face) {
  const fv = view.faces[face];
  if (!fv) return null;
  const ops = [...(fv.payout || []), ...(fv.instant || [])];
  for (const kind of ['damage', 'block', 'heal', 'luck']) {
    const hits = ops.filter((o) => o.op === kind && Number.isFinite(o.n));
    if (hits.length) return { kind, n: hits.reduce((s, o) => s + o.n * (o.times || 1), 0), sheet: SUMMARY_SHEET[kind] };
  }
  return null;
}

export const RARITY_ORDER = Object.freeze({ basic: 0, common: 1, uncommon: 2, rare: 3, curse: 4 });
export const SORT_MODES = Object.freeze([['order', '획득순'], ['rarity', '희귀도'], ['cost', '모조'], ['name', '이름']]);
/** 정렬 이름: Rules v2 에는 모조가 없어 「열기」(두 면 열기 합)로 부른다. */
export const sortLabel = (mode, v2 = false) => (v2 && mode === 'cost' ? '열기' : SORT_MODES.find((s) => s[0] === mode)[1]);

/** 카드 목록 → 보기 목록. cards = CoinInst[](또는 id 가 있는 객체). 반환 [{card, view, idx}] */
export function cardEntries(content, cards) {
  return cards.map((card, idx) => ({ card, idx, view: content.coinView(card) }));
}

/** 저주 타이밍 필터(CURSE_V2 §7): 도감·주머니 목록의 「타이밍」 버튼이 순서대로 돈다. */
export const TIMING_FILTERS = Object.freeze([['all', '타이밍: 전체'], ['firstToss', '타이밍: 첫 토스 뒤'], ['cashoutEnd', '타이밍: 정산 끝'], ['onBust', '타이밍: 터질 때'], ['endTurnHeld', '타이밍: 손에 남으면']]);

export function filterEntries(entries, { rarity = 'all', tag = 'all', upgraded = false, timing = 'all' } = {}) {
  return entries.filter((e) => (rarity === 'all' || e.view.rarity === rarity)
    && (timing === 'all' || e.view.curse?.timing === timing)
    && (tag === 'all' || (e.view.tags || []).includes(tag))
    && (!upgraded || e.card.up?.H === 1 || e.card.up?.T === 1 || e.card.merged));
}

export function sortEntries(entries, mode = 'order') {
  const list = [...entries];
  const by = {
    order: (a, b) => a.idx - b.idx,
    rarity: (a, b) => RARITY_ORDER[a.view.rarity] - RARITY_ORDER[b.view.rarity] || a.idx - b.idx,
    cost: (a, b) => costKey(a.view) - costKey(b.view) || a.idx - b.idx,
    name: (a, b) => (a.view.name < b.view.name ? -1 : a.view.name > b.view.name ? 1 : a.idx - b.idx),
  }[mode] || ((a, b) => a.idx - b.idx);
  return list.sort(by);
}

/** 항목에 나타난 태그 목록(정렬·중복 없음). */
export function tagsOf(entries) {
  return [...new Set(entries.flatMap((e) => e.view.tags || []))].sort();
}

/** 가로 n 칸 격자로 자른 행 배열. */
export function chunkRows(list, cols) {
  const rows = [];
  for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols));
  return rows;
}

/** 강화 미리보기: 그 면을 강화했을 때의 CoinView 와 텍스트 변화. */
export function upgradePreview(content, card, face) {
  const before = content.coinView(card);
  const after = content.coinView({ ...card, up: { ...card.up, [face]: 1 } });
  return { before, after, from: before.faces[face]?.text || '', to: after.faces[face]?.text || '' };
}

/** 합성 미리보기: 두 코인 합성 결과 CoinView(능력치 보너스는 toss.js 가 더하므로 표시 문구만). */
export function mergePreview(content, card) {
  return content.coinView({ ...card, up: { H: 1, T: 1 }, merged: true });
}

const firstInt = (s) => { const m = /\d+/.exec(String(s || '')); return m ? Number(m[0]) : null; };

/**
 * 합성 미리보기 요약(HW-09): 결과 코인 이름·확률·면별 전/후 수치·장수 변화, 수치 합이 줄면 경고.
 * 반환 { name, odds:'앞 55% · 뒤 43% · 가장자리 5%', faces:['앞: 피해 6 ▸ 9', ...], count:'코인 2장 → 1장', warn:string|null }
 */
export function mergeSummary(content, card) {
  const K = content.constants;
  const before = content.coinView({ ...card, up: { H: 0, T: 0 }, merged: false });
  const after = mergePreview(content, card);
  const pH = Math.min(100, (before.heads ?? 50) + (K.MERGED_HEADS ?? 5));
  const pE = Math.min(K.EDGE_MAX ?? 50, (before.edge ?? K.EDGE_BASE ?? 2) + (K.MERGED_EDGE ?? 3));
  const o = faceOddsPct(pH, pE);
  const faces = [];
  let sumBefore = 0;
  let sumAfter = 0;
  for (const f of ['H', 'T']) {
    const a = before.faces[f] ? before.faces[f].text : '';
    const b = after.faces[f] ? after.faces[f].text : '';
    faces.push(`${f === 'H' ? '앞' : '뒤'}: ${a} ▸ ${b}`);
    sumBefore += (firstInt(a) || 0) * 2;
    sumAfter += firstInt(b) || 0;
  }
  const warn = sumAfter < sumBefore ? `수치 합 ${sumBefore} → ${sumAfter}: 대신 주머니가 얇아져요` : null;
  return { name: coinNameText(after), odds: `앞 ${o.H}% · 뒤 ${o.T}% · 잭팟 ${o.E}%`, faces, count: '코인 2장 → 1장', warn };
}

// ───────── 유물 ─────────
/** 괄호 밖의 쉼표·마침표(뒤에 공백)로 조각을 나눈다. */
function splitClauses(text) {
  const out = [];
  let depth = 0;
  let cur = '';
  const s = String(text || '').trim();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === ',' || (ch === '.' && (i === s.length - 1 || /\s/.test(s[i + 1]))))) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// 숫자가 줄어드는 것이 이득인 조각("적 공격 피해 −2")과 부호 없이도 손해인 조각("체력 2 잃음", "가격 +20%").
const GOOD_MINUS = /(받는 )?(적 )?공격 피해\s*[−-]/;
const BAD_WORDS = /잃|자해|가격\s*\+|비싸/;

/** 유물 설명을 이득/대가로 나눈다. '−'(U+2212 또는 '-') 가 붙은 수치 조각 = 대가(피해 감소 제외), 손해 표현도 대가. */
export function splitRelicText(text) {
  const gain = [];
  const cost = [];
  for (const p of splitClauses(text)) {
    const bad = (/[−-]\s*\d/.test(p) && !GOOD_MINUS.test(p)) || BAD_WORDS.test(p);
    (bad ? cost : gain).push(p);
  }
  return { gain, cost };
}

// ───────── 이벤트 ─────────
const VAR_LABEL = { gold: '칩', hp: '체력', maxHp: '최대 체력', pouchSize: '주머니 코인', act: '막', dose: 'Trip Depth', relicCount: '유물', pairs: '합성 가능한 쌍', curses: '저주 코인', curseRelics: '저주 유물' };
const OP_LABEL = { '>=': '이상', '>': '초과', '<=': '이하', '<': '미만', '==': '', '!=': '아님' };

/** require 조건 → "칩 20 이상 필요(지금 12)". 복합 조건은 조각을 이어 붙인다. */
export function requireText(req, content, getVar = () => null) {
  if (!req) return '';
  if (req.all) return req.all.map((c) => requireText(c, content, getVar)).join(' · ');
  if (req.any) return req.any.map((c) => requireText(c, content, getVar)).join(' 또는 ');
  if (req.not) return `${requireText(req.not, content, getVar)} 아닐 때`;
  const v = req.var;
  if (typeof v === 'string' && v.startsWith('hasRelic:')) {
    let name = v.slice(9);
    try { name = content.getRelic(name).name; } catch { /* 모르는 유물 */ }
    return req.value ? `유물 「${name}」 필요` : `이미 ${josaQ(name, '을/를')} 가지고 있어요`;
  }
  if (typeof v === 'string' && v.startsWith('hasFlag:')) return req.value ? '특별한 조건 필요' : '이미 겪은 일이에요';
  const label = VAR_LABEL[v] || v;
  const cur = getVar(v);
  const now = cur === null || cur === undefined ? '' : `(지금 ${cur})`;
  return `${label} ${req.value} ${OP_LABEL[req.op] ?? req.op} 필요${now}`.replace(/\s+/g, ' ');
}

/** 토스 연출용 가짜 toss 이벤트(`event.toss` = {p, r, face}). */
export function eventTossEvent(toss) {
  return { t: 'toss', face: toss.face, hit: null, miss: false, called: null, streakAt: 0, tableIndex: 0, tripAfter: 0, bustRisk: false };
}

const FLAG_TEXT = { boss_revealed: '보스 정체 확인', skip_final_elite: '마지막 정예 생략' };
const MOD_TEXT = {
  luckBase: ['행운', ''], drawPerTurn: ['턴마다 뽑는 코인', '장'], startForesight: ['전투 시작 예지', ''],
  startSpikes: ['전투 시작 가시', ''], tripSafe: ['트립 안전선', ''],
  headsBonus: ['앞면 확률', '%'],
};
const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;
/** 능력 수정자(`modifierAdded`) → 무엇이 어떻게 바뀌었는지 칩. 모르는 키는 일반 문구. multBonus 는 1/100 단위(20 = ×0.2). */
function modifierChip(e) {
  // safeHeat: +n = 터질 확률이 열기 n칸 낮아짐(안전 열기 증가), −n = 높아짐
  if (e.key === 'safeHeat' && Number.isFinite(e.n)) return { text: `터질 확률 열기 ${Math.abs(e.n)}칸 ${e.n >= 0 ? '낮아짐' : '높아짐'}`, tone: e.n >= 0 ? 'good' : 'bad' };
  if (e.key === 'multBonus' && Number.isFinite(e.n)) return { text: `정산 배수 ${signed(e.n / 100)}`, tone: e.n >= 0 ? 'good' : 'bad' };
  const m = MOD_TEXT[e.key];
  if (!m || !Number.isFinite(e.n)) return { text: '능력 변화', tone: 'info' };
  return { text: `${m[0]} ${signed(e.n)}${m[1]}`, tone: e.n >= 0 ? 'good' : 'bad' };
}
const relicIsCurse = (content, id) => { try { return content.getRelic(id).rarity === 'curse'; } catch { return false; } };
/** 상점 구입 이벤트 → 「이름」(서비스는 문구). */
function purchasedName(e, content) {
  const get = { dealer: (i) => content.getCoin(i), coin: (i) => content.getCoin(i), relic: (i) => content.getRelic(i), item: (i) => content.getItem(i) }[e.kind];
  if (get) { let n = e.id; try { n = get(e.id).name; } catch { /* 모르는 id */ } return `「${n}」`; }
  if (e.kind === 'remove' && e.relic) { try { return `저주 유물 「${content.getRelic(e.id).name}」`; } catch { return '저주 유물'; } }
  return { remove: '코인 제거', upgrade: '코인 강화', merge: '코인 합성', reforge: '면 리포지' }[e.kind] || '상품';
}

/** 런 이벤트 목록 → 결과 요약 문구 배열(이벤트 결과 화면). */
export function summarizeEvents(events, content, pouch = null) {
  const out = [];
  const nameOf = (get, id) => { try { return get(id).name; } catch { return id; } };
  // FX35: 주머니를 주면 코인 칩 이름에 강화(+/++)·합성(◆)을 붙인다(없으면 기본 이름).
  const coinName = (id, inst) => { const card = pouch && inst ? pouch.cards.find((c) => c.inst === inst) : null; if (card) { try { return coinNameText(content.coinView(card)); } catch { /* 기본 이름 */ } } return nameOf((i) => content.getCoin(i), id); };
  for (const e of events) {
    switch (e.t) {
      case 'gold': out.push({ text: `칩 ${e.delta >= 0 ? '+' : ''}${e.delta}`, tone: e.delta >= 0 ? 'good' : 'bad' }); break;
      case 'hp': out.push({ text: `${e.max ? '최대 체력' : '체력'} ${e.delta >= 0 ? '+' : ''}${e.delta}`, tone: e.delta >= 0 ? 'good' : 'bad' }); break;
      case 'relicGained': { const cur = relicIsCurse(content, e.id); out.push({ text: `${cur ? '저주 ' : ''}유물 「${nameOf((i) => content.getRelic(i), e.id)}」`, tone: cur ? 'bad' : 'good', ref: { kind: 'relic', id: e.id } }); break; }
      case 'relicLost': out.push({ text: `유물 「${nameOf((i) => content.getRelic(i), e.id)}」 잃음`, tone: 'bad' }); break;
      case 'coinAdded': { const cur = e.id.startsWith('CUR_'); out.push({ text: `${cur ? '저주 ' : ''}코인 「${coinName(e.id, e.inst)}」`, tone: cur ? 'bad' : 'good', coin: { id: e.id, inst: e.inst } }); break; }
      case 'coinRemoved': out.push({ text: `코인 「${nameOf((i) => content.getCoin(i), e.id)}」 제거`, tone: 'info' }); break;
      case 'coinUpgraded': out.push({ text: `「${coinName(e.id, e.inst)}」 ${e.face === 'H' ? '앞면' : '뒷면'} 강화`, tone: 'good', coin: { id: e.id, inst: e.inst, face: e.face } }); break;
      case 'coinMerged': out.push({ text: `「${coinName(e.id, e.inst)}」 합성`, tone: 'good', coin: { id: e.id, inst: e.inst } }); break;
      case 'coinTransformed': out.push({ text: `「${nameOf((i) => content.getCoin(i), e.from)}」 → 「${coinName(e.to, e.inst)}」`, tone: 'info', coin: { id: e.to, inst: e.inst } }); break;
      case 'itemGained': out.push({ text: `소모품 「${nameOf((i) => content.getItem(i), e.id)}」`, tone: 'good', ref: { kind: 'item', id: e.id } }); break;
      case 'modifierAdded': out.push(modifierChip(e)); break;
      case 'foresightQueued': out.push({ text: `다음 전투 예지 +${e.n}`, tone: 'good' }); break;
      case 'nextCombatStatus': out.push({ text: `다음 전투 「${STATUS_INFO[e.status] ? STATUS_INFO[e.status].name : e.status}」 ${e.n >= 0 ? '+' : ''}${e.n}`, tone: STATUS_INFO[e.status] && STATUS_INFO[e.status].kind === 'buff' ? 'good' : 'bad' }); break;
      case 'combatQueued': out.push({ text: '전투 시작', tone: 'bad' }); break;
      case 'flagSet': out.push({ text: FLAG_TEXT[e.flag] || '기록됨', tone: 'info' }); break;
      case 'coinSwapped': out.push({ text: '앞면↔뒷면 교환', tone: 'info' }); break;
      case 'itemDiscarded': out.push({ text: `소모품 「${nameOf((i) => content.getItem(i), e.id)}」 버림`, tone: 'info' }); break;
      case 'shopOpened':
        out.push({ text: '시장 열림', tone: 'info' });
        if (e.shop && e.shop.discountPct > 0) out.push({ text: `모든 상품 ${e.shop.discountPct}% 할인`, tone: 'good' });
        if (e.shop && e.shop.single) out.push({ text: '하나만 구입', tone: 'info' });
        break;
      case 'purchased':
        if (e.kind === 'dealer') out.push({ text: `저주 ${purchasedName(e, content)} 받음`, tone: 'bad' });
        else out.push({ text: `${purchasedName(e, content)} ${e.relic ? '해제' : '구입'} −${e.price} 칩`, tone: 'info' });
        break;
      default: break;
    }
  }
  return out;
}


const REL_KIND = { common: '일반', uncommon: '고급', rare: '희귀', boss: '보스', curse: '저주' };
/** UIQ7: 이벤트 선택지 정의의 effects → 결과 칩과 같은 말의 미리보기 칩(실제 결과 칩 `summarizeEvents` 와 어휘를 맞춘다). 모르는 op 는 건너뛴다. */
export function previewEffects(effects, content) {
  const out = [];
  const nameOf = (get, id) => { try { return get(id).name; } catch { return id; } };
  for (const e of effects || []) {
    const before = out.length;
    switch (e.op) {
      case 'gold': out.push({ text: `칩 ${e.n >= 0 ? '+' : ''}${e.n}`, tone: e.n >= 0 ? 'good' : 'bad' }); break;
      case 'loseHp': out.push({ text: `체력 -${e.n}`, tone: 'bad' }); break;
      case 'heal': out.push({ text: `체력 +${e.n}`, tone: 'good' }); break;
      case 'maxHp': out.push({ text: `최대 체력 ${e.n >= 0 ? '+' : ''}${e.n}`, tone: e.n >= 0 ? 'good' : 'bad' }); break;
      case 'relic': {
        if (e.id) { const cur = relicIsCurse(content, e.id); out.push({ text: `${cur ? '저주 ' : ''}유물 「${nameOf((i) => content.getRelic(i), e.id)}」`, tone: cur ? 'bad' : 'good' }); break; }
        out.push({ text: `${REL_KIND[e.kind] ? `${REL_KIND[e.kind]} ` : ''}유물`, tone: 'good' });
        break;
      }
      case 'addCoin': { const cur = String(e.coin).startsWith('CUR_'); out.push({ text: `${cur ? '저주 ' : ''}코인 「${nameOf((i) => content.getCoin(i), e.coin)}」${e.n > 1 ? ` ×${e.n}` : ''}`, tone: cur ? 'bad' : 'good' }); break; }
      case 'removeCoin': out.push({ text: `코인 제거 ${e.n ?? 1}`, tone: 'info' }); break;
      case 'coinChoice': out.push({ text: `${REL_KIND[e.rarity] ? `${REL_KIND[e.rarity]} ` : ''}코인 고르기`, tone: 'good' }); break;
      case 'upgradeFace': out.push({ text: '코인 면 강화', tone: 'good' }); break;
      case 'swapFaces': out.push({ text: '앞면↔뒷면 교환', tone: 'info' }); break;
      case 'mergeCoin': out.push({ text: '코인 합성', tone: 'good' }); break;
      case 'transformCoin': out.push({ text: '코인 변환', tone: 'info' }); break;
      case 'item': out.push({ text: '소모품', tone: 'good' }); break;
      case 'combat': out.push({ text: '전투 시작', tone: 'bad' }); break;
      case 'loseRelic': out.push({ text: '유물 잃음', tone: 'bad' }); break;
      case 'nextCombat': out.push({ text: `다음 전투 「${STATUS_INFO[e.status] ? STATUS_INFO[e.status].name : e.status}」 ${e.n >= 0 ? '+' : ''}${e.n}`, tone: STATUS_INFO[e.status] && STATUS_INFO[e.status].kind === 'buff' ? 'good' : 'bad' }); break;
      case 'modifier': out.push(modifierChip({ key: e.key, n: e.n })); break;
      case 'shop': out.push({ text: '시장 열림', tone: 'info' }); if (e.discountPct > 0) out.push({ text: `모든 상품 ${e.discountPct}% 할인`, tone: 'good' }); break;
      default: break;
    }
    const ref = out.length > before ? refOfEffect(e) : null; // FX56: 참조가 있는 칩은 가리키면 카드
    if (ref) out[out.length - 1].ref = ref;
  }
  return out;
}

/** 선택지 하나의 미리보기: { sure: 항상 일어나는 칩, chance: { p(%), win 칩, lose 칩 } | null }. */
export function choicePreview(def, content) {
  const ch = def && def.chance ? { p: Math.round(def.chance.p * 100), win: previewEffects(def.chance.effects, content), lose: previewEffects(def.chance.else, content) } : null;
  return { sure: previewEffects(def && def.effects, content), chance: ch };
}

/**
 * 합성 후 남은 코인의 inst. 엔진은 주머니에서 **앞 순서** 코인을 남기고 뒤 순서를 제거하므로(a/b 인자 순서와 무관),
 * `coinMerged` 이벤트의 inst 가 정본이다. 이벤트가 없으면 a·b 중 주머니에 남아 있는 쪽, 그것도 없으면 null.
 */
export function mergedKeepInst(events, pouchCards, a, b) {
  const ev = (events || []).find((e) => e && e.t === 'coinMerged');
  if (ev && (pouchCards || []).some((c) => c.inst === ev.inst)) return ev.inst;
  const has = (i) => (pouchCards || []).some((c) => c.inst === i);
  if (has(a)) return a;
  if (has(b)) return b;
  return null;
}

// ───────── 보상·상점 저주 묶음(D3) ─────────
/** 보상 코인 후보(문자열 | {curse, upgrades}) → 선택기 항목. 묶음이면 bundle 에 면 강화 횟수. */
export function rewardCoinEntry(c, mark = false) {
  if (c && typeof c === 'object') return { kind: 'coin', id: c.curse, bundle: { upgrades: c.upgrades ?? 1 } };
  return mark ? { kind: 'coin', id: c, mark: true } : { kind: 'coin', id: c };
}
export const rewardCoinId = (c) => (c && typeof c === 'object' ? c.curse : c);

/** 보상 유물 후보 + 보스 「저주 유물 해제」 선택지 → 선택기 항목. 묶음({relic, coinChoice})은 tag 로 알린다. */
export function rewardRelicEntries(rw) {
  const out = (rw.relics ?? []).map((r) => (r && typeof r === 'object'
    ? { kind: 'relic', id: r.relic, bundle: { coinChoice: r.coinChoice ?? 'rare' }, tag: '+ 희귀 코인 1택' }
    : { kind: 'relic', id: r }));
  // 해제 선택지는 한 줄만(자리 절약): 여러 개면 고르는 창이 뜬다.
  const rel = rw.release ?? [];
  if (rel.length) out.push({ kind: 'relic', id: rel[0], release: true, releaseIds: [...rel], tag: rel.length > 1 ? `유물 대신 해제 · ${rel.length}개 중` : '유물 대신 해제' });
  return out;
}

/** 묶음 카드 아래 한 줄(위험 고지). */
export const COIN_BUNDLE_LINE = '면 강화 1회와 함께 저주 코인이 쌓여요';
export const RELIC_BUNDLE_LINE = '저주 유물이 같이 붙어요';

/** 상점 「코인 제거」: 일반 코인은 removeCost, 저주 코인은 고정 가격. gold 가 일반 가격에 모자라도 저주 코인은 대상이 된다. */
export function removeTargets(shop, cards, gold, isCurse) {
  const curseCost = shop.removeCurseCost;
  const out = [];
  for (const c of cards) {
    const price = isCurse(c) ? curseCost : shop.removeCost;
    if (price <= gold) out.push({ inst: c.inst, price });
  }
  return out;
}

/** 저주 코인이 흘러드는 입구 유물(뒷골목 명함·검은 봉투·홀린 나침반·전당표): 수정자 하나라도 켜져 있으면 true. 저주 빌드 아닌 덱엔 함정이라 칩으로 알린다. */
export const curseInflow = (def) => !!def && !!def.modifiers && ['curseShopSlot', 'curseRewardOffer', 'curseEvents', 'curseRelicOffer'].some((k) => def.modifiers[k]);
