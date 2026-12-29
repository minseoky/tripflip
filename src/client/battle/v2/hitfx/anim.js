// FX65: 타격 연출 순수 헬퍼 — 값 보간·키프레임·시드 파티클·번개 꼭짓점·원/타원 사각형 목록. 렌더(캔버스)와 테스트가 같이 쓴다.
//  값 명세(spec): 숫자 = 상수 · [v0, v1] = 요소 수명(a..b) 동안 선형 · [[tick, v], …] = 요소 시작(a) 기준 틱 키프레임(사이는 선형, 끝은 유지)
//  색 명세: 토큰 문자열 · [[tick, 토큰], …] = 단계(해당 틱부터 그 색)
import { mulberry32 } from '../../../gfx/dissolve.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** 숫자 값 명세를 틱 t 에서 평가. a,b = 요소 수명 시작·끝. */
export function V(spec, t, a, b) {
  if (spec === undefined || spec === null) return 0;
  if (typeof spec === 'number') return spec;
  if (Array.isArray(spec[0])) {
    const k = t - a;
    if (k <= spec[0][0]) return spec[0][1];
    for (let i = 1; i < spec.length; i++) {
      if (k <= spec[i][0]) {
        const [t0, v0] = spec[i - 1]; const [t1, v1] = spec[i];
        return t1 === t0 ? v1 : v0 + ((v1 - v0) * (k - t0)) / (t1 - t0);
      }
    }
    return spec[spec.length - 1][1];
  }
  const u = clamp((t - a) / Math.max(1, b - a), 0, 1);
  return spec[0] + (spec[1] - spec[0]) * u;
}

/** 색 명세 평가(단계). */
export function colorAt(spec, t, a) {
  if (typeof spec === 'string' || !spec) return spec;
  let out = spec[0][1];
  for (const [k, c] of spec) if (t - a >= k) out = c;
  return out;
}

// ── 시드 파티클(해석적 위치: 객체 생성 0 — 틱 t 의 상태를 식으로 계산) ──
export const PART_SHAPES = Object.freeze(['spark', 'dot', 'star', 'dust', 'ember', 'dash', 'drop']);
const hash = (n) => { let x = (n ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

/** i 번째 파티클의 틱 t 상태 { x, y, alpha, k(0..1 진행), color } 또는 null(아직/이미 아님). 좌표는 요소 원점 기준. */
export function partAt(el, i, t) {
  const seed = (el.seed || 1) * 977 + i * 131;
  const r = (j) => hash(seed + j * 7919);
  const total = el.b - el.a;
  const delay = el.stagger ? Math.floor(r(1) * el.stagger) : 0;
  const life = Math.max(2, Math.round((el.life ?? total) * (0.7 + 0.3 * r(2))));
  const tau = t - el.a - delay;
  if (tau < 0 || tau >= life) return null;
  const ang = el.angs ? el.angs[i % el.angs.length] + (el.angJit ? (r(3) - 0.5) * el.angJit : 0) : el.ang[0] + (el.ang[1] - el.ang[0]) * r(3);
  const sp = el.sp[0] + (el.sp[1] - el.sp[0]) * r(4);
  const f = el.fr ?? 0.95;
  const dist0 = f >= 1 ? sp * tau : (sp * (1 - f ** tau)) / (1 - f);
  const dist = el.inward != null ? el.inward - dist0 : dist0; // 안으로 모이는 파티클: 반지름 inward 에서 시작해 중심으로
  let sx = el.ox || 0; let sy = el.oy || 0;
  if (el.line) { const s = r(5); sx = el.line[0] + (el.line[2] - el.line[0]) * s; sy = el.line[1] + (el.line[3] - el.line[1]) * s; }
  if (el.jit) { sx += (r(6) - 0.5) * 2 * el.jit[0]; sy += (r(8) - 0.5) * 2 * el.jit[1]; }
  const g = el.grav || 0;
  const wob = el.wob ? Math.round(Math.sin((tau + r(9) * 6) * 0.9) * el.wob) : 0;
  const k = tau / life;
  const colors = el.colors || ['white'];
  return {
    x: sx + Math.cos(ang) * dist + wob,
    y: sy + Math.sin(ang) * dist + 0.5 * g * tau * tau,
    alpha: (el.alpha ?? 1) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1),
    k,
    tau,
    ang,
    color: colors[Math.floor(r(10) * colors.length) % colors.length],
    blink: !!el.blink && tau % 4 >= 2,
  };
}

/** 번개 꼭짓점: (x0,y0) → (x1,y1) 를 segs 토막으로, 수직 방향 ±amp 로 흔든다. 같은 seed = 같은 모양. */
export function boltPoints(x0, y0, x1, y1, segs, amp, seed) {
  const rnd = mulberry32(seed | 0);
  const dx = x1 - x0; const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len; const ny = dx / len;
  const pts = [[Math.round(x0), Math.round(y0)]];
  for (let i = 1; i < segs; i++) {
    const s = i / segs; const j = (rnd() - 0.5) * 2 * amp;
    pts.push([Math.round(x0 + dx * s + nx * j), Math.round(y0 + dy * s + ny * j)]);
  }
  pts.push([Math.round(x1), Math.round(y1)]);
  return pts;
}

/** 정수 점들로 선분을 이어 그리는 사각형 목록(같은 행·열 연속은 한 사각형으로 합친다). → [[x,y,w,h],…] */
export function lineRuns(pts, w = 1, from = 0, to = 1) {
  // 픽셀 열 만들기
  const px = [];
  for (let s = 0; s < pts.length - 1; s++) {
    let [x0, y0] = pts[s]; const [x1, y1] = pts[s + 1];
    const dx = Math.abs(x1 - x0); const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      px.push([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  const n = px.length;
  const i0 = Math.round(clamp(from, 0, 1) * n); const i1 = Math.round(clamp(to, 0, 1) * n);
  const out = [];
  let cur = null;
  for (let i = i0; i < i1; i++) {
    const [x, y] = px[i];
    if (cur && y === cur.y0 && cur.h0 === 1 && x === cur.x0 + cur.w0 && x !== cur.lastX) { cur.w0++; cur.lastX = x; continue; }
    if (cur && x === cur.x0 && cur.w0 === 1 && y === cur.y0 + cur.h0) { cur.h0++; continue; }
    if (cur) out.push(cur);
    cur = { x0: x, y0: y, w0: 1, h0: 1, lastX: x };
  }
  if (cur) out.push(cur);
  const h = (w - 1) >> 1;
  return out.map((c) => [c.x0 - h, c.y0 - h, c.w0 + w - 1, c.h0 + w - 1]);
}

// ── 원·타원 ──
const ringCache = new Map();
const discCache = new Map();
/** 타원 윤곽(두께 1) 사각형 목록, 중심 (0,0) 기준. */
export function ringRects(rx, ry) {
  rx = Math.max(1, Math.round(rx)); ry = Math.max(1, Math.round(ry));
  const key = `${rx},${ry}`;
  let hit = ringCache.get(key);
  if (hit) return hit;
  const xo = (y) => (Math.abs(y) > ry ? 0 : Math.round((rx + 0.5) * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5))))));
  const rows = [];
  for (let y = 0; y <= ry; y++) {
    const o = xo(y); const inner = y === ry ? 0 : xo(y + 1);
    rows.push([Math.min(inner, o), o]);
  }
  // 위·아래 대칭, 같은 (안쪽,바깥) 폭이 이어지면 세로로 합친다
  const half = (from) => {
    const arr = [];
    let cur = null;
    for (let y = from; y <= ry; y++) {
      const [xi, o] = rows[y];
      if (cur && cur.xi === xi && cur.o === o) { cur.n++; continue; }
      if (cur) arr.push(cur);
      cur = { y, xi, o, n: 1 };
    }
    if (cur) arr.push(cur);
    return arr;
  };
  const rects = [];
  for (const c of half(0)) pushSides(rects, c, 1);
  for (const c of half(1)) pushSides(rects, c, -1);
  hit = rects;
  if (ringCache.size > 400) ringCache.clear();
  ringCache.set(key, hit);
  return hit;
}
function pushSides(rects, c, sign) {
  const y = sign > 0 ? c.y : -(c.y + c.n - 1);
  if (c.xi === 0) { rects.push([-c.o, y, c.o * 2 + 1, c.n]); return; }
  rects.push([-c.o, y, c.o - c.xi + 1, c.n]);
  rects.push([c.xi, y, c.o - c.xi + 1, c.n]);
}

/** 채운 타원 사각형 목록(행마다, 같은 폭은 세로로 합침), 중심 (0,0) 기준. */
export function discRects(rx, ry) {
  rx = Math.max(0.5, rx); ry = Math.max(0.5, ry);
  const key = `${Math.round(rx * 2)},${Math.round(ry * 2)}`;
  let hit = discCache.get(key);
  if (hit) return hit;
  const R = Math.round(ry);
  const rects = [];
  let cur = null;
  for (let y = -R; y <= R; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
    if (cur && cur.half === half) { cur.n++; continue; }
    if (cur) rects.push(cur);
    cur = { y, half, n: 1 };
  }
  if (cur) rects.push(cur);
  hit = rects.map((c) => [-c.half, c.y, c.half * 2 + 1, c.n]);
  if (discCache.size > 400) discCache.clear();
  discCache.set(key, hit);
  return hit;
}

/** 다각형 채우기(짝홀) 사각형 목록: 행마다 교차 구간. pts 는 정수 좌표. */
export function polyRects(pts) {
  let y0 = Infinity; let y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const out = [];
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
    const yc = y + 0.5;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]; const [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.round(xs[i]); const xb = Math.round(xs[i + 1]);
      if (xb > xa) out.push([xa, y, xb - xa, 1]);
    }
  }
  return out;
}
