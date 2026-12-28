// 툴팁 공용 순수 모듈: 패널 배치(placePanel) · 호버/길게 누르기 상태머신(createHoldMachine).
// 좌표는 640×360 논리 좌표. 최상위에서 DOM 접근 없음(Node 테스트가 import 한다).

export const HOLD_MS = 350; // 터치 길게 누르기(툴팁)
const SLOP = 6; // 이만큼 움직이면 드래그
export const PANEL = Object.freeze({ maxW: 190, pad: 5, gap: 6, margin: 4 });
const SCREEN = Object.freeze({ w: 640, h: 360 });

// ───────── 금지 영역(조작 버튼) ─────────
// 화면의 활성 버튼·고정 바·모달 버튼 사각형을 소스별로 등록해 두면(avoid), 툴팁·키워드 패널 배치기가 그 위에 올라가지 않는 자리만 고른다.
// 항목은 TTL 안에 다시 등록되지 않으면 사라진다(씬이 바뀌어도 낡은 사각형이 남지 않게).
export const AVOID_TTL = 200;
const avoidSrc = new Map();
const validRect = (r) => r && r.w > 0 && r.h > 0;
/** key 소스의 금지 사각형 목록을 갱신한다(매 프레임 호출). */
export function avoid(rects, key = 'ui', now = Date.now()) { avoidSrc.set(key, { rects: (rects || []).filter(validRect), at: now }); }
/** 지금 유효한 금지 사각형 전부. */
const AVOID_OFF = typeof location !== 'undefined' && /[?&]noavoid=1/.test(location.search); // QA: 회피를 끈 기준선(tools/tooltip_audit.py --noavoid)
export function avoidRects(now = Date.now()) {
  if (AVOID_OFF) return [];
  const out = [];
  for (const [k, v] of avoidSrc) { if (now - v.at > AVOID_TTL) avoidSrc.delete(k); else out.push(...v.rects); }
  return out;
}
export function clearAvoid() { avoidSrc.clear(); }
export const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const hitsAny = (r, list) => list.some((b) => rectsOverlap(r, b));
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** 디버그 훅(?debug=1): 이번에 그려진 툴팁/키워드 패널 사각형을 모아 둔다(tools/tooltip_audit.py 가 읽는다). */
export function noteTipRect(kind, r) {
  const tf = globalThis.__tf;
  if (!tf || !r) return;
  const now = Date.now();
  const list = (tf.tipDrawn = (tf.tipDrawn || []).filter((x) => now - x.at < 250));
  list.push({ kind, x: r.x, y: r.y, w: r.w, h: r.h, at: now });
}

// ───────── 배치(순수) ─────────
/**
 * 패널(size)을 앵커 옆에 놓는다. 앵커·금지 영역(avoid, 기본 = 등록된 버튼들)과 겹치지 않고 화면 안(margin)에 들어오는 첫 후보를 고른다.
 * prefer: 'right'(기본) | 'above'(터치 — 손가락 위). 모두 겹치면 화면 모서리·가장자리 고정 자리를 시도하고, 그래도 없으면 겹침이 가장 적은 자리.
 * 반환 { x, y, side, clear }.
 */
export function placePanel(size, anchor, { screen = SCREEN, margin = PANEL.margin, gap = PANEL.gap, prefer = 'right', avoid: av = avoidRects(), spots = null } = {}) {
  const clampX = (x) => Math.max(margin, Math.min(screen.w - margin - size.w, x));
  const clampY = (y) => Math.max(margin, Math.min(screen.h - margin - size.h, y));
  if (spots && spots.length) { // FX29a: 호출부가 지정한 "비어 있는 자리"(좌상단 후보)를 먼저 본다. 금지 영역·앵커와 안 겹치는 첫 후보.
    const blk = (av || []).filter(validRect);
    for (const sp of spots) {
      const r = { x: Math.round(clampX(sp.x)), y: Math.round(clampY(sp.y)), w: size.w, h: size.h };
      if (!hitsAny(r, blk) && !rectsOverlap(r, anchor)) return { x: r.x, y: r.y, side: 'spot', clear: true };
    }
  }
  const ax = (x) => ({ x: clampX(x) });
  const cand = {
    right: () => ({ x: anchor.x + anchor.w + gap, y: clampY(anchor.y), fits: anchor.x + anchor.w + gap + size.w <= screen.w - margin, side: 'right' }),
    left: () => ({ x: anchor.x - gap - size.w, y: clampY(anchor.y), fits: anchor.x - gap - size.w >= margin, side: 'left' }),
    below: () => ({ x: ax(anchor.x + (anchor.w - size.w) / 2).x, y: anchor.y + anchor.h + gap, fits: anchor.y + anchor.h + gap + size.h <= screen.h - margin, side: 'below' }),
    above: () => ({ x: ax(anchor.x + (anchor.w - size.w) / 2).x, y: anchor.y - gap - size.h, fits: anchor.y - gap - size.h >= margin, side: 'above' }),
    rightUp: () => ({ x: anchor.x + anchor.w + gap, y: clampY(anchor.y + anchor.h - size.h), fits: anchor.x + anchor.w + gap + size.w <= screen.w - margin, side: 'right' }),
    leftUp: () => ({ x: anchor.x - gap - size.w, y: clampY(anchor.y + anchor.h - size.h), fits: anchor.x - gap - size.w >= margin, side: 'left' }),
  };
  const order = prefer === 'above' ? ['above', 'right', 'left', 'below', 'rightUp', 'leftUp'] : ['right', 'left', 'below', 'above', 'rightUp', 'leftUp'];
  const rectOf = (c) => ({ x: Math.round(c.x), y: Math.round(c.y), w: size.w, h: size.h });
  const block = (av || []).filter(validRect);
  let firstFit = null;
  for (const s of order) {
    const c = cand[s]();
    if (!c.fits) continue;
    if (!firstFit) firstFit = c;
    if (!hitsAny(rectOf(c), block)) return { x: Math.round(c.x), y: Math.round(c.y), side: c.side, clear: true };
  }
  // 고정 자리: 화면 모서리·가장자리(앵커·금지 영역을 피한다)
  const xs = [margin, (screen.w - size.w) / 2, screen.w - margin - size.w];
  const ys = [margin, (screen.h - size.h) / 2, screen.h - margin - size.h];
  const fixed = [];
  for (const y of ys) for (const x of xs) fixed.push({ x, y, side: 'fixed' });
  const dist = (c) => Math.hypot(c.x + size.w / 2 - (anchor.x + anchor.w / 2), c.y + size.h / 2 - (anchor.y + anchor.h / 2));
  fixed.sort((a, b) => dist(a) - dist(b)); // FX43: 앵커에서 먼 좌상단부터 고르면 도감처럼 우측 카드가 화면 왼쪽 구석으로 날아간다 — 가까운 자리부터
  let best = null;
  for (const c of fixed) {
    const r = rectOf(c);
    const penalty = block.reduce((n, b) => n + overlapArea(r, b), 0) + overlapArea(r, anchor) * 4;
    if (!penalty) return { x: r.x, y: r.y, side: 'fixed', clear: true };
    if (!best || penalty < best.penalty) best = { penalty, x: r.x, y: r.y, side: 'fixed' };
  }
  if (firstFit) {
    const r = rectOf(firstFit);
    const pen = block.reduce((n, b) => n + overlapArea(r, b), 0);
    if (!best || pen <= best.penalty) return { x: r.x, y: r.y, side: firstFit.side, clear: !block.length };
  }
  if (!firstFit && !best) {
    const c = cand.below();
    return { x: Math.round(clampX(c.x)), y: Math.round(clampY(c.y)), side: 'below', clear: false };
  }
  return { x: best.x, y: best.y, side: best.side, clear: false };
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
