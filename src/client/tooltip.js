// 툴팁 공용 순수 모듈: 패널 배치(placePanel) · 호버/길게 누르기 상태머신(createHoldMachine).
// 좌표는 640×360 논리 좌표. 최상위에서 DOM 접근 없음(Node 테스트가 import 한다).

export const HOLD_MS = 350; // 터치 길게 누르기(툴팁)
const SLOP = 6; // 이만큼 움직이면 드래그
export const PANEL = Object.freeze({ maxW: 190, pad: 5, gap: 6, margin: 4 });
const SCREEN = Object.freeze({ w: 640, h: 360 });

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
