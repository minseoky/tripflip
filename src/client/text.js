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
  // UIQ5 「또렷」 글꼴(Pretendard, OFL) — aa: 640×360 비트맵이 아니라 화면 해상도 텍스트 레이어로 그린다. px = 못 그릴 때(오프스크린·미적재) 대신 쓰는 픽셀 폰트.
  // 폭: 한글 0.864em 이라 13px = 11.2px(≤ md 12px), 11px = 9.5px(≤ sm 10px) → 같은 폭 안에서 줄 수가 늘지 않는다. cnum 은 숫자 폭 고정(tnum) SemiBold.
  cmd: Object.freeze({ family: 'PretendardUI', size: 13, lh: 12, aa: true, px: 'md' }),
  csm: Object.freeze({ family: 'PretendardUI', size: 11, lh: 10, aa: true, px: 'sm' }),
  cnum: Object.freeze({ family: 'PretendardNum', size: 15, lh: 18, aa: true, px: 'lg' }),
});
/** 픽셀 글꼴 키(또렷 글꼴이면 대응하는 픽셀 키, 아니면 자기 자신) */
export const pxKey = (key) => (FONTS[key] && FONTS[key].px) || key;
export const isAaFont = (key) => !!(FONTS[key] && FONTS[key].aa);
const CLEAN_OF = Object.freeze({ md: 'cmd', sm: 'csm' });
export const FONT_FILES = Object.freeze({ PretendardUI: '/assets/fonts/PretendardRegular.woff2', PretendardNum: '/assets/fonts/PretendardSemiBold.woff2' });

// 설정 「글자」 — 'pixel'(기본) | 'clean'. clean 이어도 글꼴 파일이 아직 안 올라왔으면(cleanReady) 픽셀로 보인다(측정·그리기가 항상 같은 글꼴을 쓰게).
let fontModeReq = 'pixel';
let cleanReady = false;
let cleanLoading = null;
export const normFontMode = (v) => (v === 'clean' ? 'clean' : 'pixel');
/** 지금 실제로 적용되는 모드('clean' 은 글꼴이 준비됐을 때만). */
export const fontMode = () => (fontModeReq === 'clean' && cleanReady ? 'clean' : 'pixel');
export function setFontMode(mode) {
  const m = normFontMode(mode);
  if (m !== fontModeReq) { fontModeReq = m; widthCache.clear(); }
  if (m === 'clean' && !cleanReady && !cleanLoading) loadCleanFonts();
}
/** 테스트용: 글꼴 적재를 건너뛰고 준비 상태를 지정한다. */
export function markCleanReady(v = true) { cleanReady = !!v; widthCache.clear(); }
/** 본문·보조 글자 키를 현재 모드에 맞춘다: md→cmd, sm→csm (clean 일 때만). lg(제목·버튼)는 항상 픽셀. */
export const uiFont = (key) => (fontMode() === 'clean' && CLEAN_OF[key]) || key;
/** 수치(P0·P1·툴팁 숫자)용: lg → cnum(clean) / lg(pixel). */
export const uiNum = () => (fontMode() === 'clean' ? 'cnum' : 'lg');

async function loadCleanFonts(doc = typeof document !== 'undefined' ? document : null) {
  const FF = typeof FontFace !== 'undefined' ? FontFace : null;
  if (!doc || !doc.fonts || !FF) return;
  cleanLoading = (async () => {
    try {
      await Promise.all(Object.entries(FONT_FILES).map(async ([family, url]) => {
        const ff = new FF(family, `url(${url}) format("woff2")`, { display: 'block' });
        await ff.load();
        doc.fonts.add(ff);
      }));
      widthCache.clear();
      inkAa = {};
      cleanReady = true;
    } catch { /* 파일을 못 받으면 픽셀 유지 */ }
    cleanLoading = null;
  })();
  await cleanLoading;
}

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
  for (const f of Object.values(FONTS)) if (!f.aa) loads.push(doc.fonts.load(`${f.size}px ${f.family}`, '가A1'));
  await Promise.all(loads);
  widthCache.clear();
  glyphCache.clear();
  for (const k of Object.keys(inkMetrics)) delete inkMetrics[k];
  if (fontModeReq === 'clean' && !cleanReady) await loadCleanFonts(doc);
}

const isWide = (ch) => /[ᄀ-ᇿ　-〿㄰-㆏가-힯一-鿿＀-￯…▶★☆]/.test(ch);

function heuristicWidth(ch, f) {
  if (f.aa) { // Pretendard 실측 em 비: 한글 0.864 · 숫자 0.6 · 공백 0.25 · 약물표 0.27 · 그 밖의 라틴 0.56 (Node 테스트·캔버스 없음 대비)
    if (isWide(ch)) return f.size * 0.864;
    return f.size * (ch === ' ' ? 0.25 : /[0-9]/.test(ch) ? 0.6 : /[.,:;!|'·]/.test(ch) ? 0.27 : 0.56);
  }
  return isWide(ch) ? f.size : Math.ceil(f.size / 2);
}

// 🔥n(열기 배지, Rules v2): 폰트에 이모지가 없어도 같은 모양이 나오도록 불꽃 안에 숫자가 든 픽셀 배지를 직접 그린다(gfx/heaticon.js, 글자색과 무관).
export { FLAME };
/** 테스트·gfx 용 캔버스 팩토리 래퍼 */
export const makeCanvas = () => canvasFactory();

function charWidth(ch, key) {
  if (ch.length > 1 || ch === FLAME) { const b = badgeOf(ch); if (b) return badgeWidth(sizeForFont(pxKey(key))); }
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
      w = f.aa ? scratch.measureText(ch).width : Math.round(scratch.measureText(ch).width); // 또렷 글꼴은 소수 폭(줄 합계만 올림)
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
    if (w !== (w | 0) && isAaFont(font)) w = Math.ceil(w - 1e-6);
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
      if (m) {
        word += m[0]; // 뒤에 붙는 ×2 같은 기호까지 같은 덩어리
        i += chars(m[0]).length - 1;
        // VER2: 키워드 바로 뒤 조사·어미("복제+해요", "열기+가")도 같은 낱말 — 한 글자씩 떼어 내면 "복제해/요." 로 쪼개진다
        let n = chars(m[0]).length;
        while (i + 1 < cs.length && HANGUL.test(cs[i + 1]) && HANGUL.test(cs[i]) && n < WORD_MAX) { word += cs[i + 1]; i++; n++; }
        continue;
      }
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

// ───────── 또렷 글꼴 텍스트 레이어(UIQ5) ─────────
// 640×360 캔버스에 비픽셀 글꼴을 그리면 정수배 확대에서 흐려진다. 그래서 aa 글꼴의 drawText 는 글자를 대기열에 넣고,
// 렌더러가 present() 에서 640×360 그림을 화면 캔버스로 옮긴 직후(플래시·페이드 전) 화면 해상도로 직접 그린다(flushTextLayer).
// 주의: 그 프레임의 640×360 그림 전부 위에 얹힌다(클립·뒤에 덮는 그림 무시) → 최상단 내용(툴팁·패널 본문)에만 쓴다. 프레임당 ≤ ~60 줄.
let layer = null;
let queue = [];
let inkAa = {};
const QUEUE_MAX = 600;
/** 렌더러가 자기 640×360 컨텍스트를 등록한다(그 컨텍스트에 그릴 때만 aa 글꼴이 레이어로 간다). */
export function setTextLayer(g) { layer = g ? { g } : null; queue = []; }
export const textLayerCount = () => queue.length;
/** 지금까지 쌓인 또렷 글자를 버린다 — 640×360 그림 위에 불투명·어두운 판(모달·오버레이 딤)을 덮을 때, 그 아래 글자가 비쳐 나오지 않게 호출한다. */
export function clearTextLayer() { queue.length = 0; }
/** 사각형(논리 좌표)과 겹치는 또렷 글자만 버린다 — 일부만 가리는 패널(해설 카드 등)용. */
export function cutTextLayer(x, y, w, h) {
  queue = queue.filter((e) => !(e.x < x + w && e.x + e.w > x && e.y - e.sz < y + h && e.y + e.sz * 0.3 > y));
}
/** 디버그·테스트용: 대기열 복사본(그리지 않고 읽기만) */
export const peekTextLayer = () => queue.slice();

function aaAscent(key) {
  if (inkAa[key] !== undefined) return inkAa[key];
  const f = FONTS[key];
  let a = f.size * 0.86;
  try {
    if (!scratch) scratch = canvasFactory().getContext('2d');
    scratch.font = `100px ${f.family}`;
    const m = scratch.measureText('가힣뵤A');
    if (m.actualBoundingBoxAscent) a = (m.actualBoundingBoxAscent / 100) * f.size;
  } catch { /* 기본값 */ }
  inkAa[key] = a;
  return a;
}

function aaLine(g, s, lx, ly, font, color, shadowColor, outline, a, m) {
  const base = ly + aaAscent(font);
  const px = pxKey(font);
  const sc = m ? m.a : 1;
  const tx = (v) => (m ? m.a * v + m.e : v);
  const ty = (v) => (m ? m.d * v + m.f : v);
  let seg = '';
  let sx = lx;
  let cx = lx;
  const flush = () => {
    if (seg && queue.length < QUEUE_MAX) queue.push({ t: seg, x: tx(sx), y: ty(base), w: measureText(seg, font) * sc, sz: FONTS[font].size * sc, k: font, c: color, a, sc, sh: shadowColor, ol: outline || null });
    seg = '';
  };
  for (const ch of chars(s)) {
    const b = badgeOf(ch);
    if (b) { // 🔥n 배지는 픽셀 그림 — 640×360 에 그리고 글자만 레이어로
      flush();
      const size = sizeForFont(px);
      const prev = g.globalAlpha;
      g.globalAlpha = a;
      paintBadge(g, Math.round(cx), Math.round(ly + ink(px).asc + 3 - SIZES[size].h), size, b.n, {});
      g.globalAlpha = prev;
      cx += charWidth(ch, font);
      sx = cx;
      continue;
    }
    if (!seg) sx = cx;
    seg += ch;
    cx += charWidth(ch, font);
  }
  flush();
}

function drawAa(g, text, x, y, opts, font, f) {
  const { color = C.paper, align = 'left', shadow = false, outline = false, maxWidth, alpha } = opts;
  const lh = opts.lineHeight || f.lh;
  const lines = maxWidth ? wrapText(String(text), maxWidth, font) : String(text).split('\n');
  x = Math.round(x);
  y = Math.round(y);
  const a = g.globalAlpha * (alpha === undefined ? 1 : alpha);
  const m = g.getTransform ? g.getTransform() : null;
  const shadowColor = shadow ? (typeof shadow === 'string' ? shadow : C.ink) : null;
  let wmax = 0;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    if (!s) continue;
    const w = measureText(s, font);
    if (w > wmax) wmax = w;
    const lx = align === 'center' ? x - (w >> 1) : align === 'right' ? x - w : x;
    aaLine(g, s, lx, y + i * lh, font, color, shadowColor, outline, a, m);
  }
  return { w: wmax, h: lines.length * lh, lines: lines.length };
}

/** 대기열의 글자를 화면 캔버스 c 에 그린다. scale = 화면 픽셀/논리 픽셀, ox·oy = 화면 흔들림 오프셋. 그림자·외곽선 간격은 화면 픽셀 max(1, scale/2). */
export function flushTextLayer(c, scale, ox = 0, oy = 0) {
  if (!queue.length) return;
  const q = queue;
  queue = [];
  const d = Math.max(1, Math.floor(scale / 2));
  c.save();
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  if ('fontKerning' in c) c.fontKerning = 'none';
  let cur = '';
  for (const e of q) {
    const f = FONTS[e.k];
    const font = `${f.size * e.sc * scale}px ${f.family}`;
    if (font !== cur) { c.font = font; cur = font; }
    const X = Math.round(e.x * scale) + ox;
    const Y = Math.round(e.y * scale) + oy;
    c.globalAlpha = e.a;
    if (e.ol) { c.fillStyle = e.ol; for (const [dx, dy] of OUT_OFFS) c.fillText(e.t, X + dx * d, Y + dy * d); }
    if (e.sh) { c.fillStyle = e.sh; c.fillText(e.t, X + d, Y + d); }
    c.fillStyle = e.c;
    c.fillText(e.t, X, Y);
  }
  c.restore();
}

/** g 에 텍스트를 그린다. (x,y) = 글자 상자 좌상단(align 에 따라 x 의미: left=왼쪽, center=가운데, right=오른쪽 끝). */
export function drawText(g, text, x, y, opts = {}) {
  const { font = 'md', color = C.paper, align = 'left', shadow = false, outline = false, maxWidth, alpha } = opts;
  const f = FONTS[font] || FONTS.md;
  if (f.aa) { // 또렷 글꼴: 렌더러 컨텍스트면 화면 해상도 레이어로, 아니면(오프스크린 캐시 등) 대응 픽셀 글꼴로
    if (layer && g === layer.g && cleanReady) return drawAa(g, text, x, y, opts, font, f);
    return drawText(g, text, x, y, { ...opts, font: f.px });
  }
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
