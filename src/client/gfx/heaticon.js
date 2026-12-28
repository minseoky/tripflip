// 열기 배지: 불꽃 모양 안에 숫자(0~10)가 들어간 픽셀 아이콘. 스프라이트 시트 없이 런타임에 합성해 캐시한다(키: size|n|frame).
// 단계(가닥 수·색): 0 꺼짐(회색) · 1~3 낮음(한 가닥, 노랑-주황) · 4~6 중간(두 가닥, 주황-빨강) · 7~10 높음(세 가닥, 마젠타-보라).
// 순수 함수(token·grid·stage)는 DOM 없이 테스트된다. 캔버스는 text.js 의 팩토리를 쓴다.
import { PAL, makeCanvas } from '../text.js';

/** 크기(sm 13×15 · md 17×20 · lg 23×27): w×h = 불꽃 상자, digit = 숫자 글리프 배율 폰트('3x5' 를 scale 배 / '5x7') */
export const SIZES = Object.freeze({
  sm: Object.freeze({ w: 13, h: 15, font: '3x5', scale: 1 }),
  md: Object.freeze({ w: 17, h: 20, font: '5x7', scale: 1 }),
  lg: Object.freeze({ w: 23, h: 27, font: '3x5', scale: 2 }),
});

const F35 = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
};
const F57 = {
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100',
};
const FONT_DIM = { '3x5': [3, 5, F35], '5x7': [5, 7, F57] };

export const HEAT_MAX = 10;
const clampN = (n) => Math.max(0, Math.min(HEAT_MAX, Math.round(Number(n) || 0)));

/** 열기 → 단계 0(꺼짐)·1(낮음)·2(중간)·3(높음). 가닥 수 = 단계(0 은 한 가닥). */
export const heatStage = (n) => { n = clampN(n); return n === 0 ? 0 : n <= 3 ? 1 : n <= 6 ? 2 : 3; };
export const strandCount = (n) => Math.max(1, heatStage(n));

/** 단계별 팔레트 인덱스 { outer, inner } (trip32). */
export const STAGE_PAL = Object.freeze([
  Object.freeze({ outer: 29, inner: 30 }), // 꺼짐: 회색
  Object.freeze({ outer: 26, inner: 27 }), // 낮음: 노랑-주황
  Object.freeze({ outer: 23, inner: 24 }), // 중간: 주황-빨강
  Object.freeze({ outer: 8, inner: 9 }), // 높음: 마젠타(어두운 배경에서도 보이게 밝은 쪽)
]);
const INK = 0;
const WHITE = 31;

// "🔥" 토큰: 🔥 + 숫자(0~10) = 숫자 배지, 🔥 단독 = 숫자 없는 불꽃. "🔥→3" 은 "🔥→🔥3" 로 풀려 [불꽃]→[배지] 가 된다.
export const FLAME = '🔥';
const TOKEN = /🔥(10|\d)?/gu;
const ARROW = /🔥→(10|\d)/gu;

/** 문자열을 글자 배열로: 배지 토큰("🔥12"→"🔥10"…)은 한 칸. */
export function chars(str) {
  const s = String(str);
  if (!s.includes(FLAME)) return [...s];
  const out = [];
  const t = s.replace(ARROW, '🔥→🔥$1');
  let last = 0;
  for (const m of t.matchAll(TOKEN)) {
    if (m.index > last) out.push(...t.slice(last, m.index));
    out.push(m[0]);
    last = m.index + m[0].length;
  }
  if (last < t.length) out.push(...t.slice(last));
  return out;
}

/** 글자 하나가 배지 토큰이면 { n: 0..10 | null }, 아니면 null. */
export function badgeOf(ch) {
  if (typeof ch !== 'string' || !ch.startsWith(FLAME)) return null;
  const d = ch.slice(FLAME.length);
  return { n: d === '' ? null : Number(d) };
}

/** 텍스트 폰트 키 → 인라인 배지 크기. */
export const sizeForFont = (font) => (font === 'lg' ? 'md' : 'sm');
/** 인라인 폭(오른쪽 1px 간격 포함). */
export const badgeWidth = (size) => SIZES[size].w + 1;

const gridCache = new Map();

const bodyCy = (h) => h * 0.6;

function silhouette(w, h, strands) {
  const cx = (w - 1) / 2;
  const rx = w / 2;
  const cy = bodyCy(h);
  const ry = h - cy - 0.2; // 몸통 타원: 바닥에 닿는다
  // 가닥: [중심 x 비율, 끝 y(상자 높이 비율), 밑 폭 비율]. 가닥이 늘수록 끝이 높고 갈라진다.
  const tips = strands === 1 ? [[0.2, 0, 0.66], [-0.5, 0.3, 0.3]]
    : strands === 2 ? [[-0.42, 0.14, 0.56], [0.34, 0, 0.6]]
      : [[-0.62, 0.2, 0.46], [0, 0, 0.56], [0.6, 0.1, 0.46]];
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = new Array(w).fill(false);
    for (let x = 0; x < w; x++) {
      const e = ((y + 0.5 - cy) / ry) ** 2;
      if (e <= 1 && Math.abs(x - cx) <= rx * Math.sqrt(1 - e) + 0.01) row[x] = true;
      for (const [off, apexF, bwF] of tips) {
        const ay = Math.round(apexF * h);
        if (y < ay || y > cy) continue;
        const half = Math.max(0.5, rx * bwF * ((y - ay + 1) / (cy - ay + 1)) ** 0.65);
        if (Math.abs(x - (cx + off * rx)) <= half) row[x] = true;
      }
    }
    rows.push(row);
  }
  return rows;
}

/**
 * 배지 픽셀 격자: h 줄 × w 칸, 값 = 팔레트 인덱스 또는 -1. frame 1 은 높은 열기의 1px 일렁임(윗부분 한 칸 이동).
 * n === null → 숫자 없는 불꽃(중간 단계).
 */
export function badgeGrid(size, n, frame = 0) {
  const sz = SIZES[size];
  const num = n === null || n === undefined ? null : clampN(n);
  const fr = num !== null && num >= 7 ? frame & 1 : 0;
  const key = `${size}|${num}|${fr}`;
  const hit = gridCache.get(key);
  if (hit) return hit;
  const { w, h } = sz;
  const st = num === null ? 2 : heatStage(num);
  const sil = silhouette(w, h, num === null ? 2 : strandCount(num));
  if (fr) { // 일렁임: 가장 높은 끝 한 줄을 1px 낮춘다
    const top = sil.findIndex((r) => r.some(Boolean));
    if (top >= 0 && top < h - 1) sil[top].fill(false);
  }
  const inside = (x, y) => y >= 0 && y < h && x >= 0 && x < w && sil[y][x];
  const edge = (x, y) => !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
  const pal = STAGE_PAL[st];
  const g = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      if (!sil[y][x]) { row.push(-1); continue; }
      if (edge(x, y)) { row.push(INK); continue; }
      let core = y > h * 0.4;
      for (let dy = -1; dy <= 1 && core; dy++) for (let dx = -1; dx <= 1; dx++) if (edge(x + dx, y + dy) || !inside(x + dx, y + dy)) { core = false; break; }
      row.push(core ? pal.inner : pal.outer);
    }
    g.push(row);
  }
  if (num !== null) stampDigits(g, sz, num);
  if (gridCache.size > 400) gridCache.clear();
  gridCache.set(key, g);
  return g;
}

function digitCells(sz, n) {
  const [gw, gh, font] = FONT_DIM[sz.font];
  const s = sz.scale;
  const str = String(n);
  const cells = [];
  let cx = 0;
  for (const ch of str) {
    const bits = font[ch];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (bits[y * gw + x] === '1') for (let sy = 0; sy < s; sy++) for (let sx = 0; sx < s; sx++) cells.push([cx + x * s + sx, y * s + sy]);
    cx += gw * s + s; // 글자 사이 1(×scale)
  }
  return { cells, w: cx - s, h: gh * s };
}

const OUT4 = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // 4방향 외곽선(8방향은 작은 배지에서 불꽃 색을 다 먹는다)

function stampDigits(g, sz, n) {
  const { cells, w: dw, h: dh } = digitCells(sz, n);
  const ox = Math.floor((sz.w - dw) / 2) + (n === 1 ? 0 : 0);
  const oy = Math.round(bodyCy(sz.h) - 0.5 - dh / 2); // 몸통 가장 넓은 줄에 숫자 중앙
  const mark = new Set(cells.map(([x, y]) => `${x + ox},${y + oy}`));
  for (const [x, y] of cells) {
    for (const [dx, dy] of OUT4) {
      const px = x + ox + dx; const py = y + oy + dy;
      if (py >= 0 && py < sz.h && px >= 0 && px < sz.w && g[py][px] >= 0 && !mark.has(`${px},${py}`)) g[py][px] = INK;
    }
  }
  for (const [x, y] of cells) { const px = x + ox; const py = y + oy; if (py >= 0 && py < sz.h && px >= 0 && px < sz.w && g[py][px] >= 0) g[py][px] = WHITE; }
}

/** 2D 컨텍스트에 배지를 직접 칠한다(글리프 캐시 안에서 쓴다). color 를 주면 실루엣만 그 색으로(외곽선·그림자 패스). */
export function paintBadge(x2d, ox, oy, size, n, { frame = 0, color = null } = {}) {
  const g = badgeGrid(size, n, frame);
  const prev = x2d.fillStyle;
  let last = null;
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[y].length; x++) {
      const v = g[y][x];
      if (v < 0) continue;
      const c = color || PAL[v];
      if (c !== last) { x2d.fillStyle = c; last = c; }
      x2d.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  x2d.fillStyle = prev;
}

const canvasCache = new Map();
/** 캐시된 배지 캔버스(키: size|n|frame). */
export function badgeCanvas(size, n, frame = 0) {
  const num = n === null || n === undefined ? null : clampN(n);
  const fr = num !== null && num >= 7 ? frame & 1 : 0;
  const key = `${size}|${num}|${fr}`;
  let c = canvasCache.get(key);
  if (!c) {
    c = makeCanvas();
    c.width = SIZES[size].w;
    c.height = SIZES[size].h;
    paintBadge(c.getContext('2d'), 0, 0, size, num, { frame: fr });
    if (canvasCache.size > 200) canvasCache.clear();
    canvasCache.set(key, c);
  }
  return c;
}
export const badgeCacheKey = (size, n, frame = 0) => { const num = n === null || n === undefined ? null : clampN(n); return `${size}|${num}|${num !== null && num >= 7 ? frame & 1 : 0}`; };
export const clearBadgeCache = () => { canvasCache.clear(); gridCache.clear(); };

/**
 * 배지를 (x,y)=좌상단에 그린다. opts: { t(틱), reduce(효과 줄이기 → 정지), align:'left'|'center'|'right' }. 폭·높이를 돌려준다.
 * 높은 열기(7+)는 효과 줄이기가 아닐 때만 1px 일렁임(약 0.5초마다 한 칸, 점멸 아님).
 */
export function drawHeatBadge(g, x, y, size, n, opts = {}) {
  const { t = 0, reduce = false, align = 'left' } = opts;
  const sz = SIZES[size];
  const frame = reduce ? 0 : Math.floor(t / 14) & 1;
  const dx = align === 'center' ? -(sz.w >> 1) : align === 'right' ? -sz.w : 0;
  g.drawImage(badgeCanvas(size, n, frame), Math.round(x) + dx, Math.round(y));
  return { w: sz.w, h: sz.h };
}
