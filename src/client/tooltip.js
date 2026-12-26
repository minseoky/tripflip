// 키워드 툴팁: 패널 레이아웃(순수)·배치(순수)·호버/길게 누르기 상태머신(순수)·그리기.
// 좌표는 640×360 논리 좌표. 최상위에서 DOM 접근 없음(Node 테스트가 import 한다).
import { drawText, measureText, wrapText, C } from './text.js';
import { cardIconRects, cardIconAt } from './cardview.js';

export const HOLD_MS = 350; // 터치 길게 누르기(툴팁)
const SLOP = 6; // 이만큼 움직이면 드래그
export const PANEL = Object.freeze({ maxW: 190, pad: 5, gap: 6, margin: 4, iconW: 14, max: 5, lh: 10, nameH: 11, blockGap: 4 });
const SCREEN = Object.freeze({ w: 640, h: 360 });
const TURN_STATUSES = new Set(['weak', 'vulnerable', 'frail', 'busted']);
const INTENT_TITLE = Object.freeze({ attack: '공격', defend: '방어', buff: '강화', debuff: '약화', summon: '소환', stun: '기절', unknown: '알 수 없음' });

// ───────── 패널 레이아웃(순수) ─────────
const panelCache = new Map();

/**
 * 키워드 패널 레이아웃(maxH 를 넘으면 short 한 줄 요약으로 다시 짠다). entries = 사전 항목 배열(최대 PANEL.max 개만 쓴다).
 * heading = { icon?, title, sub?, text } 이면 맨 위에 제목·본문 상자를 붙인다(상태·의도·유물 설명).
 * 반환 { w, h, blocks:[{id,name,icon,lines,y}], heading? } 또는 null. 같은 입력이면 같은 객체(캐시).
 */
export function buildPanel(entries, { compact = false, heading = null, tags = null, maxWidth = PANEL.maxW, maxH = SCREEN.h - PANEL.margin * 2 } = {}) {
  const list = (entries || []).slice(0, PANEL.max);
  const tagList = tags && tags.length ? tags : null;
  if (!list.length && !heading && !tagList) return null;
  const key = `${compact ? 1 : 0}|${maxWidth}|${maxH}|${heading ? `${heading.icon || ''}~${heading.title}~${heading.sub || ''}~${heading.text || ''}` : ''}|${tagList ? tagList.map((k) => k.id).join('+') : ''}|${list.map((k) => k.id).join(',')}`;
  const hit = panelCache.get(key);
  if (hit) return hit;
  const textX = PANEL.pad + PANEL.iconW;
  const textW = maxWidth - PANEL.pad - textX;
  let y = PANEL.pad;
  let widest = 0;
  let head = null;
  let tagRow = null;
  if (tagList) {
    tagRow = layoutTagRow(tagList, maxWidth - PANEL.pad * 2);
    tagRow.y = y;
    y += tagRow.h + PANEL.blockGap + 2;
    widest = Math.max(widest, tagRow.w + PANEL.pad * 2);
  }
  if (heading) {
    const lines = heading.text ? wrapText(heading.text, maxWidth - PANEL.pad * 2, 'sm') : [];
    const titleW = measureText(heading.title, 'md') + (heading.sub ? measureText(heading.sub, 'sm') + 6 : 0) + (heading.icon ? PANEL.iconW : 0);
    head = { icon: heading.icon, title: heading.title, sub: heading.sub || '', lines, y, titleH: 13 };
    y += 13 + lines.length * PANEL.lh + (list.length ? PANEL.blockGap + 2 : 0);
    widest = Math.max(widest, titleW + PANEL.pad * 2, ...lines.map((l) => measureText(l, 'sm') + PANEL.pad * 2));
  }
  const blocks = [];
  for (const k of list) {
    const lines = wrapText(compact ? k.short : k.long, textW, 'sm');
    blocks.push({ id: k.id, name: k.name, icon: k.icon, lines, y });
    y += PANEL.nameH + lines.length * PANEL.lh + PANEL.blockGap;
    widest = Math.max(widest, textX + Math.max(measureText(k.name, 'sm'), ...lines.map((l) => measureText(l, 'sm'))) + PANEL.pad);
  }
  const out = { w: Math.min(maxWidth, Math.max(110, Math.ceil(widest))), h: y - (list.length ? PANEL.blockGap : 0) + PANEL.pad, blocks, heading: head, tagRow, compact };
  // 화면보다 길면 한 줄 요약(short)으로 다시 짠다
  if (out.h > maxH && !compact) return buildPanel(entries, { compact: true, heading, tags, maxWidth, maxH });
  if (panelCache.size > 300) panelCache.clear();
  panelCache.set(key, out);
  return out;
}

// ───────── 태그 줄(순수) ─────────
/** "태그: [아이콘] 이름 [아이콘] 이름 …" 줄 배치. 폭을 넘으면 다음 줄로. 반환 { w, h, label, items:[{id,name,icon,x,row}] }. */
export function layoutTagRow(tags, maxW) {
  const label = '태그:';
  const labelW = measureText(label, 'sm') + 4;
  const items = [];
  let x = labelW;
  let row = 0;
  let w = 0;
  for (const t of tags) {
    const iw = PANEL.iconW - 2 + measureText(t.name, 'sm') + 8;
    if (x + iw > maxW && x > (row === 0 ? labelW : 0)) { x = 0; row++; }
    items.push({ id: t.id, name: t.name, icon: t.icon, x, row });
    x += iw;
    w = Math.max(w, x - 8);
  }
  return { w: Math.max(w, labelW), h: (row + 1) * 13 - 1, label, items };
}

// ───────── 배치(순수) ─────────
/**
 * 패널(size)을 앵커 옆에 놓는다. 앵커와 겹치지 않고 화면 안(margin)에 들어오는 쪽을 고른다.
 * prefer: 'right'(기본) | 'above'(터치 — 손가락 위). 반환 { x, y, side }.
 */
export function placePanel(size, anchor, { screen = SCREEN, margin = PANEL.margin, gap = PANEL.gap, prefer = 'right' } = {}) {
  const clampX = (x) => Math.max(margin, Math.min(screen.w - margin - size.w, x));
  const clampY = (y) => Math.max(margin, Math.min(screen.h - margin - size.h, y));
  const cand = {
    right: () => ({ x: anchor.x + anchor.w + gap, y: clampY(anchor.y), fits: anchor.x + anchor.w + gap + size.w <= screen.w - margin, side: 'right' }),
    left: () => ({ x: anchor.x - gap - size.w, y: clampY(anchor.y), fits: anchor.x - gap - size.w >= margin, side: 'left' }),
    below: () => ({ x: clampX(anchor.x + (anchor.w - size.w) / 2), y: anchor.y + anchor.h + gap, fits: anchor.y + anchor.h + gap + size.h <= screen.h - margin, side: 'below' }),
    above: () => ({ x: clampX(anchor.x + (anchor.w - size.w) / 2), y: anchor.y - gap - size.h, fits: anchor.y - gap - size.h >= margin, side: 'above' }),
  };
  const order = prefer === 'above' ? ['above', 'right', 'left', 'below'] : ['right', 'left', 'below', 'above'];
  for (const s of order) {
    const c = cand[s]();
    if (c.fits) return { x: Math.round(c.x), y: Math.round(c.y), side: c.side };
  }
  // 어디에도 안 들어가면(앵커가 아주 크다) 화면 안에 클램프한 아래쪽
  const c = cand.below();
  return { x: Math.round(clampX(c.x)), y: Math.round(clampY(c.y)), side: 'below' };
}

// ───────── 호버/길게 누르기 상태머신(순수) ─────────
/**
 * 마우스: 대상(key) 위에 hoverMs 머물면 활성(mode 'hover'). 터치: 대상을 누른 채 holdMs(350) 가만히 있으면 활성(mode 'hold'),
 * 슬롭(6px) 이상 움직이면 드래그(dragging) — 손을 뗄 때까지 툴팁 없음. 손을 떼면 닫힌다. 시간은 update(dtMs) 로만 흐른다.
 */
export function createHoldMachine({ hoverMs = 120, holdMs = HOLD_MS, slop = SLOP } = {}) {
  const s = { key: null, active: false, mode: null, dragging: false, pressed: false, touch: false, t: 0, sx: 0, sy: 0, x: 0, y: 0 };
  const reset = () => { s.key = null; s.active = false; s.mode = null; s.dragging = false; s.pressed = false; s.touch = false; s.t = 0; };
  const isTouch = (type) => !!type && type !== 'mouse';
  const api = {
    down(x, y, key, type = 'mouse') {
      s.x = x; s.y = y;
      if (!isTouch(type)) { if (key !== s.key) { s.key = key; s.t = 0; s.active = false; s.mode = null; } return; }
      reset();
      s.pressed = true; s.touch = true; s.key = key; s.sx = x; s.sy = y;
    },
    move(x, y, key, type = 'mouse') {
      s.x = x; s.y = y;
      if (isTouch(type) || s.touch) {
        if (!s.pressed) return;
        if (!s.dragging && Math.hypot(x - s.sx, y - s.sy) > slop) { s.dragging = true; s.active = false; s.mode = null; return; }
        if (!s.dragging && !s.active) s.key = key;
        return;
      }
      if (key !== s.key) { s.key = key; s.t = 0; s.active = false; s.mode = null; }
      if (key && hoverMs <= 0) { s.active = true; s.mode = 'hover'; }
    },
    up() { if (s.touch) reset(); },
    cancel: reset,
    update(dtMs) {
      s.t += dtMs;
      if (s.active || !s.key || s.dragging) return;
      if (s.touch) { if (s.pressed && s.t >= holdMs) { s.active = true; s.mode = 'hold'; } } else if (s.t >= hoverMs) { s.active = true; s.mode = 'hover'; }
    },
    state: () => ({ key: s.key, active: s.active, mode: s.mode, dragging: s.dragging, x: s.x, y: s.y, touch: s.touch }),
  };
  return api;
}

// ───────── 설명 내용(순수) ─────────
const fmtVal = (v) => (v < 0 ? `−${-v}` : String(v));

/** 상태 아이콘 툴팁: 이름 + 남은 턴/수치 + 사전 long. */
export function statusTip(kw, key, value) {
  const e = kw && kw.get ? kw.get(key) : null;
  return {
    title: e ? e.name : key,
    sub: TURN_STATUSES.has(key) ? `남은 턴 ${value}` : `수치 ${fmtVal(value)}`,
    text: e ? e.long : '',
    icon: (e && e.icon) || `icon_status_${String(key).toLowerCase()}`,
    selfId: key,
  };
}

/** 의도 툴팁: "공격 12" + 행동 이름·피해 줄 + 사전 long. it = describeIntent 결과. */
export function intentTip(kw, it) {
  const kind = String(it.icon || 'unknown').replace(/^icon_intent_/, '');
  const e = kw && kw.get ? kw.get(`intent_${kind}`) : null;
  const sec = it.secondary ? String(it.secondary).replace(/^icon_intent_/, '') : null;
  const se = sec && kw && kw.get ? kw.get(`intent_${sec}`) : null;
  const title = kind === 'attack' && it.label ? `${INTENT_TITLE.attack} ${it.label}` : INTENT_TITLE[kind] || '알 수 없음';
  const parts = [...(it.tooltip || [])];
  if (e) parts.push(e.long);
  if (se) parts.push(`또한 ${se.short}.`);
  return { title, sub: '', text: parts.join('\n'), icon: `icon_intent_${kind}`, selfId: `intent_${kind}`, kwText: '' };
}

/** 유물 툴팁: 이름 + 설명, 설명 속 키워드는 패널로. */
export function relicTip(relic) {
  return { title: relic.name, sub: '', text: relic.text || '', kwText: relic.text || '', icon: relic.art };
}

/** 카드 키워드(사전 항목, 우선순위 정렬, 최대 5). 강화 카드는 강화 본문 기준. */
export function cardKeywords(kw, def, upgraded) {
  if (!kw || !def) return [];
  const text = upgraded && def.upgrade && def.upgrade.text ? def.upgrade.text : def.text || '';
  return kw.find(text, PANEL.max);
}

// ───────── 그리기 ─────────
function drawBox(g, x, y, w, h) {
  g.fillStyle = 'rgba(11,10,26,0.97)';
  g.fillRect(x, y, w, h);
  g.fillStyle = C.sea;
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
}

function drawIconAt(g, ctx, id, x, y) {
  if (!id || !ctx.renderer || ctx.assets.status(id) !== 'loaded') return;
  ctx.renderer.drawIcon(g, id, x, y, { box: { w: 12, h: 12 } });
}

export function drawPanelLayout(g, ctx, p, x, y) {
  drawBox(g, x, y, p.w, p.h);
  if (p.tagRow) {
    const r = p.tagRow;
    drawText(g, r.label, x + PANEL.pad, y + r.y + 1, { font: 'sm', color: C.fog });
    for (const it of r.items) {
      const ix = x + PANEL.pad + it.x;
      const iy = y + r.y + it.row * 13;
      drawIconAt(g, ctx, it.icon, ix, iy);
      drawText(g, it.name, ix + PANEL.iconW - 2, iy + 1, { font: 'sm', color: C.gold });
    }
    g.fillStyle = C.navy;
    g.fillRect(x + PANEL.pad, y + r.y + r.h + 2, p.w - PANEL.pad * 2, 1);
  }
  if (p.heading) {
    const h = p.heading;
    let tx = x + PANEL.pad;
    if (h.icon) { drawIconAt(g, ctx, h.icon, tx, y + h.y); tx += PANEL.iconW; }
    drawText(g, h.title, tx, y + h.y, { font: 'md', color: C.gold });
    if (h.sub) drawText(g, h.sub, tx + measureText(h.title, 'md') + 6, y + h.y + 1, { font: 'sm', color: C.cyan });
    if (h.lines.length) drawText(g, h.lines.join('\n'), x + PANEL.pad, y + h.y + h.titleH, { font: 'sm', color: C.paper, lineHeight: PANEL.lh });
    if (p.blocks.length) { g.fillStyle = C.navy; g.fillRect(x + PANEL.pad, y + p.blocks[0].y - 4, p.w - PANEL.pad * 2, 1); }
  }
  for (const b of p.blocks) {
    const bx = x + PANEL.pad;
    if (b.icon) drawIconAt(g, ctx, b.icon, bx, y + b.y - 1);
    drawText(g, b.name, bx + PANEL.iconW, y + b.y, { font: 'sm', color: C.gold });
    drawText(g, b.lines.join('\n'), bx + PANEL.iconW, y + b.y + PANEL.nameH, { font: 'sm', color: C.paper, lineHeight: PANEL.lh });
  }
}

/** 카드 옆 키워드 패널. entries = 사전 항목 배열, anchor = 카드 사각형. 그린 사각형(없으면 null). */
export function drawKeywordPanel(g, ctx, entries, anchor, opts = {}) {
  const p = buildPanel(entries, opts);
  if (!p) return null;
  const at = placePanel(p, anchor, opts);
  drawPanelLayout(g, ctx, p, at.x, at.y);
  return { x: at.x, y: at.y, w: p.w, h: p.h };
}

/** 상태·의도·유물 설명 툴팁(제목·수치·본문 + 본문 속 키워드). tip = statusTip/intentTip/relicTip 결과. */
export function drawInfoTip(g, ctx, tip, anchor, opts = {}) {
  const kw = ctx.keywords;
  const entries = kw && tip.kwText ? kw.find(tip.kwText, PANEL.max).filter((k) => k.id !== tip.selfId) : [];
  const p = buildPanel(entries, { ...opts, heading: { icon: tip.icon, title: tip.title, sub: tip.sub, text: tip.text } });
  if (!p) return null;
  const at = placePanel(p, anchor, opts);
  drawPanelLayout(g, ctx, p, at.x, at.y);
  return { x: at.x, y: at.y, w: p.w, h: p.h };
}

// ───────── 카드 아이콘 툴팁 ─────────
/** 카드의 태그 사전 항목들(없는 태그는 건너뜀). */
export function cardTagEntries(kw, def) {
  if (!kw || !def) return [];
  return (def.tags || []).map((t) => kw.get(`tag_${t}`)).filter(Boolean);
}

/** 아이콘 설명 툴팁 내용: 이름 + 의미(태그는 long 에 연결 규칙이 들어 있다). */
export function iconTip(kw, id) {
  const e = kw && kw.get ? kw.get(id) : null;
  if (!e) return null;
  return { title: e.name, sub: '', text: e.long, icon: e.icon || null, selfId: id, kwText: '' };
}

/**
 * 카드 키워드 패널(카드 사각형 옆) + 맨 위 태그 줄. 키워드·태그가 없으면 아무것도 그리지 않는다.
 * opts.pointer({x,y}, 기본 ctx.input.pointer) 가 카드 하단 아이콘(태그·코스트·희귀도·종류) 위면 패널 대신 그 아이콘 설명을 띄운다.
 * opts.iconCard({x,y,w}) = 아이콘이 그려진 실제 카드 위치(기본 rect).
 */
export function drawCardKeywords(g, ctx, def, upgraded, rect, opts = {}) {
  const kw = ctx.keywords;
  const card = opts.iconCard || rect;
  const ptr = opts.pointer || (ctx.input && ctx.input.pointer);
  if (ptr && ptr.inside !== false && kw && def) {
    const id = cardIconAt(cardIconRects(card, def), ptr.x, ptr.y);
    const tip = id && iconTip(kw, id);
    if (tip) return drawInfoTip(g, ctx, tip, rect, opts);
  }
  return drawKeywordPanel(g, ctx, cardKeywords(kw, def, upgraded), rect, { ...opts, tags: cardTagEntries(kw, def) });
}
