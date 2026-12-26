// 입력: 마우스·터치·키보드 → 논리 좌표 이벤트. 가상 방향패드(DOM)는 키 이벤트로 합성.
import { toLogical } from './viewport.js';
import { createStick, DIR_KEY, normalizePadMode } from './stick.js';

const LONGPRESS_MS = 350;
const LONGPRESS_SLOP = 6;
const GAME_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Backspace']);
const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const normKey = (k) => (k.length === 1 ? k.toLowerCase() : k);

export function createInput({ canvas, win = window, doc = document, getViewport, dispatch, onGlobalKey, ignoreRepeat = true, padRoot = null, forcePad = false } = {}) {
  const pointer = { x: 0, y: 0, down: false, inside: false };
  const down = new Set();
  const pad = { enabled: false, shown: false, dir: { x: 0, y: 0 }, action: false };
  const api = { pointer, virtualPad: pad, captureKeys: new Set(), isDown: (k) => down.has(normKey(k)) };
  let press = null; // { id, x, y, timer, long, pointerType }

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
    const p = pos(e);
    if (!p) { pointer.inside = false; return; }
    pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
    if (press && press.id === e.pointerId && !press.long && Math.hypot(p.x - press.x, p.y - press.y) > LONGPRESS_SLOP) cancelPress();
    emit({ type: 'pointermove', x: p.x, y: p.y, button: 0, pointerType: e.pointerType });
  }

  function onPointerUp(e) {
    const p = pos(e) || { x: pointer.x, y: pointer.y };
    pointer.down = false;
    const long = !!(press && press.id === e.pointerId && press.long);
    if (press && press.id === e.pointerId) { cancelPress(); press = null; }
    if (e.pointerType !== 'mouse') pointer.inside = false;
    emit({ type: 'pointerup', x: p.x, y: p.y, button: e.button, pointerType: e.pointerType, afterLongPress: long });
  }

  function onPointerCancel(e) {
    pointer.down = false;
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
    if (inForm(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = normKey(e.key);
    if (onGlobalKey && !api.captureKeys.has(key) && onGlobalKey(key, e)) { e.preventDefault(); return; }
    if (GAME_KEYS.has(key)) e.preventDefault();
    if (e.repeat && ignoreRepeat) return;
    down.add(key);
    emit({ type: 'keydown', key, repeat: !!e.repeat, x: pointer.x, y: pointer.y });
  }

  function onKeyUp(e) {
    if (inForm(e)) return;
    const key = normKey(e.key);
    down.delete(key);
    emit({ type: 'keyup', key, x: pointer.x, y: pointer.y });
  }

  function onBlur() {
    for (const k of [...down]) emit({ type: 'keyup', key: k, x: pointer.x, y: pointer.y });
    down.clear();
    padHeld.clear();
    stick.cancel();
    stickKey = null;
    setKnob({ x: 0, y: 0 });
    pointer.down = false;
    cancelPress();
    press = null;
  }

  // ───────── 가상 패드 ─────────
  function syncPadDir() {
    pad.dir.x = (down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0);
    pad.dir.y = (down.has('ArrowDown') ? 1 : 0) - (down.has('ArrowUp') ? 1 : 0);
    pad.action = down.has('z');
  }

  // 패드가 누른 키(키보드와 구분해 모드 전환 때 정확히 해제한다)
  const padHeld = new Set();
  let padModeVal = 'buttons';
  const stick = createStick();
  let stickKey = null;
  let knobEl = null;

  function padPress(key) {
    if (down.has(key)) { padHeld.add(key); syncPadDir(); return; }
    down.add(key);
    padHeld.add(key);
    emit({ type: 'keydown', key, repeat: false, x: pointer.x, y: pointer.y });
    syncPadDir();
  }
  function padRelease(key) {
    padHeld.delete(key);
    if (down.has(key)) { down.delete(key); emit({ type: 'keyup', key, x: pointer.x, y: pointer.y }); }
    syncPadDir();
  }
  function releaseAllPad() {
    for (const k of [...padHeld]) padRelease(k);
    stickKey = null;
  }

  function makeBtn(cls, label, key) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = `pad-btn pad-${cls}`;
    b.textContent = label;
    b.setAttribute('aria-label', key);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch { /* */ }
      padPress(key);
    });
    const up = (e) => { e.preventDefault(); padRelease(key); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    return b;
  }

  function setKnob(k) {
    if (knobEl) knobEl.style.transform = `translate(${Math.round(k.x * 10) / 10}px, ${Math.round(k.y * 10) / 10}px)`;
  }

  function applyStick(r) {
    setKnob(r.knob);
    const want = r.dir ? DIR_KEY[r.dir] : null;
    if (want === stickKey) return;
    if (stickKey) padRelease(stickKey);
    stickKey = want;
    if (want) padPress(want);
  }

  function makeStick() {
    const base = doc.createElement('div');
    base.className = 'pad-stick';
    knobEl = doc.createElement('div');
    knobEl.className = 'pad-stick-knob';
    base.appendChild(knobEl);
    setKnob({ x: 0, y: 0 });
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = base.getBoundingClientRect();
      try { base.setPointerCapture(e.pointerId); } catch { /* */ }
      applyStick(stick.begin(e.pointerId, r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY, r.width / 2));
    });
    base.addEventListener('pointermove', (e) => { e.preventDefault(); applyStick(stick.move(e.pointerId, e.clientX, e.clientY)); });
    const end = (e) => { e.preventDefault(); applyStick(stick.end(e.pointerId)); };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    return base;
  }

  function buildPad() {
    if (!padRoot) return;
    if (padRoot.replaceChildren) padRoot.replaceChildren(); else padRoot.innerHTML = '';
    knobEl = null;
    if (padModeVal === 'stick') padRoot.appendChild(makeStick());
    else for (const [cls, label, key] of [['l', '◀', 'ArrowLeft'], ['u', '▲', 'ArrowUp'], ['d', '▼', 'ArrowDown'], ['r', '▶', 'ArrowRight']]) padRoot.appendChild(makeBtn(cls, label, key));
    padRoot.appendChild(makeBtn('a', 'Z', 'z'));
    padRoot.appendChild(makeBtn('b', 'X', 'x'));
    padRoot.dataset && (padRoot.dataset.mode = padModeVal);
  }

  function updatePad() {
    let coarse = false;
    try { coarse = !!win.matchMedia('(pointer: coarse)').matches; } catch { /* */ }
    // 터치 기기면 가로·세로 모두 가상 패드를 쓴다(예전엔 세로 화면만 켜서 가로로 든 폰에서 이동이 불가능했다).
    pad.enabled = forcePad || coarse;
    if (padRoot) padRoot.hidden = !(pad.enabled && pad.shown);
  }

  api.showPad = (b) => { pad.shown = !!b; updatePad(); };
  api.padMode = () => padModeVal;
  /** 이동 패드 방식: 'buttons'(방향 버튼) | 'stick'(조이스틱). 바꾸면 패드가 누르고 있던 입력을 모두 해제하고 다시 만든다. */
  api.setPadMode = (mode) => {
    const m = normalizePadMode(mode);
    if (m === padModeVal) return;
    releaseAllPad();
    stick.cancel();
    padModeVal = m;
    buildPad();
  };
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
    win.addEventListener('resize', updatePad);
    buildPad();
    updatePad();
  };
  return api;
}
