// 입력: 마우스·터치·키보드 → 논리 좌표 이벤트(계약 §18.1: pointerdown/up/move, drag, flick, longpress, contextmenu, keydown/up, wheel).
import { toLogical } from './viewport.js';
import { setShift } from './tipstate.js';

const LONGPRESS_MS = 350;
const LONGPRESS_SLOP = 6;
const GAME_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Backspace']);
const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const normKey = (k) => (k.length === 1 ? k.toLowerCase() : k);

export function createInput({ canvas, win = window, doc = document, getViewport, dispatch, onGlobalKey, ignoreRepeat = true } = {}) {
  const pointer = { x: 0, y: 0, down: false, inside: false };
  const down = new Set();
  const api = { pointer, captureKeys: new Set(), isDown: (k) => down.has(normKey(k)) };
  let press = null; // { id, x, y, timer, long, pointerType }
  let drag = null; // { id, x, y, lx, ly, moved, vy, maxUp } — drag·flick 판정(마우스 포함)

  const emit = (ev) => dispatch(ev);
  const pos = (e) => toLogical(e.clientX, e.clientY, getViewport());

  function cancelPress() {
    if (press && press.timer) win.clearTimeout(press.timer);
    if (press) press.timer = 0;
  }

  function onPointerDown(e) {
    const p = pos(e);
    if (!p) return;
    pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
    if (e.button === 0 || e.pointerType !== 'mouse') pointer.down = true;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 캡처 불가 */ }
    e.preventDefault();
    drag = { id: e.pointerId, x: p.x, y: p.y, lx: p.x, ly: p.y, moved: false, vy: 0, maxUp: 0 };
    if (e.pointerType !== 'mouse') {
      cancelPress();
      press = { id: e.pointerId, x: p.x, y: p.y, long: false, timer: 0 };
      press.timer = win.setTimeout(() => {
        if (!press) return;
        press.long = true;
        press.timer = 0;
        emit({ type: 'longpress', x: press.x, y: press.y, button: 0, pointerType: e.pointerType });
      }, LONGPRESS_MS);
    }
    emit({ type: 'pointerdown', x: p.x, y: p.y, button: e.button, pointerType: e.pointerType });
  }

  function onPointerMove(e) {
    if (e.pointerType === 'mouse') setShift(e.shiftKey); // FX41: 포커스가 어긋나 keyup 을 놓쳐도 마우스를 움직이면 바로잡힌다
    const p = pos(e);
    if (!p) { pointer.inside = false; return; }
    pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
    if (press && press.id === e.pointerId && !press.long && Math.hypot(p.x - press.x, p.y - press.y) > LONGPRESS_SLOP) cancelPress();
    emit({ type: 'pointermove', x: p.x, y: p.y, button: 0, pointerType: e.pointerType });
    if (drag && drag.id === e.pointerId && pointer.down) {
      if (!drag.moved && Math.hypot(p.x - drag.x, p.y - drag.y) > 4) drag.moved = true;
      if (drag.moved) {
        drag.vy = p.y - drag.ly;
        drag.maxUp = Math.max(drag.maxUp, drag.y - p.y);
        emit({ type: 'drag', x: p.x, y: p.y, dx: p.x - drag.lx, dy: p.y - drag.ly, sx: drag.x, sy: drag.y, button: 0, pointerType: e.pointerType });
      }
      drag.lx = p.x;
      drag.ly = p.y;
    }
  }

  function onPointerUp(e) {
    const p = pos(e) || { x: pointer.x, y: pointer.y };
    pointer.down = false;
    const long = !!(press && press.id === e.pointerId && press.long);
    if (press && press.id === e.pointerId) { cancelPress(); press = null; }
    if (e.pointerType !== 'mouse') pointer.inside = false;
    const d = drag && drag.id === e.pointerId ? drag : null;
    if (d) drag = null;
    emit({ type: 'pointerup', x: p.x, y: p.y, button: e.button, pointerType: e.pointerType, afterLongPress: long, dragged: !!(d && d.moved) });
    if (d && d.moved && d.y - p.y >= 24 && d.vy < 0) emit({ type: 'flick', x: p.x, y: p.y, vy: d.vy, sx: d.x, sy: d.y, button: 0, pointerType: e.pointerType });
  }

  function onPointerCancel(e) {
    pointer.down = false;
    drag = null;
    cancelPress();
    press = null;
    const p = pos(e) || { x: pointer.x, y: pointer.y };
    emit({ type: 'pointerup', x: p.x, y: p.y, button: 0, pointerType: e.pointerType, afterLongPress: true });
  }

  function onContextMenu(e) {
    e.preventDefault();
    const p = pos(e);
    if (p) emit({ type: 'contextmenu', x: p.x, y: p.y, button: 2, pointerType: 'mouse' });
  }

  function onWheel(e) {
    const p = pos(e);
    if (!p) return;
    e.preventDefault();
    emit({ type: 'wheel', x: p.x, y: p.y, dy: e.deltaY, button: 1 });
  }

  const inForm = (e) => {
    const t = e.target;
    return !!(t && (FORM_TAGS.has(t.tagName) || t.isContentEditable));
  };

  function onKeyDown(e) {
    if (e.key === 'Shift') setShift(true); // FX41: Shift+호버 = 상세 툴팁
    if (inForm(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = normKey(e.key);
    if (onGlobalKey && !api.captureKeys.has(key) && onGlobalKey(key, e)) { e.preventDefault(); return; }
    if (GAME_KEYS.has(key)) e.preventDefault();
    if (e.repeat && ignoreRepeat) return;
    down.add(key);
    emit({ type: 'keydown', key, repeat: !!e.repeat, x: pointer.x, y: pointer.y });
  }

  function onKeyUp(e) {
    if (e.key === 'Shift') setShift(false);
    if (inForm(e)) return;
    const key = normKey(e.key);
    down.delete(key);
    emit({ type: 'keyup', key, x: pointer.x, y: pointer.y });
  }

  function onBlur() {
    setShift(false);
    for (const k of [...down]) emit({ type: 'keyup', key: k, x: pointer.x, y: pointer.y });
    down.clear();
    pointer.down = false;
    cancelPress();
    press = null;
  }

  api.attach = () => {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', () => { if (!pointer.down) pointer.inside = false; });
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
  };
  return api;
}
