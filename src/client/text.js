// 텍스트: 픽셀 폰트를 안티앨리어싱 없이 그린다(글리프를 임계값 처리한 비트맵 캐시). dsr32 색 토큰 export.
// 최상위에서 DOM 접근 없음(Node 테스트가 wrapText 를 import 할 수 있다).
import { FLAME, chars, badgeOf, badgeWidth, sizeForFont, SIZES, paintBadge } from './gfx/heaticon.js';

// trip32(ART_BIBLE §2.1) — 인덱스 = palette/trip32.hex 줄 번호. 색을 직접 쓰지 말고 C 토큰(램프 이름)·인덱스를 쓴다.
export const PAL = Object.freeze([
  '#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e',
  '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f',
  '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e',
  '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa',
]);

export const NAMES = Object.freeze(['void', 'midnight', 'indigo', 'deep_purple', 'ultra_dark', 'plum', 'ink_purple', 'magenta_1', 'magenta_2', 'magenta_3', 'magenta_4',
  'cyan_1', 'cyan_2', 'cyan_3', 'cyan_4', 'lime_1', 'lime_2', 'lime_3', 'lime_4', 'violet_2', 'violet_3', 'violet_4', 'orange_1', 'orange_2', 'orange_3', 'orange_4',
  'yellow_2', 'yellow_3', 'yellow_4', 'mauve_1', 'mauve_2', 'white']);
const ALIAS = { ink: 0, paper: 31, text: 31, sub: 30, dim: 29, gold: 27, cyan: 13, foam: 14, cream: 28, pink: 9, neon: 20, red: 23, coral: 24, lamp: 26, fog: 30, gray: 29, slate: 3, deep: 1, panel: 1, heads: 24, tails: 13, good: 17, mojo: 20 };
export const C = Object.freeze({ ...Object.fromEntries(NAMES.map((n, i) => [n, PAL[i]])), ...Object.fromEntries(Object.entries(ALIAS).map(([k, i]) => [k, PAL[i]])) });
/** 팔레트 인덱스 → 색 문자열 */
export const col = (i) => PAL[i];

export const FONTS = Object.freeze({
  sm: Object.freeze({ family: 'Galmuri9', size: 10, lh: 10 }),
  md: Object.freeze({ family: 'Galmuri11', size: 12, lh: 12 }),
  lg: Object.freeze({ family: 'neodgm', size: 16, lh: 18 }),
});

let canvasFactory = () => document.createElement('canvas');
let measureOverride = null;
let scratch = null;
const widthCache = new Map();

export function setCanvasFactory(fn) { canvasFactory = fn; scratch = null; }
/** 테스트용: (text, fontKey) → 폭. null 이면 기본(캔버스 측정 → 휴리스틱) */
export function setMeasure(fn) { measureOverride = fn; widthCache.clear(); }
/** 테스트용: 지금 걸린 측정 함수(단일 프로세스 테스트가 자기 측정을 걸었다가 되돌릴 때). */
export const getMeasure = () => measureOverride;

export async function loadFonts(doc = document) {
  if (!doc.fonts) return;
  const loads = [];
  for (const f of Object.values(FONTS)) loads.push(doc.fonts.load(`${f.size}px ${f.family}`, '가A1'));
  await Promise.all(loads);
  widthCache.clear();
  glyphCache.clear();
  for (const k of Object.keys(inkMetrics)) delete inkMetrics[k];
}

const isWide = (ch) => /[ᄀ-ᇿ　-〿㄰-㆏가-힯一-鿿＀-￯…▶★☆]/.test(ch);

function heuristicWidth(ch, f) {
  return isWide(ch) ? f.size : Math.ceil(f.size / 2);
}

// 🔥n(열기 배지, Rules v2): 폰트에 이모지가 없어도 같은 모양이 나오도록 불꽃 안에 숫자가 든 픽셀 배지를 직접 그린다(gfx/heaticon.js, 글자색과 무관).
export { FLAME };
/** 테스트·gfx 용 캔버스 팩토리 래퍼 */
export const makeCanvas = () => canvasFactory();

function charWidth(ch, key) {
  if (ch.length > 1 || ch === FLAME) { const b = badgeOf(ch); if (b) return badgeWidth(sizeForFont(key)); }
  const k = key + ch;
  let w = widthCache.get(k);
  if (w !== undefined) return w;
  const f = FONTS[key];
  if (measureOverride) {
    w = measureOverride(ch, key);
  } else {
    try {
      if (!scratch) {
        const c = canvasFactory();
        scratch = c.getContext('2d');
      }
      scratch.font = `${f.size}px ${f.family}`;
      w = Math.round(scratch.measureText(ch).width);
    } catch {
      w = heuristicWidth(ch, f);
    }
  }
  widthCache.set(k, w);
  return w;
}

export function measureText(text, font = 'md') {
  let max = 0;
  for (const line of String(text).split('\n')) {
    let w = 0;
    for (const ch of chars(line)) w += charWidth(ch, font);
    if (w > max) max = w;
  }
  return max;
}

const NO_START = new Set(['.', ',', '!', '?', ')', ']', ':', ';', '…', '」', '』', '%']);
const isCjk = (ch) => isWide(ch);
const isLetterCh = (ch) => /[가-힣A-Za-z0-9]/.test(ch);

// FX45: 줄바꿈이 쪼개면 안 되는 묶음 — 괄호 표기 (소진)·「코인 이름」 과 등록된 키워드 낱말(취약·소진 …)
const OPEN_CLOSE = { '(': ')', '「': '」', '『': '』', '[': ']' };
const GROUP_MAX = 12;
const HANGUL = /^[가-힣]$/;
const WORD_MAX = 8;
let noBreakRe = null;
let noBreakWords = [];
export const getNoBreakWords = () => noBreakWords;
/** 키워드 이름 목록을 등록한다(main.js 가 사전을 읽은 뒤 호출). 등록한 낱말은 한 줄 안에서 끊기지 않는다. */
export function setNoBreakWords(words) {
  noBreakWords = words || [];
  const list = [...new Set((words || []).filter((w) => typeof w === 'string' && w.length >= 2))].sort((a, b) => b.length - a.length);
  noBreakRe = list.length ? new RegExp(`(?:${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'y') : null;
}

function toUnits(para) {
  const units = [];
  let word = '';
  let prefix = ''; // 짝 없는 여는 괄호는 다음 글자에 붙는다(줄 끝에 홀로 남지 않게)
  const cs = chars(para);
  const flush = () => { if (word) { units.push(prefix + word); prefix = ''; word = ''; } };
  for (let i = 0; i < cs.length; i++) {
    const ch = cs[i];
    const close = OPEN_CLOSE[ch];
    if (close) {
      let j = -1;
      for (let k = i + 1; k < cs.length && k <= i + GROUP_MAX + 1; k++) {
        if (cs[k] === ' ') break;
        if (cs[k] === close) { j = k; break; }
      }
      if (j > 0) {
        const grp = cs.slice(i, j + 1).join('');
        word += grp; // "×5(소진)" 처럼 붙어 있는 기호·숫자 낱말은 괄호까지 한 덩어리
        i = j;
        continue;
      }
      if (!word) { prefix += ch; continue; }
    }
    if (noBreakRe && isCjk(ch) && (i === 0 || !isLetterCh(cs[i - 1]))) {
      noBreakRe.lastIndex = 0;
      const m = noBreakRe.exec(cs.slice(i, i + 12).join(''));
      if (m) { word += m[0]; i += chars(m[0]).length - 1; continue; } // 뒤에 붙는 ×2 같은 기호까지 같은 덩어리
    }
    if (HANGUL.test(ch) && (i === 0 || !HANGUL.test(cs[i - 1]))) {
      let e = i;
      while (e < cs.length && HANGUL.test(cs[e])) e++;
      if (e - i <= WORD_MAX) { word += cs.slice(i, e).join(''); i = e - 1; continue; } // 짧은 한글 낱말은 줄 중간에서 끊지 않는다
    }
    if (ch === ' ') {
      flush();
      units.push(' ');
    } else if (isCjk(ch)) {
      flush();
      if (NO_START.has(ch) && units.length && units[units.length - 1] !== ' ') units[units.length - 1] += ch;
      else { units.push(prefix + ch); prefix = ''; }
    } else if (NO_START.has(ch) && !word && units.length && units[units.length - 1] !== ' ') {
      units[units.length - 1] += ch; // 한글 뒤 마침표
    } else {
      word += ch;
    }
  }
  flush();
  if (prefix) units.push(prefix);
  return units;
}

/** 한글은 글자 단위, 영문·숫자 단어는 공백 단위로 줄바꿈. '\n' 존중. */
export function wrapText(text, maxWidth, font = 'md') {
  const out = [];
  const w = (s) => measureText(s, font);
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const u of toUnits(para)) {
      if (u === ' ') {
        if (line) line += ' ';
        continue;
      }
      if (w(line + u) <= maxWidth || !line.trim()) {
        if (w(u) > maxWidth) {
          // 긴 단어: 글자 단위로 쪼갠다
          for (const ch of chars(u)) {
            if (w(line + ch) > maxWidth && line) { out.push(line.trimEnd()); line = ''; }
            line += ch;
          }
        } else {
          line += u;
        }
      } else {
        out.push(line.trimEnd());
        line = u;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** wrapText 결과를 maxLines 줄로 자르고 넘치면 마지막 줄 끝을 …로 말줄임한다(카드·부제 클리핑 방지). */
export function clampText(text, maxWidth, font = 'md', maxLines = 2) {
  const lines = wrapText(text, maxWidth, font);
  if (lines.length <= maxLines) return lines.join('\n');
  const out = lines.slice(0, maxLines);
  let last = chars(out[maxLines - 1]);
  while (last.length && measureText(`${last.join('')}…`, font) > maxWidth) last.pop();
  out[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return out.join('\n');
}

const glyphCache = new Map();
const GLYPH_LIMIT = 3000;

const inkMetrics = {};
/** 폰트별 먹 높이(가장 높은 글자의 윗선 → 베이스라인)와 내림. 글자 윗선이 줄 상단(y)에 오도록 맞춘다. */
function ink(key) {
  if (inkMetrics[key]) return inkMetrics[key];
  const f = FONTS[key];
  let asc = f.size - 1;
  let desc = 2;
  try {
    if (!scratch) scratch = canvasFactory().getContext('2d');
    scratch.font = `${f.size}px ${f.family}`;
    const m = scratch.measureText('뵤쀍힣ㅍAgjy');
    if (m.actualBoundingBoxAscent) asc = Math.ceil(m.actualBoundingBoxAscent);
    if (m.actualBoundingBoxDescent !== undefined) desc = Math.ceil(m.actualBoundingBoxDescent);
  } catch { /* 측정 불가 → 기본값 */ }
  inkMetrics[key] = { asc, desc };
  return inkMetrics[key];
}

/** 글리프를 임계값 처리한 1비트 비트맵 캔버스로 만든다(안티앨리어싱 제거). 폰트는 설계 크기(Galmuri9=10px, Galmuri11=12px, neodgm=16px)에서 픽셀 정렬된다. */
function glyph(text, key, color) {
  const ck = `${key}|${color}|${text}`;
  let c = glyphCache.get(ck);
  if (c) return c;
  const f = FONTS[key];
  const m = ink(key);
  const w = Math.max(1, measureText(text, key)) + 2;
  const list = chars(text);
  const bsz = text.includes(FLAME) && list.some(badgeOf) ? SIZES[sizeForFont(key)] : null;
  // 배지(줄보다 키가 큼)는 글자 바닥 선 아래 2px 에서 끝나도록 놓고, 위로 넘치면 캔버스 위쪽 여백을 늘린다.
  const bTop = bsz ? 1 + m.asc + 2 - bsz.h + 1 : 1;
  const pad = bsz ? Math.max(0, 1 - bTop) : 0;
  const h = Math.max(f.lh, m.asc + m.desc, bsz ? bsz.h : 0) + 2 + pad;
  c = canvasFactory();
  c.width = w;
  c.height = h;
  c._pad = pad;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.font = `${f.size}px ${f.family}`;
  x.textBaseline = 'alphabetic';
  x.fontKerning = 'none';
  x.fillStyle = color;
  let cx = 1;
  const dark = color === PAL[0] || color === PAL[6]; // 외곽선·그림자 패스는 실루엣만
  for (const ch of list) { // 글자별 정수 위치(측정값 기준)에 찍어 서브픽셀 누적 오차 방지
    const b = badgeOf(ch);
    if (b) {
      paintBadge(x, cx, bTop + pad, sizeForFont(key), b.n, dark ? { color } : {});
      x.fillStyle = color;
      cx += charWidth(ch, key);
      continue;
    }
    x.fillText(ch, cx, 1 + m.asc + pad);
    cx += charWidth(ch, key);
  }
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 128 ? 255 : 0;
  x.putImageData(img, 0, 0);
  if (glyphCache.size >= GLYPH_LIMIT) glyphCache.clear();
  glyphCache.set(ck, c);
  return c;
}

const OUT_OFFS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const bigCache = new Map();

/** 큰 제목용: 글리프 비트맵을 정수 배(scale)로 확대해 그린다(선명). align 은 drawText 와 같다. */
export function drawTextScaled(g, text, x, y, scale, opts = {}) {
  const { font = 'lg', color = C.paper, align = 'left', shadow = false, outline = false } = opts;
  const key = `${font}|${color}|${shadow}|${outline}|${text}`;
  let e = bigCache.get(key);
  if (!e) {
    const w = measureText(text, font) + 6;
    const h = text.split('\n').length * FONTS[font].lh + 6;
    const c = canvasFactory();
    c.width = w;
    c.height = h;
    drawText(c.getContext('2d'), text, 3, 3, { font, color, shadow, outline });
    e = { c, w, h };
    if (bigCache.size > 80) bigCache.clear();
    bigCache.set(key, e);
  }
  const dw = e.w * scale;
  const dx = align === 'center' ? x - ((dw - 6 * scale) >> 1) : align === 'right' ? x - (dw - 6 * scale) : x;
  g.drawImage(e.c, 0, 0, e.w, e.h, Math.round(dx) - 3 * scale, Math.round(y) - 3 * scale, dw, e.h * scale);
  return { w: dw - 6 * scale, h: (e.h - 6) * scale };
}

/** g 에 텍스트를 그린다. (x,y) = 글자 상자 좌상단(align 에 따라 x 의미: left=왼쪽, center=가운데, right=오른쪽 끝). */
export function drawText(g, text, x, y, opts = {}) {
  const { font = 'md', color = C.paper, align = 'left', shadow = false, outline = false, maxWidth, alpha } = opts;
  const f = FONTS[font] || FONTS.md;
  const lh = opts.lineHeight || f.lh;
  const lines = maxWidth ? wrapText(String(text), maxWidth, font) : String(text).split('\n');
  x = Math.round(x);
  y = Math.round(y);
  const prevAlpha = g.globalAlpha;
  if (alpha !== undefined) g.globalAlpha = prevAlpha * alpha;
  let wmax = 0;
  const shadowColor = shadow ? (typeof shadow === 'string' ? shadow : C.ink) : null;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    if (!s) continue;
    const w = measureText(s, font);
    if (w > wmax) wmax = w;
    const lx = align === 'center' ? x - (w >> 1) : align === 'right' ? x - w : x;
    const ly = y + i * lh;
    if (outline) {
      const og = glyph(s, font, outline);
      for (const [dx, dy] of OUT_OFFS) g.drawImage(og, lx - 1 + dx, ly - 1 + dy - og._pad);
    }
    if (shadowColor) { const sg = glyph(s, font, shadowColor); g.drawImage(sg, lx, ly - sg._pad); }
    { const cg = glyph(s, font, color); g.drawImage(cg, lx - 1, ly - 1 - cg._pad); } // 글리프 캔버스는 1px 여백 → 그림자(lx,ly)는 우하 +1
  }
  if (alpha !== undefined) g.globalAlpha = prevAlpha;
  return { w: wmax, h: lines.length * lh, lines: lines.length };
}
