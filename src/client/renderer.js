// 렌더러: 640×360 오프스크린 → 화면(정수 배율), 흔들림·플래시·페이드, 스프라이트·9-slice 헬퍼.
import { computeViewport } from './viewport.js';
import { LOGICAL_W, LOGICAL_H } from '../shared/constants.js';
import { setTextLayer, flushTextLayer } from './text.js';

const BUTTON_STATES = { normal: { x: 0, y: 0, w: 24, h: 24 }, hover: { x: 24, y: 0, w: 24, h: 24 }, disabled: { x: 48, y: 0, w: 24, h: 24 }, pressed: { x: 72, y: 0, w: 24, h: 24 } };
const HP_FRAMES = { bg: { x: 0, y: 0, w: 8, h: 8, slice: 3 }, fill: { x: 8, y: 0, w: 8, h: 8, slice: 2 } };

function defaultCanvas(doc, w, h) {
  const c = doc.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createRenderer({ canvas, assets, win = window, doc = document, createCanvas } = {}) {
  const mk = createCanvas || ((w, h) => defaultCanvas(doc, w, h));
  const off = mk(LOGICAL_W, LOGICAL_H);
  const g = off.getContext('2d');
  g.imageSmoothingEnabled = false;
  setTextLayer(g);
  const sctx = canvas.getContext('2d', { alpha: false });

  let vp = computeViewport(LOGICAL_W, LOGICAL_H, 1);
  let forced = null;
  let lastKey = '';
  let shakeS = null; // { px, left, total, ox, oy }
  let flashS = null; // { color, left, total }
  let fadeS = null; // { color, from, to, left, total, resolve }
  const tintCache = new Map();

  function resize() {
    const dpr = win.devicePixelRatio || 1;
    let f = forced;
    if (!f) {
      // 작은 화면(세로 폰 등)은 정수 배율이면 화면이 너무 작게 남는다 → 25% 이상 낭비되면 소수 배율로 꽉 채운다
      const fit = Math.min((win.innerWidth * dpr) / LOGICAL_W, (win.innerHeight * dpr) / LOGICAL_H);
      if (fit >= 1 && fit < 4 && fit / Math.floor(fit) >= 1.25) f = fit;
    }
    vp = computeViewport(win.innerWidth, win.innerHeight, dpr, f);
    lastKey = `${win.innerWidth}x${win.innerHeight}@${dpr}|${forced}`;
    if (canvas.width !== vp.canvasW) canvas.width = vp.canvasW;
    if (canvas.height !== vp.canvasH) canvas.height = vp.canvasH;
    const st = canvas.style;
    st.width = `${vp.cssW}px`;
    st.height = `${vp.cssH}px`;
    st.left = `${vp.offsetX}px`;
    st.top = `${vp.offsetY}px`;
    sctx.imageSmoothingEnabled = false;
    return vp;
  }

  function present() {
    const dpr = win.devicePixelRatio || 1;
    if (lastKey !== `${win.innerWidth}x${win.innerHeight}@${dpr}|${forced}`) resize();
    const s = vp.scale;
    // 정수 배율이면 최근접(픽셀 선명), 소수 배율(작은 화면 축소 등)이면 보간해서 글자가 뭉개지지 않게
    sctx.imageSmoothingEnabled = Math.abs(s - Math.round(s)) > 0.01;
    sctx.imageSmoothingQuality = 'high';
    const ox = shakeS ? Math.round(shakeS.ox * s) : 0;
    const oy = shakeS ? Math.round(shakeS.oy * s) : 0;
    if (ox || oy) {
      sctx.fillStyle = '#05030f';
      sctx.fillRect(0, 0, vp.canvasW, vp.canvasH);
    }
    sctx.drawImage(off, ox, oy, vp.canvasW, vp.canvasH);
    flushTextLayer(sctx, vp.canvasW / LOGICAL_W, ox, oy); // UIQ5: 또렷 글꼴(비픽셀)은 화면 해상도로 직접
    if (flashS) {
      sctx.globalAlpha = flashS.left / flashS.total;
      sctx.fillStyle = flashS.color;
      sctx.fillRect(0, 0, vp.canvasW, vp.canvasH);
      sctx.globalAlpha = 1;
    }
    if (fadeS && fadeS.alpha > 0) {
      sctx.globalAlpha = fadeS.alpha;
      sctx.fillStyle = fadeS.color;
      sctx.fillRect(0, 0, vp.canvasW, vp.canvasH);
      sctx.globalAlpha = 1;
    }
  }

  function update() {
    if (shakeS) {
      shakeS.left--;
      if (shakeS.left <= 0) shakeS = null;
      else {
        const m = Math.max(1, Math.round(shakeS.px * (shakeS.left / shakeS.total)));
        shakeS.ox = Math.round((Math.random() * 2 - 1) * m);
        shakeS.oy = Math.round((Math.random() * 2 - 1) * m);
      }
    }
    if (flashS && --flashS.left <= 0) flashS = null;
    if (fadeS) {
      fadeS.left--;
      const p = Math.max(0, fadeS.left) / fadeS.total;
      fadeS.alpha = fadeS.to + (fadeS.from - fadeS.to) * p;
      if (fadeS.left <= 0) {
        const f = fadeS;
        fadeS.alpha = f.to;
        if (f.to === 0) fadeS = null;
        else fadeS.done = true;
        f.resolve();
      }
    }
  }

  function fade(color, frames, from, to) {
    if (fadeS && !fadeS.done) fadeS.resolve();
    return new Promise((resolve) => {
      fadeS = { color, from, to, left: Math.max(1, frames), total: Math.max(1, frames), alpha: from, resolve };
    });
  }

  // ───────── 스프라이트 ─────────
  function tintedFrame(id, img, sx, sy, sw, sh, color) {
    const key = `${id}|${sx},${sy},${sw},${sh}|${color}`;
    const hit = tintCache.get(key);
    if (hit && hit.src === img) return hit.c;
    const c = mk(sw, sh);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, sw, sh);
    if (tintCache.size > 400) tintCache.clear();
    tintCache.set(key, { src: img, c });
    return c;
  }

  function drawSprite(gg, id, x, y, o = {}) {
    const img = assets.get(id);
    const iw = img.width;
    const ih = img.height;
    const fw = o.frameW || iw;
    const fh = o.frameH || ih;
    const frame = o.frame || 0;
    const sx = (frame * fw) % Math.max(iw, 1);
    const sy = Math.floor((frame * fw) / Math.max(iw, 1)) * fh;
    const sc = o.scale || 1;
    const dw = Math.round(fw * sc);
    const dh = Math.round(fh * sc);
    let dx = Math.round(x);
    let dy = Math.round(y);
    if (o.anchor === 'center') { dx -= dw >> 1; dy -= dh >> 1; } else if (o.anchor === 'bottom') { dx -= dw >> 1; dy -= dh; }
    const prev = gg.globalAlpha;
    if (o.alpha !== undefined && o.alpha !== 1) gg.globalAlpha = prev * o.alpha;
    // o.shear: 발끝(박스 바닥 중앙) 기준 가로 전단 — 위쪽일수록 오른쪽(+)으로 기운다. 단일 이미지에서 "공격 기울임" 자세를 합성할 때 쓴다.
    const sheared = !!o.shear && !o.flip;
    if (sheared) {
      const fx = dx + (dw >> 1);
      const fy = dy + dh;
      gg.save();
      gg.translate(fx, fy);
      gg.transform(1, 0, -o.shear, 1, 0, 0);
      gg.translate(-fx, -fy);
    }
    if (o.flip) {
      gg.save();
      gg.translate(dx + dw, dy);
      gg.scale(-1, 1);
      dx = 0;
      dy = 0;
    }
    const tintOnly = o.tint && (o.tintAlpha === undefined || o.tintAlpha >= 1);
    const prevSmooth = gg.imageSmoothingEnabled;
    if (o.smooth) gg.imageSmoothingEnabled = true;
    if (!tintOnly) gg.drawImage(img, sx, sy, fw, fh, dx, dy, dw, dh);
    if (o.tint) {
      const t = tintedFrame(id, img, sx, sy, fw, fh, o.tint);
      const pa = gg.globalAlpha;
      if (o.tintAlpha !== undefined) gg.globalAlpha = pa * o.tintAlpha;
      gg.drawImage(t, 0, 0, fw, fh, dx, dy, dw, dh);
      gg.globalAlpha = pa;
    }
    gg.imageSmoothingEnabled = prevSmooth;
    if (o.flip || sheared) gg.restore();
    gg.globalAlpha = prev;
  }

  function drawFrame(gg, id, frame, x, y, frameW, o = {}) {
    drawSprite(gg, id, x, y, { ...o, frame, frameW });
  }

  /** 시트 영역 src 를 9-slice 로 w×h 에 그린다. 모서리 1배율. */
  function nine(gg, img, src, slice, x, y, w, h) {
    const s = Math.max(1, Math.min(slice, w >> 1, h >> 1));
    const mw = src.w - slice * 2;
    const mh = src.h - slice * 2;
    const X = Math.round(x);
    const Y = Math.round(y);
    const cx = src.x + slice;
    const cy = src.y + slice;
    const rx = src.x + src.w - slice;
    const ry = src.y + src.h - slice;
    const iw = w - s * 2;
    const ih = h - s * 2;
    // 모서리(slice 가 s 로 줄면 원본 일부만 사용)
    gg.drawImage(img, src.x, src.y, s, s, X, Y, s, s);
    gg.drawImage(img, rx + (slice - s), src.y, s, s, X + w - s, Y, s, s);
    gg.drawImage(img, src.x, ry + (slice - s), s, s, X, Y + h - s, s, s);
    gg.drawImage(img, rx + (slice - s), ry + (slice - s), s, s, X + w - s, Y + h - s, s, s);
    if (iw > 0 && mw > 0) {
      gg.drawImage(img, cx, src.y, mw, s, X + s, Y, iw, s);
      gg.drawImage(img, cx, ry + (slice - s), mw, s, X + s, Y + h - s, iw, s);
    }
    if (ih > 0 && mh > 0) {
      gg.drawImage(img, src.x, cy, s, mh, X, Y + s, s, ih);
      gg.drawImage(img, rx + (slice - s), cy, s, mh, X + w - s, Y + s, s, ih);
    }
    if (iw > 0 && ih > 0 && mw > 0 && mh > 0) gg.drawImage(img, cx, cy, mw, mh, X + s, Y + s, iw, ih);
  }

  function drawNine(gg, id, x, y, w, h, o = {}) {
    const img = assets.get(id);
    let src = o.src;
    let slice = o.slice || 8;
    if (!src) {
      if (id === 'ui_button') src = BUTTON_STATES[o.state || 'normal'] || BUTTON_STATES.normal;
      else src = { x: 0, y: 0, w: img.width, h: img.height };
    }
    nine(gg, img, src, slice, x, y, w, h);
  }

  function drawBar(gg, x, y, w, h, ratio, o = {}) {
    const r = Math.max(0, Math.min(1, ratio));
    const fw = Math.round((w - 2) * r);
    if (o.bg || o.fill) {
      gg.fillStyle = o.bg || '#8a2a1a';
      gg.fillRect(x, y, w, h);
      gg.fillStyle = o.fill || '#ff8a3a';
      gg.fillRect(x + 1, y + 1, fw, h - 2);
      return;
    }
    const img = assets.get('ui_bar_hp');
    nine(gg, img, HP_FRAMES.bg, HP_FRAMES.bg.slice, x, y, w, h);
    if (fw > 0) {
      gg.save();
      gg.beginPath();
      gg.rect(x + 1, y + 1, fw, h - 2);
      gg.clip();
      nine(gg, img, HP_FRAMES.fill, HP_FRAMES.fill.slice, x + 1, y + 1, w - 2, h - 2);
      gg.restore();
    }
  }

  async function toggleFullscreen() {
    const d = doc;
    try {
      if (d.fullscreenElement) await d.exitFullscreen();
      else await d.documentElement.requestFullscreen();
    } catch { /* 허용되지 않음(iOS 등) */ }
  }

  if (win.addEventListener) {
    win.addEventListener('resize', resize);
    if (doc.addEventListener) doc.addEventListener('fullscreenchange', resize);
  }
  resize();

  return {
    g,
    canvas: off,
    screen: canvas,
    get viewport() { return vp; },
    resize,
    present,
    update,
    shake(px, frames) { px = Math.min(4, px); frames = Math.min(12, frames); shakeS = { px, left: frames, total: frames, ox: 0, oy: 0 }; }, // UIQ3: 상한 ≤ 4px·12틱(§6.1 T3)
    flash(color, frames) { flashS = { color, left: frames, total: frames }; },
    fadeTo: (color, frames) => fade(color, frames, 0, 1),
    fadeFrom: (color, frames) => fade(color, frames, 1, 0),
    snapshot() {
      const c = mk(LOGICAL_W, LOGICAL_H);
      c.getContext('2d').drawImage(off, 0, 0);
      return c;
    },
    toggleFullscreen,
    isFullscreen: () => !!doc.fullscreenElement,
    setScale(n) { forced = n || null; resize(); },
    drawSprite,
    drawFrame,
    drawIcon: drawSprite,
    drawNine,
    drawBar,
    tinted: (id, color) => {
      const img = assets.get(id);
      return tintedFrame(id, img, 0, 0, img.width, img.height, color);
    },
  };
}
