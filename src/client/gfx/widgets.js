// 위젯 툴킷: 버튼(4상태)·토글·슬라이더·탭·스크롤 리스트·모달·토스트·툴팁(길게 누르기 포함)·키보드 포커스.
// 씬은 `const ui = createUi(ctx)` 로 만들고 enter 에서 위젯을 추가, update/render/onInput 에 위임한다.
// 순수 계산(hitRect·sliderValue·listClamp·tabLayout)은 테스트된다. 터치 최소 영역 40px 은 hitRect 가 보장한다.
import { drawPanel, drawIcon, drawAsset } from './sprites.js';
import { drawButtonChrome, drawTabChrome, drawSwitchChrome, buttonLabelColor } from './chrome.js';
import { drawText, measureText, wrapText, clearTextLayer, C, PAL } from '../text.js';
import { createHoldMachine, placePanel, avoid as setAvoid, noteTipRect } from '../tooltip.js';
import { isTouchLike } from '../tapgate.js';
import { withTipLevel } from '../tipstate.js';
import { tipFonts, tipLh, tipW } from './tipfont.js';
import { layoutKeywordText, drawKeywordLayout, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

export const MIN_TOUCH = 40;

// ───────── 순수 ─────────
/** 시각 사각형 → 최소 40px 이상의 입력 사각형(중심 유지). */
export function hitRect(r, min = MIN_TOUCH) {
  const w = Math.max(r.w, min);
  const h = Math.max(r.h, min);
  return { x: r.x - ((w - r.w) >> 1), y: r.y - ((h - r.h) >> 1), w, h };
}
export const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** 터치 최소 히트 영역(논리 px): 화면에서 ≥44 css px 이 되도록 배율로 환산(40~56 으로 제한). */
export function touchMin(scale) {
  const s = scale > 0 ? scale : 1;
  return Math.max(MIN_TOUCH, Math.min(56, Math.ceil(44 / s)));
}

/** 슬라이더: 포인터 x → 0..1(step 단위 반올림). track = { x, w } 의 손잡이 이동 범위. */
export function sliderValue(track, px, step = 0.05) {
  const v = Math.max(0, Math.min(1, (px - track.x) / Math.max(1, track.w)));
  return Math.round(Math.min(1, Math.round(v / step) * step) * 1000) / 1000;
}

/** 리스트 스크롤 오프셋 클램프. */
export function listClamp(scroll, contentH, viewH) {
  return Math.max(0, Math.min(Math.max(0, contentH - viewH), scroll));
}

/** 탭 가로 배치: labels → [{x, w}] (왼쪽부터, 글자 폭 + 16, 최소 48). */
export function tabLayout(labels, x0, gap = 2, font = 'md') {
  let x = x0;
  return labels.map((l) => {
    const w = Math.max(48, measureText(l, font) + 20);
    const r = { x, w };
    x += w + gap;
    return r;
  });
}

// ───────── 토스트 ─────────
export function createToasts() {
  const list = [];
  return {
    /** tone: 'info'(cyan)·'good'(lime)·'warn'(orange). */
    push(msg, { frames = 120, color = C.white, tone = 'info' } = {}) {
      list.push({ msg: String(msg), t: 0, frames, color, tone });
      if (list.length > 3) list.shift();
    },
    update() {
      for (const t of list) t.t++;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].frames) list.splice(i, 1);
    },
    render(g) {
      list.forEach((t, i) => {
        const slide = Math.min(1, t.t / 10);
        const out = Math.min(1, (t.frames - t.t) / 10);
        const y = Math.round(-30 + 38 * Math.min(slide, out) + i * 28);
        const w = Math.max(160, Math.min(380, measureText(t.msg, 'md') + 28));
        const x = 320 - (w >> 1);
        drawPanel(g, 'ui_toast', x, y, w, 24, { frame: t.tone === 'good' ? 1 : t.tone === 'warn' ? 2 : 0 });
        drawText(g, t.msg, 320, y + 6, { font: 'md', align: 'center', color: t.color, shadow: true, maxWidth: w - 16 });
      });
    },
    count: () => list.length,
  };
}

// ───────── UI 호스트 ─────────
let uid = 0;

let uiSeq = 0;
const TIP_BLOCK = ['button', 'toggle', 'slider', 'tabs']; // 툴팁이 덮으면 안 되는 조작 위젯

export function createUi(ctx) {
  const sfx = (n) => { if (ctx.audio) ctx.audio.playSfx(n); };
  let widgets = [];
  const modals = []; // { widgets, ...}
  let hover = null;
  let pressed = null;
  let focus = null;
  let focusVisible = false;
  let tick = 0;
  const tips = []; // { rect, content, key }
  const hold = createHoldMachine({ hoverMs: 120 });
  let tipKey = null;
  let tpin = null; // FX41: 터치로 고정한 코인 툴팁 { key, level:'basic'|'detail' }
  let lastMove = { x: 0, y: 0, type: 'mouse' };
  let lastMs = 0;
  let updatedAt = 0;
  const avoidKey = `ui${++uiSeq}`;

  const live = () => (modals.length ? modals[modals.length - 1].widgets : widgets);
  const focusables = () => live().filter((w) => w.focusable && !w.disabled && !w.hidden);

  function add(w) {
    w.id = w.id || `w${++uid}`;
    w.hit = w.hit || hitRect(w);
    w.focusable = w.focusable !== false;
    live().push(w);
    return w;
  }

  function widgetAt(x, y) {
    const list = live();
    for (let i = list.length - 1; i >= 0; i--) {
      const w = list[i];
      if (w.hidden || w.noPointer) continue;
      if (inRect(w.hit || w, x, y)) {
        if (!ctx.touch) return w;
        break;
      }
    }
    if (!ctx.touch) return null;
    // 터치: 보이는 위젯을 정확히 누르면 그것, 아니면 44css px 로 넓힌 영역 중 중심이 가장 가까운 위젯
    const min = touchMin(ctx.renderer && ctx.renderer.viewport && ctx.renderer.viewport.scale);
    let best = null;
    let bd = Infinity;
    for (let i = list.length - 1; i >= 0; i--) {
      const w = list[i];
      if (w.hidden || w.noPointer) continue;
      if (inRect(w, x, y)) return w;
      const r = hitRect(w.hit || w, min);
      if (!inRect(r, x, y)) continue;
      const d = (r.x + r.w / 2 - x) ** 2 + (r.y + r.h / 2 - y) ** 2;
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  }

  // ── 위젯 팩토리 ──
  function button(o) {
    const w = { type: 'button', variant: 'normal', font: 'md', ...o };
    w.hit = hitRect(w);
    w.activate = () => { if (w.onClick) w.onClick(w); };
    w.render = (g, st) => {
      const bstate = w.disabled ? 'disabled' : st.pressed ? 'pressed' : st.hover || st.focus ? 'hover' : 'normal';
      const dy = st.pressed && !w.disabled ? 1 : 0; // UIQ4: 눌림 1px 아래 + 바탕 램프 −1, 호버는 라벨 색만(들어올림·링 없음)
      drawButtonChrome(g, w.x, w.y + dy, w.w, w.h, { state: bstate, variant: w.variant });
      const lh = w.font === 'lg' ? 18 : w.font === 'sm' ? 10 : 12;
      const ty = w.y + dy + ((w.h - lh) >> 1) + (w.font === 'lg' ? 0 : 1) + (st.pressed ? 1 : 0);
      const color = buttonLabelColor(C, { state: bstate, variant: w.variant });
      let cx = w.x + (w.w >> 1);
      const lab = w.shortLabel != null ? w.shortLabel : w.label; // shortLabel: 좁은 버튼에 그릴 글자(label 은 접근성·스모크용으로 유지)
      if (w.icon) {
        const tw = measureText(lab, w.font);
        drawIcon(g, w.icon, cx - ((tw + 14) >> 1), w.y + dy + ((w.h - 12) >> 1));
        cx += 7;
      }
      if (w.priceText && lab.endsWith(w.priceText) && !w.disabled) {
        // UIQ4: 가격만 yellow_2(서비스·구매 버튼) — 글자와 가격을 한 줄로 가운데 맞춰 따로 그린다
        const head = lab.slice(0, lab.length - w.priceText.length).trimEnd();
        const gap = 5;
        const wh = measureText(head, w.font);
        const wp = measureText(w.priceText, w.font);
        const x0 = Math.round(cx - ((wh + gap + wp) >> 1));
        drawText(g, head, x0, ty, { font: w.font, color });
        drawText(g, w.priceText, x0 + wh + gap, ty, { font: w.font, color: C.yellow_2 });
      } else drawText(g, lab, cx, ty, { font: w.font, align: 'center', color });
      if (w.variant === 'primary' && !w.disabled) {
        // 무지개 밑줄(초당 6단계)
        const cyc = [9, 24, 27, 17, 13, 20];
        const k = ctx.cycle && ctx.cycle.reduceFx ? 0 : Math.floor(tick / 10);
        const tw = Math.min(w.w - 16, measureText(w.label, w.font) + (w.icon ? 14 : 0));
        const x0 = Math.round(w.x + (w.w >> 1) - (tw >> 1));
        for (let i = 0; i < tw; i += 4) { g.fillStyle = PAL[cyc[(((i >> 2) + k) % 6)]]; g.fillRect(x0 + i, ty + lh + 1, Math.min(4, tw - i), 1); }
      }
      if (st.focus && focusVisible && !w.disabled) {
        g.fillStyle = C.yellow_3;
        g.fillRect(w.x - 2, w.y + dy - 2, w.w + 4, 1);
        g.fillRect(w.x - 2, w.y + dy + w.h + 1, w.w + 4, 1);
        g.fillRect(w.x - 2, w.y + dy - 1, 1, w.h + 2);
        g.fillRect(w.x + w.w + 1, w.y + dy - 1, 1, w.h + 2);
      }
    };
    return add(w);
  }

  function toggle(o) {
    const w = { type: 'toggle', value: false, w: 24, h: 24, font: 'md', ...o };
    const lw = measureText(w.label || '', w.font);
    w.hit = hitRect({ x: w.x, y: w.y, w: w.w + (w.label ? 8 + lw : 0), h: w.h });
    w.activate = () => { w.value = !w.value; sfx('sfx_ui_click'); if (w.onChange) w.onChange(w.value, w); };
    w.silent = true;
    w.render = (g, st) => {
      drawSwitchChrome(g, w.x, w.y + ((w.h - 12) >> 1), { on: !!w.value, hover: st.hover || st.focus, disabled: !!w.disabled }); // UIQ4: 체크박스 → 스위치 24×12
      if (w.label) drawText(g, w.label, w.x + w.w + 8, w.y + ((w.h - 12) >> 1) + 1, { font: w.font, color: w.disabled ? C.mauve_1 : C.white, shadow: true });
      if (st.focus && focusVisible) { g.fillStyle = C.yellow_3; g.fillRect(w.x - 2, w.y + w.h + 1, w.w + 4, 1); }
    };
    return add(w);
  }

  function slider(o) {
    const w = { type: 'slider', value: 0.5, w: 160, h: 14, step: 0.05, ...o };
    w.hit = hitRect(w);
    w.track = () => ({ x: w.x + 5, w: w.w - 10 });
    w.drag = (x) => {
      const v = sliderValue(w.track(), x, w.step);
      if (v !== w.value) { w.value = v; if (w.onChange) w.onChange(v, w); }
    };
    w.key = (k) => {
      if (k === 'ArrowLeft') { w.value = Math.max(0, Math.round((w.value - w.step) * 1000) / 1000); } else if (k === 'ArrowRight') { w.value = Math.min(1, Math.round((w.value + w.step) * 1000) / 1000); } else return false;
      if (w.onChange) w.onChange(w.value, w);
      return true;
    };
    w.render = (g, st) => {
      const ty = w.y + ((w.h - 8) >> 1);
      drawPanel(g, 'ui_slider_track', w.x, ty, w.w, 8, { frame: 0, slice: 3 });
      const tr = w.track();
      const fw = Math.round(tr.w * w.value);
      if (fw > 0) {
        g.save();
        g.beginPath();
        g.rect(w.x + 1, ty + 1, fw + 4, 6);
        g.clip();
        drawPanel(g, 'ui_slider_track', w.x + 1, ty + 1, w.w - 2, 6, { frame: 1, slice: 2 });
        g.restore();
      }
      drawAsset(g, 'ui_slider_knob', tr.x + fw - 5, w.y + ((w.h - 14) >> 1), { frame: st.hover || st.pressed || st.focus ? 1 : 0 });
      if (st.focus && focusVisible) { g.fillStyle = C.yellow_3; g.fillRect(w.x, w.y + w.h + 1, w.w, 1); }
    };
    return add(w);
  }

  function tabs(o) {
    const w = { type: 'tabs', items: [], active: 0, h: 20, font: 'md', ...o };
    const lay = tabLayout(w.items.map((i) => i.label), w.x, 2, w.font);
    w.w = lay.length ? lay[lay.length - 1].x + lay[lay.length - 1].w - w.x : 0;
    w.hit = hitRect(w, 20);
    w.hit = { x: w.x, y: w.y - 10, w: w.w, h: Math.max(w.h, MIN_TOUCH) };
    w.cellAt = (x) => lay.findIndex((r) => x >= r.x && x < r.x + r.w);
    w.activate = (x) => {
      const i = w.cellAt(x === undefined ? lay[w.active].x : x);
      if (i >= 0 && i !== w.active) { w.active = i; sfx('sfx_ui_click'); if (w.onChange) w.onChange(w.items[i].id, i, w); }
    };
    w.silent = true;
    w.key = (k) => {
      const d = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
      if (!d) return false;
      const i = (w.active + d + w.items.length) % w.items.length;
      w.active = i;
      sfx('sfx_ui_click');
      if (w.onChange) w.onChange(w.items[i].id, i, w);
      return true;
    };
    w.render = (g, st) => {
      w.items.forEach((it, i) => {
        const r = lay[i];
        const hov = st.hover && st.hx >= r.x && st.hx < r.x + r.w;
        drawTabChrome(g, r.x, w.y + (i === w.active ? 0 : 2), r.w, w.h - (i === w.active ? 0 : 2), { active: i === w.active, hover: hov });
        drawText(g, it.label, r.x + (r.w >> 1), w.y + 4 + (i === w.active ? 0 : 2), { font: w.font, align: 'center', color: i === w.active ? C.white : hov ? C.yellow_3 : C.mauve_2 });
      });
    };
    return add(w);
  }

  /** 스크롤 리스트: items, rowH, renderRow(g, item, x, y, w, h, state{selected,hover}), onSelect(item, i). */
  function list(o) {
    const w = { type: 'list', items: [], rowH: 24, scroll: 0, selected: -1, ...o };
    w.hit = { x: w.x, y: w.y, w: w.w, h: w.h };
    w.focusable = false;
    const contentH = () => w.items.length * w.rowH;
    w.rowAt = (x, y) => {
      if (!inRect(w, x, y)) return -1;
      const i = Math.floor((y - w.y + w.scroll) / w.rowH);
      return i >= 0 && i < w.items.length ? i : -1;
    };
    w.setScroll = (v) => { w.scroll = listClamp(v, contentH(), w.h); };
    w.wheel = (dy) => w.setScroll(w.scroll + Math.sign(dy) * w.rowH);
    w.activate = (x, y) => {
      const i = w.rowAt(x, y);
      if (i >= 0) { w.selected = i; sfx('sfx_ui_click'); if (w.onSelect) w.onSelect(w.items[i], i, w); }
    };
    w.silent = true;
    w.render = (g, st) => {
      g.save();
      g.beginPath();
      g.rect(w.x, w.y, w.w, w.h);
      g.clip();
      const first = Math.floor(w.scroll / w.rowH);
      const hi = st.hover ? w.rowAt(st.hx, st.hy) : -1;
      for (let i = first; i < Math.min(w.items.length, first + Math.ceil(w.h / w.rowH) + 1); i++) {
        w.renderRow(g, w.items[i], w.x, w.y + i * w.rowH - w.scroll, w.w - 8, w.rowH, { selected: i === w.selected, hover: i === hi, index: i });
      }
      g.restore();
      const ch = contentH();
      if (ch > w.h) {
        drawPanel(g, 'ui_scroll_track', w.x + w.w - 6, w.y, 6, w.h, { slice: 3 });
        const th = Math.max(16, Math.round((w.h * w.h) / ch));
        const ty = w.y + Math.round(((w.h - th) * w.scroll) / (ch - w.h));
        drawPanel(g, 'ui_scroll_thumb', w.x + w.w - 6, ty, 6, th, { frame: st.pressed ? 1 : 0, slice: 3 });
      }
    };
    return add(w);
  }

  /** 모달: { title, body, buttons:[{label, onClick, variant}], onClose, width }. 마지막 버튼이 취소(ESC). 반환 { close() }. */
  function modal(o) {
    const wW = o.width || 300;
    const lines = o.body ? wrapText(o.body, wW - 32, 'md') : [];
    const hH = 28 + (o.title ? 24 : 0) + lines.length * 13 + 16 + 40;
    const x = 320 - (wW >> 1);
    const y = Math.max(8, 180 - (hH >> 1));
    const m = { widgets: [], title: o.title, lines, x, y, w: wW, h: hH, onClose: o.onClose, born: tick };
    modals.push(m);
    const btns = o.buttons && o.buttons.length ? o.buttons : [{ label: '확인' }];
    const bw = Math.min(110, Math.floor((wW - 24 - 8 * (btns.length - 1)) / btns.length));
    const total = bw * btns.length + 8 * (btns.length - 1);
    btns.forEach((b, i) => {
      button({
        x: 320 - (total >> 1) + i * (bw + 8), y: y + hH - 40, w: bw, h: 28, label: b.label, variant: b.variant || (i === 0 && btns.length > 1 ? 'primary' : 'normal'),
        onClick: () => { close(); if (b.onClick) b.onClick(); },
      });
    });
    focus = m.widgets[0];
    focusVisible = false;
    sfx('sfx_ui_click');
    function close() {
      const i = modals.indexOf(m);
      if (i >= 0) modals.splice(i, 1);
      focus = null;
      hover = null;
      pressed = null;
      if (m.onClose) m.onClose();
    }
    m.close = close;
    m.cancel = () => { const last = btns[btns.length - 1]; close(); if (last.onClick && btns.length > 1) last.onClick(); };
    return m;
  }

  /** 툴팁 영역 등록. content = 문자열|문자열[]|(g, anchor)=>void. key 가 같으면 한 영역. opts.coin = 코인 툴팁(FX41: 마우스는 호버=기본·Shift=상세, 터치는 탭=기본 고정·길게 누르기=상세 고정). opts.noTapPin = 탭으로는 고정하지 않음(상점처럼 탭=선택인 화면, 길게 누르기만 상세). */
  function tipRegion(rect, content, key, opts = {}) {
    tips.push({ rect, content, key: key || `t${tips.length}`, coin: !!opts.coin, noTapPin: !!opts.noTapPin });
  }
  const clearTips = () => { tips.length = 0; };
  const clear = () => { widgets = []; tips.length = 0; focus = null; hover = null; pressed = null; tpin = null; };

  // ── 입력 ──
  const tipAt = (x, y) => {
    if (modals.length) return null;
    for (let i = tips.length - 1; i >= 0; i--) if (inRect(tips[i].rect, x, y)) return tips[i];
    return null;
  };

  function pointerState(ev) {
    lastMove = { x: ev.x, y: ev.y, type: ev.pointerType || 'mouse' };
  }

  function onInput(ev) {
    const modal = modals[modals.length - 1];
    if (ev.type === 'pointermove') {
      pointerState(ev);
      const w = widgetAt(ev.x, ev.y);
      if (w !== hover) {
        hover = w;
        if (w && !w.disabled && !pressed && ev.pointerType !== 'touch') { sfx('sfx_ui_hover'); }
      }
      if (w && w.focusable && !w.disabled) { focus = w; focusVisible = false; }
      if (pressed && pressed.drag) pressed.drag(ev.x, ev.y);
      const t = tipAt(ev.x, ev.y);
      hold.move(ev.x, ev.y, t ? t.key : null, ev.pointerType || 'mouse');
      return !!w;
    }
    if (ev.type === 'pointerdown' && ev.button === 0) {
      pointerState(ev);
      const w = widgetAt(ev.x, ev.y);
      hover = w;
      const t = tipAt(ev.x, ev.y);
      if (tpin && !(t && t.key === tpin.key)) tpin = null; // 다른 곳을 누르면 고정 해제
      hold.down(ev.x, ev.y, t ? t.key : null, ev.pointerType || 'mouse');
      if (w && !w.disabled) {
        pressed = w;
        if (w.focusable) { focus = w; focusVisible = false; }
        if (w.drag) w.drag(ev.x, ev.y);
        return true;
      }
      return !!modal;
    }
    if (ev.type === 'pointerup') {
      const w = pressed;
      pressed = null;
      hold.up();
      if (isTouchLike(ev.pointerType)) {
        hover = null;
        if (!ev.afterLongPress && !ev.dragged) { // FX41: 코인 영역을 한 번 탭하면 기본 툴팁 고정, 상세가 떠 있는 곳을 다시 탭하면 닫는다
          const t = tipAt(ev.x, ev.y);
          if (t && t.coin && !t.noTapPin) tpin = tpin && tpin.key === t.key && tpin.level === 'detail' ? null : { key: t.key, level: 'basic' };
        }
      }
      if (w && !w.disabled && (inRect(w.hit || w, ev.x, ev.y) || widgetAt(ev.x, ev.y) === w) && !ev.afterLongPress && !ev.noActivate && !(ev.dragged && !w.drag)) {
        if (w.type === 'slider') return true;
        if (!w.silent) sfx('sfx_ui_click');
        if (w.activate) w.activate(ev.x, ev.y);
        return true;
      }
      return !!w || !!modal;
    }
    if (ev.type === 'longpress') {
      const t = tipAt(ev.x, ev.y);
      if (t && t.coin && isTouchLike(ev.pointerType)) { tpin = { key: t.key, level: 'detail' }; hold.cancel(); return true; }
      if (t) { hold.move(ev.x, ev.y, t.key, 'touch'); hold.update(500); }
      return !!t;
    }
    if (ev.type === 'drag') {
      const w = pressed || widgetAt(ev.x, ev.y);
      if (w && w.type === 'list') { w.setScroll(w.scroll - ev.dy); return true; }
      return false;
    }
    if (ev.type === 'wheel') {
      const w = widgetAt(ev.x, ev.y);
      if (w && w.type === 'list') { w.wheel(ev.dy); return true; }
      return false;
    }
    if (ev.type === 'keydown') {
      const k = ev.key;
      if (k === 'Escape' && modal) { modal.cancel(); return true; }
      if (focus && focus.key && !focus.disabled && focus.key(k)) { focusVisible = true; return true; }
      const list2 = focusables();
      if (k === 'Tab' || k === 'ArrowDown' || k === 'ArrowUp' || ((k === 'ArrowRight' || k === 'ArrowLeft') && !(focus && focus.key))) {
        if (!list2.length) return false;
        const dir = k === 'ArrowUp' || k === 'ArrowLeft' || (k === 'Tab' && ev.shift) ? -1 : 1;
        let i = list2.indexOf(focus);
        i = i < 0 ? (dir > 0 ? 0 : list2.length - 1) : (i + dir + list2.length) % list2.length;
        focus = list2[i];
        focusVisible = true;
        sfx('sfx_ui_hover');
        return true;
      }
      if ((k === 'Enter' || k === ' ') && focus && !focus.disabled) {
        if (!focus.silent) sfx('sfx_ui_click');
        if (focus.activate) focus.activate();
        return true;
      }
      for (const w of live()) if (w.hotkey === k && !w.disabled && !w.hidden && w.activate) { sfx('sfx_ui_click'); w.activate(); return true; }
    }
    return false;
  }

  // ── 프레임 ──
  function update(dtMs = 1000 / 60) {
    tick++;
    lastMs = dtMs;
    updatedAt = Date.now();
    hold.update(dtMs);
    tipKey = tpin ? tpin.key : hold.state().active ? hold.state().key : null;
  }

  function renderWidgets(g, list2) {
    for (const w of list2) {
      if (w.hidden) continue;
      const st = { hover: w === hover, pressed: w === pressed && w === hover || (w === pressed && w.type === 'slider'), focus: w === focus, hx: lastMove.x, hy: lastMove.y };
      w.render(g, st);
    }
  }

  /** 지금 눌릴 수 있는 조작 위젯의 히트 사각형(툴팁 금지 영역). */
  const buttonRects = () => live().filter((w) => !w.hidden && !w.noPointer && TIP_BLOCK.includes(w.type)).map((w) => w.hit || w);

  function renderTip(g) {
    if (!tipKey || modals.length) return;
    const t = tips.find((i) => i.key === tipKey);
    if (!t) { if (tpin && tpin.key === tipKey) tpin = null; return; }
    const anchor = t.rect;
    // 마우스가 다른 버튼 위로 올라가 있으면 영역 툴팁은 즉시 숨긴다(그 버튼 자신의 툴팁이면 남긴다)
    const hb = hover && TIP_BLOCK.includes(hover.type) && !hover.hidden ? (hover.hit || hover) : null;
    if (hb && !hold.state().touch && !(anchor.x >= hb.x - 4 && anchor.y >= hb.y - 4 && anchor.x + anchor.w <= hb.x + hb.w + 4 && anchor.y + anchor.h <= hb.y + hb.h + 4)) return;
    if (tpin && !t.coin) tpin = null;
    const pinned = tpin && tpin.key === t.key;
    if (typeof t.content === 'function') {
      const touchy = pinned || hold.state().touch;
      const level = !t.coin ? null : pinned ? tpin.level : hold.state().touch ? 'detail' : null; // 마우스는 null → Shift 상태로 정해진다
      if (level) withTipLevel(level, () => t.content(g, anchor, touchy ? 'above' : 'right')); else t.content(g, anchor, touchy ? 'above' : 'right');
      return;
    }
    const tf = tipFonts().body; // FX36: 툴팁 본문 글자는 설정(보통/크게)을 따른다(터치·PC 같은 크기)
    const kls = (Array.isArray(t.content) ? t.content : [t.content]).map((s) => layoutKeywordText(s, tipW() - 16, tf));
    const lines = kls.flatMap((k) => k.lines);
    const w = Math.max(...lines.map((l) => measureText(l, tf))) + 16;
    const h = lines.length * tipLh(tf) + 12;
    const p = placePanel({ w, h }, anchor, { prefer: hold.state().touch ? 'above' : 'right' });
    drawPanel(g, 'ui_frame_tooltip', p.x, p.y, w, h);
    noteTipRect('ui', { x: p.x, y: p.y, w, h });
    let ly = p.y + 6;
    for (const k of kls) ly += drawKeywordLayout(g, k, p.x + 8, ly, { font: tf, color: C.white, lineHeight: tipLh(tf) });
    drawKeywordPanel(g, keywordsFor(Array.isArray(t.content) ? t.content : [t.content]), { x: p.x, y: p.y, w, h }, anchor);
  }

  function render(g) {
    if (Date.now() - updatedAt < 250) setAvoid(modals.length ? [] : buttonRects(), avoidKey); // 갱신 중인 UI 만(아래 깔린 씬의 버튼은 제외)
    renderWidgets(g, widgets);
    renderTip(g);
    for (const m of modals) {
      clearTextLayer(); // UIQ5: 모달 아래의 또렷 글자는 가린다
      g.globalAlpha = 0.72;
      g.fillStyle = PAL[0];
      g.fillRect(0, 0, 640, 360);
      g.globalAlpha = 1;
      drawPanel(g, 'ui_frame_act_mauve', m.x, m.y, m.w, m.h); // UIQ4: 모달 = 중립 프레임
      let ty = m.y + 14;
      if (m.title) { drawText(g, m.title, 320, ty, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true }); ty += 26; }
      drawText(g, m.lines.join('\n'), m.x + 16, ty, { font: 'md', color: C.white, lineHeight: 13 });
      renderWidgets(g, m.widgets);
    }
  }

  const host = {
    button, toggle, slider, tabs, list, modal, tipRegion, clearTips, clear, add, unpin: () => { tpin = null; }, pinnedTip: () => tpin,
    update, render, onInput,
    focusOn(w) { focus = w; focusVisible = true; },
    focused: () => focus,
    hovered: () => hover,
    widgetAt, // 터치는 pointerup 에서 hover 가 비므로 좌표로 직접 조회한다
    hasModal: () => modals.length > 0,
    widgets: () => live(),
    tipRects: () => tips.map((t) => ({ key: t.key, ...t.rect })), // ?debug=1 스모크가 툴팁 영역 좌표를 찾는 용
    lastUpdate: 0,
  };
  if (ctx.debug) {
    // ?debug=1: QA 가 현재 보이는 위젯을 찾을 수 있게 등록(오래 갱신 안 된 호스트는 main.js 의 __tf.widgets 가 무시)
    const set = ctx.debugUis || (ctx.debugUis = new Set());
    const upd = host.update;
    host.update = (ms) => { host.lastUpdate = performance.now(); upd(ms); };
    set.add(host);
  }
  return host;
}
