// 스프라이트·9-slice·숫자 폰트·아이콘·팔레트 사이클링 배경. 모든 좌표는 640×360 논리 정수.
// 순수 부분(frameRect·rampLut·bgCycleLut·numberRuns·nearestIndex)은 DOM 없이 import·테스트된다.
// 사용: main.js 가 initGfx() 를 한 번 부르면 다른 gfx 모듈·씬은 import 만으로 쓴다.
import { PAL, C, drawText } from '../text.js';
import { cycleLut } from '../palettecycle.js';

// ───────── 순수 ─────────
const HEX = PAL.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const KEY_TO_INDEX = new Map(HEX.map((c, i) => [(c[0] << 16) | (c[1] << 8) | c[2], i]));
export const IDENTITY_LUT = Object.freeze(Array.from({ length: 32 }, (_, i) => i));

/** RGB → trip32 인덱스(정확히 일치하지 않으면 최근접). */
export function nearestIndex(r, g, b) {
  const hit = KEY_TO_INDEX.get((r << 16) | (g << 8) | b);
  if (hit !== undefined) return hit;
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < 32; i++) {
    const c = HEX[i];
    const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** 시트 안 프레임 사각형. info = { w, h, cols, frames }. 범위를 벗어나면 프레임 0. */
export function frameRect(info, frame = 0) {
  const cols = Math.max(1, info.cols || 1);
  const f = frame >= 0 && frame < (info.frames || 1) ? frame : 0;
  return { sx: (f % cols) * info.w, sy: Math.floor(f / cols) * info.h, sw: info.w, sh: info.h };
}

/** 램프 이름 → 인덱스 배열(ramps.json 의 `ramps`). */
function rampOf(ramps, i) {
  const name = ramps.primary[String(i)];
  return name ? ramps.ramps[name] : null;
}

/**
 * 모든 색을 "같은 명도 위치의" toRamp 색으로 바꾸는 LUT(램프 위치 비례). 무지개·흰색(31) 등 램프 밖 색은 유지.
 * 예: 비활성 코인 recolor 'mauve', fx_ring 색 매개변수 'cyan'/'orange'/'lime'/'magenta'.
 */
export function rampLut(ramps, toRampName) {
  const to = ramps.ramps[toRampName];
  if (!to) throw new Error(`unknown ramp: ${toRampName}`);
  const lut = [...IDENTITY_LUT];
  for (let i = 0; i < 32; i++) {
    const from = rampOf(ramps, i);
    if (!from || from === to) continue;
    const p = from.indexOf(i);
    if (p < 0) continue;
    const q = from.length === 1 ? 0 : Math.round((p * (to.length - 1)) / (from.length - 1));
    lut[i] = to[q];
  }
  return lut;
}

/** 램프를 따라 steps 칸 이동(음수 = 어둡게)하는 LUT. 램프 밖 색은 유지, 끝에서 멈춘다. */
export function rampShiftLut(ramps, steps) {
  const lut = [...IDENTITY_LUT];
  for (let i = 0; i < 32; i++) {
    const r = rampOf(ramps, i);
    if (!r) continue;
    const p = r.indexOf(i);
    if (p < 0) continue;
    lut[i] = r[Math.max(0, Math.min(r.length - 1, p + steps))];
  }
  return lut;
}

/**
 * 배경 레이어별 사이클(assets/bg/<id>.json `cycles`)로 LUT 를 만든다.
 * 의미: 스텝 s 에서 indices[k] 인 픽셀은 indices[(k − dir·s) mod n] 로 보인다. s = floor(ticks × fps / 60).
 * phaseQ = palettecycle 시계(1/4틱 단위, 트립 단계 속도 배율 반영). reduceFx → 항등.
 */
export function bgCycleLut(cycles, phaseQ, { reduceFx = false, layer = 'far' } = {}) {
  const lut = [...IDENTITY_LUT];
  if (reduceFx || !cycles) return lut;
  for (const c of cycles) {
    if (c.layer && c.layer !== layer) continue;
    const n = c.indices.length;
    const dir = c.dir || 1;
    const s = Math.floor((phaseQ / 4) * (c.fps / 60));
    c.indices.forEach((idx, k) => { lut[idx] = c.indices[((((k - dir * s) % n) + n) % n)]; });
  }
  return lut;
}

/**
 * 배경 루프 시트(assets/bg/<id>_loop.json { frames, fps, x, y })의 현재 프레임 = floor(ticks × fps / 60) mod frames.
 * phaseQ = palettecycle 시계(1/4틱). reduceFx·메타 없음·프레임 1장 → 0(정지 폴백 = far 그대로).
 */
export function bgLoopFrame(meta, phaseQ, { reduceFx = false } = {}) {
  if (reduceFx || !meta || !(meta.frames > 1)) return 0;
  const n = meta.frames | 0;
  const s = Math.floor(((phaseQ || 0) / 4) * ((meta.fps || 8) / 60));
  return ((s % n) + n) % n;
}

/** 배경 wobble(far 레이어 행 오프셋). 정수 px. */
export function wobbleDx(w, y, ticks) {
  return Math.round(w.amp * Math.sin(y / (w.ydiv || 15) + (2 * Math.PI * ticks) / (60 * (w.period_s || 4))));
}

/** 숫자 폰트 배치: 문자열 → [{ch, frame, x}] 와 전체 폭. 글자 폭 6(글리프 5 + 간격 1), 공백 3. */
export const NUM_CHARSET = '0123456789+-×%';
/** 숫자 폰트(NUM_CHARSET + x/X + 공백)에 없는 글자가 있는가. */
export function hasUnsupportedGlyph(text) {
  for (const ch of String(text)) {
    if (ch === ' ' || ch === 'x' || ch === 'X') continue;
    if (NUM_CHARSET.indexOf(ch) < 0) return true;
  }
  return false;
}

export function numberRuns(text, { scale = 1, gap = 0 } = {}) {
  const runs = [];
  let x = 0;
  for (const ch of String(text)) {
    if (ch === ' ') { x += 3 * scale; continue; }
    const frame = NUM_CHARSET.indexOf(ch === 'x' || ch === 'X' ? '×' : ch);
    if (frame < 0) continue;
    runs.push({ ch, frame, x });
    x += 6 * scale + gap;
  }
  return { runs, width: Math.max(0, x - gap - scale) };
}


/** 인덱스 스프라이트의 평균 밝기(0~1, 불투명 픽셀 기준). 어두운 종족 림라이트 판정용. */
export function lumaOf(idx) {
  let sum = 0; let n = 0;
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    if (v === 255) continue;
    const c = HEX[v];
    sum += 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    n++;
  }
  return n ? sum / n / 255 : 1;
}
export const DARK_LUMA = 0.3;

/** 림라이트 마스크: 불투명 픽셀에 4-이웃으로 닿은 투명 픽셀 = 1(바깥 1px 테두리), 그 바깥 한 겹 = 2(은은한 글로우). */
export function rimMask(idx, w, h) {
  const out = new Uint8Array(w * h);
  const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && idx[y * w + x] !== 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (idx[y * w + x] !== 255) continue;
      if (op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1)) out[y * w + x] = 1;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (idx[y * w + x] !== 255 || out[y * w + x]) continue;
      const nb = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && out[yy * w + xx] === 1;
      if (nb(x - 1, y) || nb(x + 1, y) || nb(x, y - 1) || nb(x, y + 1)) out[y * w + x] = 2;
    }
  }
  return out;
}

// ───────── 상태(initGfx) ─────────
const G = { assets: null, byId: new Map(), ramps: null, bgMeta: {}, mk: null, cycles: null };
const sheetIdx = new Map(); // id → { w, h, idx: Uint8Array(255 = 투명) }
const lutCache = new Map(); // key → canvas (LRU)
const silCache = new Map();
const LUT_CACHE_MAX = 28;
const SHEET_IDX_MAX = 120;

function defaultMk(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function initGfx({ assets, manifest, ramps, bgMeta = {}, cycles = null, createCanvas } = {}) {
  G.assets = assets;
  G.byId = new Map(manifest.assets.map((a) => [a.id, a]));
  G.ramps = ramps;
  G.bgMeta = bgMeta;
  G.cycles = cycles;
  G.mk = createCanvas || defaultMk;
  sheetIdx.clear();
  lutCache.clear();
  silCache.clear();
  rimCache.clear();
  rampCache.clear();
}
export const gfxReady = () => !!G.assets;

/** 에셋 정보 { id, w, h, frames, cols, rows, img, loaded } — w,h = 프레임 크기. */
export function assetInfo(id) {
  const a = G.byId.get(id);
  const img = G.assets.get(id);
  const loaded = G.assets.status(id) === 'loaded';
  const w = a ? a.w : img.width;
  const h = a ? a.h : img.height;
  const cols = Math.max(1, Math.floor(img.width / w));
  const rows = Math.max(1, Math.floor(img.height / h));
  return { id, w, h, frames: loaded ? cols * rows : 1, cols, rows, img, loaded };
}

function indexed(id, img) {
  let e = sheetIdx.get(id);
  if (e && e.src === img) return e;
  const w = img.width;
  const h = img.height;
  const c = G.mk(w, h);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  const idx = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < idx.length; i++, p += 4) idx[i] = d[p + 3] < 128 ? 255 : nearestIndex(d[p], d[p + 1], d[p + 2]);
  e = { w, h, idx, src: img };
  sheetIdx.set(id, e);
  if (sheetIdx.size > SHEET_IDX_MAX) sheetIdx.delete(sheetIdx.keys().next().value); // 오래된 인덱스부터 버린다(필요하면 다시 계산)
  return e;
}

function lruSet(map, key, val, max) {
  map.set(key, val);
  if (map.size > max) map.delete(map.keys().next().value);
}

/** 시트 전체에 LUT 를 적용한 오프스크린 캔버스(캐시, key 가 같으면 재사용). */
export function lutCanvas(id, lut, key) {
  const img = G.assets.get(id);
  const ck = `${id}|${key}`;
  const hit = lutCache.get(ck);
  if (hit && hit.src === img) { lutCache.delete(ck); lutCache.set(ck, hit); return hit.c; }
  const e = indexed(id, img);
  const c = G.mk(e.w, e.h);
  const x = c.getContext('2d');
  const out = x.createImageData(e.w, e.h);
  const d = out.data;
  for (let i = 0, p = 0; i < e.idx.length; i++, p += 4) {
    const v = e.idx[i];
    if (v === 255) continue;
    const col = HEX[lut[v]];
    d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  lruSet(lutCache, ck, { c, src: img }, LUT_CACHE_MAX);
  return c;
}

const rampCache = new Map();
export function recolorLut(name) {
  let l = rampCache.get(name);
  if (!l) { l = rampLut(G.ramps, name); rampCache.set(name, l); }
  return l;
}

const shiftCache = new Map();
/** 램프를 따라 steps 칸 어둡게(음수)/밝게(양수) 하는 LUT(캐시). */
export function shiftLut(steps) {
  let l = shiftCache.get(steps);
  if (!l) { l = rampShiftLut(G.ramps, steps); shiftCache.set(steps, l); }
  return l;
}

/** 에셋 시트의 인덱스 배열 { w, h, idx(255=투명) }. 로드 전이면 null. */
export function spriteIndices(id) {
  if (G.assets.status(id) !== 'loaded') return null;
  return indexed(id, G.assets.get(id));
}


const rimCache = new Map();
/** 어두운 스프라이트용 림라이트 캔버스(첫 프레임 크기). 바깥 1px = rim 색, 그 바깥 한 겹 = glow 색(반투명). 없으면 null. */
export function rimCanvas(id, rim = PAL[20], glow = PAL[19]) {
  const img = G.assets.get(id);
  if (G.assets.status(id) !== 'loaded') return null;
  const k = `${id}|${rim}|${glow}`;
  const hit = rimCache.get(k);
  if (hit && hit.src === img) return hit.c;
  const e = indexed(id, img);
  const m = rimMask(e.idx, e.w, e.h);
  const c = G.mk(e.w, e.h);
  const x = c.getContext('2d');
  x.fillStyle = glow;
  x.globalAlpha = 0.45;
  for (let i = 0; i < m.length; i++) if (m[i] === 2) x.fillRect(i % e.w, (i / e.w) | 0, 1, 1);
  x.globalAlpha = 1;
  x.fillStyle = rim;
  for (let i = 0; i < m.length; i++) if (m[i] === 1) x.fillRect(i % e.w, (i / e.w) | 0, 1, 1);
  lruSet(rimCache, k, { c, src: img, dark: lumaOf(e.idx) < DARK_LUMA }, 120);
  return c;
}
/** 이 스프라이트가 어두워서 림라이트가 필요한가(로드 전이면 false). */
// 회색조·저대비라 어두운 배경에서 윤곽이 묻히는 적(플레이테스트 DY-22): 밝기와 무관하게 림라이트를 켠다(에셋 재채색은 FIXES.md '교체 후보').
const LOW_CONTRAST = new Set(['alien_pixel_monk', 'alien_sand_dealer_jr', 'alien_mush_knight', 'alien_bishop_shadow', 'alien_moon_rabbit']);
export function needsRim(id) {
  if (G.assets.status(id) !== 'loaded') return false;
  const e = indexed(id, G.assets.get(id));
  if (e.dark === undefined) e.dark = lumaOf(e.idx) < DARK_LUMA || LOW_CONTRAST.has(id);
  return e.dark;
}

/** 실루엣(단색) 캔버스 — 흰 플래시·외곽 링·색수차에 쓴다. 프레임 단위 캐시. */
export function silhouette(id, color, frame = 0) {
  const img = G.assets.get(id);
  const info = assetInfo(id);
  const k = `${id}|${frame}|${color}`;
  const hit = silCache.get(k);
  if (hit && hit.src === img) return hit.c;
  const r = frameRect(info, frame);
  const c = G.mk(r.sw, r.sh);
  const x = c.getContext('2d');
  x.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, r.sw, r.sh);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, r.sw, r.sh);
  lruSet(silCache, k, { c, src: img }, 300);
  return c;
}

// ───────── 그리기 ─────────
/**
 * 에셋 한 프레임을 그린다. (x,y) = 좌상단(anchor 'center' 면 중심, 'bottom' 이면 바닥 중앙).
 * opts: frame, scale(정수), flipH, alpha, anchor, recolor('mauve'|'cyan'|…), lut + lutKey,
 *       rim(true = 어두운 스프라이트면 림라이트, 'force' = 항상), tint(단색 실루엣 색) + tintAlpha(기본 1 = 완전 덮기), w/h(강제 크기; 엠블럼 압축용)
 */
export function drawAsset(g, id, x, y, o = {}) {
  const info = assetInfo(id);
  const r = frameRect(info, o.frame || 0);
  const sc = o.scale || 1;
  const dw = o.w !== undefined ? o.w : Math.round(r.sw * sc);
  const dh = o.h !== undefined ? o.h : Math.round(r.sh * sc);
  let dx = Math.round(x);
  let dy = Math.round(y);
  if (o.anchor === 'center') { dx -= dw >> 1; dy -= dh >> 1; } else if (o.anchor === 'bottom') { dx -= dw >> 1; dy -= dh; }
  let src = info.img;
  if (info.loaded) {
    if (o.recolor) src = lutCanvas(id, recolorLut(o.recolor), `rc:${o.recolor}`);
    else if (o.lut) src = lutCanvas(id, o.lut, o.lutKey || o.lut.join(','));
  }
  const prev = g.globalAlpha;
  if (o.alpha !== undefined && o.alpha !== 1) g.globalAlpha = prev * o.alpha;
  const draw = (img, sx, sy) => {
    if (o.flipH) {
      g.save();
      g.translate(dx + dw, dy);
      g.scale(-1, 1);
      g.drawImage(img, sx, sy, r.sw, r.sh, 0, 0, dw, dh);
      g.restore();
    } else g.drawImage(img, sx, sy, r.sw, r.sh, dx, dy, dw, dh);
  };
  const full = o.tint && (o.tintAlpha === undefined || o.tintAlpha >= 1);
  if (o.rim && info.loaded && (o.rim === true ? needsRim(id) : true)) { const rc = rimCanvas(id); if (rc) draw(rc, r.sx, r.sy); }
  if (!full) draw(src, r.sx, r.sy);
  if (o.tint) {
    const sil = silhouette(id, o.tint, o.frame || 0);
    const pa = g.globalAlpha;
    if (o.tintAlpha !== undefined) g.globalAlpha = pa * o.tintAlpha;
    if (o.flipH) {
      g.save();
      g.translate(dx + dw, dy);
      g.scale(-1, 1);
      g.drawImage(sil, 0, 0, r.sw, r.sh, 0, 0, dw, dh);
      g.restore();
    } else g.drawImage(sil, 0, 0, r.sw, r.sh, dx, dy, dw, dh);
    g.globalAlpha = pa;
  }
  g.globalAlpha = prev;
  return { x: dx, y: dy, w: dw, h: dh };
}

/** 9-slice. id = ui_frame_* 등 시트, opts: slice(기본 8), frame(상태 프레임), alpha. 모서리는 1배율. */
export function drawPanel(g, id, x, y, w, h, o = {}) {
  const info = assetInfo(id);
  const r = frameRect(info, o.frame || 0);
  const slice = o.slice !== undefined ? o.slice : id.startsWith('ui_tab') ? 5 : id.startsWith('ui_bar') ? 3 : 8;
  const img = info.img;
  const X = Math.round(x);
  const Y = Math.round(y);
  const s = Math.max(1, Math.min(slice, w >> 1, h >> 1));
  const mw = r.sw - slice * 2;
  const mh = r.sh - slice * 2;
  const cx = r.sx + slice;
  const cy = r.sy + slice;
  const rx = r.sx + r.sw - slice;
  const ry = r.sy + r.sh - slice;
  const iw = w - s * 2;
  const ih = h - s * 2;
  const prev = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
  g.drawImage(img, r.sx, r.sy, s, s, X, Y, s, s);
  g.drawImage(img, rx + (slice - s), r.sy, s, s, X + w - s, Y, s, s);
  g.drawImage(img, r.sx, ry + (slice - s), s, s, X, Y + h - s, s, s);
  g.drawImage(img, rx + (slice - s), ry + (slice - s), s, s, X + w - s, Y + h - s, s, s);
  if (iw > 0 && mw > 0) {
    g.drawImage(img, cx, r.sy, mw, s, X + s, Y, iw, s);
    g.drawImage(img, cx, ry + (slice - s), mw, s, X + s, Y + h - s, iw, s);
  }
  if (ih > 0 && mh > 0) {
    g.drawImage(img, r.sx, cy, s, mh, X, Y + s, s, ih);
    g.drawImage(img, rx + (slice - s), cy, s, mh, X + w - s, Y + s, s, ih);
  }
  if (iw > 0 && ih > 0 && mw > 0 && mh > 0) g.drawImage(img, cx, cy, mw, mh, X + s, Y + s, iw, ih);
  g.globalAlpha = prev;
}

/** 팝업 숫자 글리프 시트(fx_num_dmg|heal|block|luck)로 숫자·기호(+ - × %)를 그린다. align: left|center|right. 반환 { w, h }. */
export function drawNumber(g, value, x, y, o = {}) {
  const sheet = o.sheet || 'fx_num_dmg';
  const sc = o.scale || 1;
  // 숫자 폰트에 없는 글자(소수점 등)가 섞이면 글자가 조용히 사라지지 않게 일반 텍스트로 대신 그린다
  if (hasUnsupportedGlyph(value)) {
    const color = { fx_num_heal: C.lime_3, fx_num_block: C.cyan_3, fx_num_luck: C.yellow_3 }[sheet] || C.orange_3;
    drawText(g, String(value), x, y, { font: sc >= 2 ? 'lg' : 'md', align: o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'left', color, alpha: o.alpha, shadow: C.void, outline: C.ink_purple });
    return { w: String(value).length * 6 * sc, h: 8 * sc };
  }
  const { runs, width } = numberRuns(String(value), { scale: sc, gap: o.gap || 0 });
  const dx = Math.round(o.align === 'center' ? x - (width >> 1) : o.align === 'right' ? x - width : x);
  const prev = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
  if (o.outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const r of runs) drawAsset(g, sheet, dx + r.x + ox, y + oy, { frame: r.frame, scale: sc, tint: o.outline }); // 어두운 배경·밝은 몸통 모두에서 읽히게 1px 외곽선
  for (const r of runs) drawAsset(g, sheet, dx + r.x, y, { frame: r.frame, scale: sc });
  g.globalAlpha = prev;
  return { w: width, h: 8 * sc };
}

/** 아이콘(icon_*, consum_*, relic_* …) — 없는 id 면 아무것도 그리지 않는다. opts 는 drawAsset 과 같음. */
export function drawIcon(g, id, x, y, o = {}) {
  if (!G.byId.has(id)) return null;
  return drawAsset(g, id, x, y, o);
}

// ───────── 배경 ─────────
const BG_LAYERS = ['far', 'mid', 'near'];

/**
 * 패럴랙스 배경. bgId = 'bg_title' | 'bg_act1' … (레이어 `<bgId>_far|_mid|_near` 중 있는 것만).
 * clock = palettecycle 시계(1/4틱). opts: camera {x,y}(far 0 · mid 0.25 · near 0.5 배, 정수), reduceFx, dim(0~1 어둡게),
 * layers(기본 전부), scrollY(맵 세로 순환 타일: mid 를 mod 360), cycleMul 은 clock 에 이미 반영됨.
 */
export function drawBackground(g, bgId, clock, o = {}) {
  const meta = G.bgMeta[bgId];
  const cam = o.camera || { x: 0, y: 0 };
  const reduce = !!o.reduceFx;
  const ticks = (clock && clock.bg_glow) || 0;
  const want = o.layers || BG_LAYERS;
  for (const name of want) {
    const id = `${bgId}_${name}`;
    if (!G.byId.has(id)) continue;
    const info = assetInfo(id);
    let src = info.img;
    if (name === 'far' && info.loaded) {
      let lut = null;
      let key = '';
      if (meta && meta.cycles) {
        lut = bgCycleLut(meta.cycles, ticks, { reduceFx: reduce, layer: 'far' });
        key = `bg:${lut.join('')}`;
      } else if (G.cycles && clock) {
        lut = cycleLut(G.cycles, clock, { groups: ['bg_glow', 'bg_deep'], reduceFx: reduce });
        key = `cy:${lut.join('')}`;
      }
      if (lut && key && !lut.every((v, i) => v === i)) src = lutCanvas(id, lut, key);
    }
    const par = name === 'far' ? 0 : name === 'mid' ? 0.25 : 0.5;
    const ox = reduce ? 0 : Math.round(-cam.x * par);
    let oy = reduce ? 0 : Math.round(-cam.y * par);
    const w = info.w;
    const h = info.h;
    if (name === 'far' && meta && meta.wobble && !reduce) {
      const wb = meta.wobble;
      const t = ticks / 4;
      g.drawImage(src, 0, 0, w, h, ox, oy, w, h); // 기본(wobble 범위 밖 포함)
      for (let y = wb.y0; y < Math.min(wb.y1, h); y += 2) g.drawImage(src, 0, y, w, 2, ox + wobbleDx(wb, y, t), oy + y, w, 2);
    } else if (meta && meta.tile_y && meta.tile_y.layer === name) {
      const p = meta.tile_y.period;
      const sy = ((Math.round((o.scrollY || 0) * par) % p) + p) % p;
      g.drawImage(src, 0, 0, w, h, ox, -sy, w, h);
      g.drawImage(src, 0, 0, w, h, ox, p - sy, w, h);
    } else {
      g.drawImage(src, 0, 0, w, h, ox, oy, w, h);
    }
    // 루프 시트(far 의 움직이는 부분만 잘라 둔 프레임들): 프레임 0 은 far 와 같으므로 1 이상일 때만 덧그린다
    const lid = `${bgId}_loop`;
    const lm = name === 'far' && G.bgMeta[lid];
    if (lm && G.byId.has(lid)) {
      const lf = bgLoopFrame(lm, ticks, { reduceFx: reduce });
      const li = lf > 0 && assetInfo(lid);
      if (li && li.loaded) {
        const r = frameRect(li, lf);
        g.drawImage(li.img, r.sx, r.sy, r.sw, r.sh, ox + (lm.x || 0), oy + (lm.y || 0), r.sw, r.sh);
      }
    }
  }
  if (o.dim) { g.globalAlpha = o.dim; g.fillStyle = PAL[0]; g.fillRect(0, 0, 640, 360); g.globalAlpha = 1; }
}

/** 로고 등 단일 PNG 에 사이클 LUT(그룹별 인덱스 링)를 적용해 그린다. rings = [[…인덱스], …], fps. */
export function ringLut(rings, ticks, { fps = 6, reduceFx = false, dir = 1 } = {}) {
  const lut = [...IDENTITY_LUT];
  if (reduceFx) return lut;
  const s = Math.floor((ticks * fps) / 60);
  for (const ring of rings) {
    const n = ring.length;
    ring.forEach((idx, k) => { lut[idx] = ring[((((k - dir * s) % n) + n) % n)]; });
  }
  return lut;
}
