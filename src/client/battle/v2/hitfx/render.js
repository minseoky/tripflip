// FX65: 타격 연출 렌더(캔버스). 타임라인 요소(archetypes.js)를 fillRect·정수 좌표만으로 그린다 — 그라디언트·shadowBlur·합성 모드 금지(픽셀 규칙).
//  drawHitFrame(g, tl, t, env): t = 재생 틱(속도 보정 전). env = { color(token), actorOf(id), drawActor(g, art, x, y, o) }.
//  숫자 팝업 띠(몸 중심 ±28 × y −44..−6)는 6틱 뒤 L2·L3 가 알파 ≤ 0.5 로 물러난다(읽힘 우선순위: 숫자 > 코어 > 궤적 > 파편).
import { V, colorAt, partAt, boltPoints, lineRuns, ringRects, discRects, polyRects, clamp } from './anim.js';
import { C } from '../../../text.js';

export const BAND = Object.freeze({ dx: 28, y0: -44, y1: -6 });
const PIPS = { 1: [[0, 0]], 4: [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]], 6: [[-1.5, -2], [-1.5, 0], [-1.5, 2], [1.5, -2], [1.5, 0], [1.5, 2]] };

export const tokenColor = (name, env) => (name === 'secondary' ? (env && env.secondary) || C.mauve_2 : C[name] || C.white);

/** 그리기 컨텍스트 — fillRect 호출을 감싸 알파·팝업 띠 규칙·호출 수 집계를 한다. */
function makePen(g, env) {
  const pen = {
    g, env, calls: 0, base: 1, alpha: 1, band: null, bandCap: false, cur: -1,
    color(name) { return tokenColor(name, env); },
    set(name, alpha = 1) { g.fillStyle = tokenColor(name, env); pen.alpha = alpha; },
    /** 미리 그려 둔 작은 캔버스를 정수 좌표로 찍는다(팝업 띠 알파 규칙 동일). */
    image(c, x, y, w, h) {
      x = Math.round(x); y = Math.round(y);
      const a = pen.alpha * pen.base;
      const b = pen.band;
      if (pen.bandCap && b && x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0) {
        // 띠 안쪽만 알파 ≤ 0.5 로 물리고 바깥은 그대로 — 클립으로 가른다(링이 통째로 흐려지지 않게)
        g.save(); g.beginPath(); g.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.clip();
        g.globalAlpha = Math.min(a, 0.5); g.drawImage(c, x, y); g.restore();
        g.save(); g.beginPath(); g.rect(0, 0, 640, 360); g.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.clip('evenodd');
        g.globalAlpha = a; g.drawImage(c, x, y); g.restore();
        pen.cur = -1; pen.calls += 2;
        return;
      }
      if (a !== pen.cur) { g.globalAlpha = a; pen.cur = a; }
      g.drawImage(c, x, y);
      pen.calls++;
    },
    rect(x, y, w, h) {
      if (w <= 0 || h <= 0) return;
      x = Math.round(x); y = Math.round(y);
      let a = pen.alpha * pen.base;
      const b = pen.band;
      if (pen.bandCap && b && x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0) a = Math.min(a, 0.5);
      if (a !== pen.cur) { g.globalAlpha = a; pen.cur = a; }
      g.fillRect(x, y, w, h);
      pen.calls++;
    },
  };
  return pen;
}

function drawRects(pen, rects, ox, oy) { for (const r of rects) pen.rect(ox + r[0], oy + r[1], r[2], r[3]); }

/** 같은 모양(key)은 한 번만 사각형으로 그려 작은 캔버스에 캐시하고 그 뒤엔 한 번 찍는다(환경에 makeCanvas 가 없으면 사각형으로 직접). layers = [[토큰, 사각형[]], …] */
function stamp(pen, key, layers, x, y, alpha = 1) {
  pen.alpha = alpha;
  const env = pen.env;
  if (!env || !env.makeCanvas) {
    for (const [col, rects] of layers) { pen.g.fillStyle = tokenColor(col, env); pen.cur = -1; for (const r of rects) pen.rect(x + r[0], y + r[1], r[2], r[3]); }
    return;
  }
  const cache = env._stamps || (env._stamps = new Map());
  const k = key + layers.map((l) => l[0]).join(',');
  let e = cache.get(k);
  if (!e) {
    let x0 = 1e9; let y0 = 1e9; let x1 = -1e9; let y1 = -1e9;
    for (const [, rects] of layers) for (const r of rects) { x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[0] + r[2]); y1 = Math.max(y1, r[1] + r[3]); }
    if (x1 <= x0 || y1 <= y0) return;
    const c = env.makeCanvas(x1 - x0, y1 - y0);
    const cg = c.getContext('2d');
    for (const [col, rects] of layers) { cg.fillStyle = tokenColor(col, env); for (const r of rects) cg.fillRect(r[0] - x0, r[1] - y0, r[2], r[3]); }
    e = { c, ox: x0, oy: y0, w: x1 - x0, h: y1 - y0 };
    if (cache.size > 500) cache.clear();
    cache.set(k, e);
  }
  pen.image(e.c, x + e.ox, y + e.oy, e.w, e.h);
}

/** 다각형 바깥으로 1px 넓힌 꼭짓점(테두리용). */
function expand(pts, px = 1) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length; const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map(([x, y]) => { const dx = x - cx; const dy = y - cy; const l = Math.hypot(dx, dy) || 1; return [Math.round(x + (dx / l) * px), Math.round(y + (dy / l) * px)]; });
}

// ── 요소별 그리기. o = 원점(화면), el, t = 표본 틱(기본 속도 기준) ──
const DRAW = {
  line(pen, el, t, ox, oy) {
    const u = clamp((t - el.a) / Math.max(1, el.b - el.a), 0, 1);
    const e = el.grow ? Math.max(0.1, clamp((u - el.grow[0]) / Math.max(0.001, el.grow[1] - el.grow[0]), 0, 1)) : 1;
    const s = el.wipe ? clamp((u - el.wipe[0]) / Math.max(0.001, el.wipe[1] - el.wipe[0]), 0, 1) : 0;
    if (e <= s) return;
    const w = Math.max(1, Math.round(V(el.w ?? 1, t, el.a, el.b)));
    const q = (v) => Math.round(v * 20) / 20;
    const layers = [];
    if (el.edge) layers.push([el.edge, lineRuns(el.pts, w + 2, q(s), q(e))]);
    layers.push([colorAt(el.color, t, el.a), lineRuns(el.pts, w, q(s), q(e))]);
    stamp(pen, `line${el.pts.join(';')}|${w}|${q(s)}|${q(e)}|${el.edge ? 1 : 0}`, layers, ox, oy, V(el.alpha ?? 1, t, el.a, el.b));
  },
  ring(pen, el, t, ox, oy) {
    const r = Math.round(V(el.r, t, el.a, el.b));
    if (r < 1) return;
    const al = V(el.alpha ?? 1, t, el.a, el.b);
    const cx = ox + Math.round(V(el.x ?? 0, t, el.a, el.b)); const cy = oy + Math.round(V(el.y ?? 0, t, el.a, el.b));
    const sy = el.sy || 1;
    const w = el.w || 1;
    const layers = [];
    if (el.edge) layers.push([el.edge, ringRects(r + w, Math.round((r + w) * sy))]);
    const col = colorAt(el.color, t, el.a);
    const body = ringRects(r, Math.round(r * sy));
    layers.push([col, w >= 2 ? [...body, ...ringRects(r + 1, Math.round((r + 1) * sy))] : body]);
    stamp(pen, `ring${r},${sy},${w},${el.edge ? 1 : 0}`, layers, cx, cy, al);
  },
  disc(pen, el, t, ox, oy) {
    const sx = V(el.sc ?? 1, t, el.a, el.b);
    if (sx <= 0.4) return;
    const abs = el.scy !== undefined; // 절대 크기 모드: sc = 가로 반지름 배율, scy = 세로 반지름(px), 좌표는 배율 없음
    const sy = abs ? V(el.scy, t, el.a, el.b) : sx * (el.sy ?? 1);
    const al = V(el.alpha ?? 1, t, el.a, el.b);
    const X = Math.round(ox + V(el.x ?? 0, t, el.a, el.b)); const Y = Math.round(oy + V(el.y ?? 0, t, el.a, el.b) + V(el.dy ?? 0, t, el.a, el.b));
    const part = (grow) => {
      const out = [];
      for (const [cx, cy, r] of el.circles) {
        const rx = r * sx + grow; const ry = (abs ? sy : r * sy) + grow;
        if (rx < 0.5 || ry < 0.5) continue;
        const px = Math.round(abs ? cx : cx * sx); const py = Math.round(abs ? cy : cy * sy);
        for (const q of discRects(rx, ry)) out.push([q[0] + px, q[1] + py, q[2], q[3]]);
      }
      return out;
    };
    const layers = [];
    if (el.edge) layers.push([el.edge, part(1)]);
    layers.push([colorAt(el.color, t, el.a), part(0)]);
    const key = `disc${el.circles.map((c) => c.join(':')).join('/')}|${sx.toFixed(1)}|${sy.toFixed(1)}|${el.edge ? 1 : 0}`;
    stamp(pen, key, layers, X, Y, al);
  },
  rect(pen, el, t, ox, oy) {
    if (el.blinkEvery && Math.floor((t - el.a) / el.blinkEvery) % 2) return;
    const w = V(el.w, t, el.a, el.b); const h = V(el.h, t, el.a, el.b);
    if (w <= 0 || h <= 0) return;
    const x = ox + V(el.x ?? 0, t, el.a, el.b) - w / 2; const y = oy + V(el.y ?? 0, t, el.a, el.b) - h / 2;
    const al = V(el.alpha ?? 1, t, el.a, el.b);
    if (el.edge) { pen.set(el.edge, al); pen.rect(x - 1, y - 1, w + 2, h + 2); }
    pen.set(colorAt(el.color, t, el.a), al);
    pen.rect(x, y, w, h);
  },
  shape(pen, el, t, ox, oy) {
    const c = Math.round(V(el.sc ?? 1, t, el.a, el.b));
    if (c < 1) return;
    const rows = el.rows;
    const cols = rows[0].length;
    const x0 = Math.round(ox + V(el.x ?? 0, t, el.a, el.b) - (cols * c) / 2);
    const y0 = Math.round(oy + V(el.y ?? 0, t, el.a, el.b) - (rows.length * c) / 2);
    pen.set(colorAt(el.color, t, el.a), V(el.alpha ?? 1, t, el.a, el.b));
    rows.forEach((row, j) => { let i = 0; while (i < cols) { if (row[i] !== 'X') { i++; continue; } let k = i; while (k < cols && row[k] === 'X') k++; pen.rect(x0 + i * c, y0 + j * c, (k - i) * c, c); i = k; } });
  },
  poly(pen, el, t, ox, oy) {
    const sc = V(el.sc ?? 1, t, el.a, el.b);
    if (sc <= 0.05) return;
    const sy = el.sy ?? 1;
    const deg = V(el.rot ?? 0, t, el.a, el.b);
    const cs = Math.cos((deg * Math.PI) / 180); const sn = Math.sin((deg * Math.PI) / 180);
    const X = Math.round(ox + V(el.x ?? 0, t, el.a, el.b)); const Y = Math.round(oy + V(el.y ?? 0, t, el.a, el.b));
    const pts = el.pts.map(([x, y]) => { const a = x * sc; const b = y * sc * sy; return [Math.round(a * cs - b * sn), Math.round(a * sn + b * cs)]; });
    const layers = [];
    if (el.edge) layers.push([el.edge, polyRects(expand(pts, 1))]);
    layers.push([colorAt(el.color, t, el.a), polyRects(pts)]);
    stamp(pen, `poly${pts.join(';')}|${el.edge ? 1 : 0}`, layers, X, Y, V(el.alpha ?? 1, t, el.a, el.b));
  },
  parts(pen, el, t, ox, oy) {
    const baseA = el.alpha ?? 1;
    for (let i = 0; i < el.n; i++) {
      const p = partAt(el, i, t);
      if (!p || p.blink) continue;
      const x = Math.round(ox + p.x); const y = Math.round(oy + p.y);
      pen.set(p.color, baseA * (p.alpha < 1 ? p.alpha : 1));
      switch (el.kind) {
        case 'spark': { // 진행 방향으로 늘어진 3~4px 불똥
          const horiz = Math.abs(Math.cos(p.ang)) >= Math.abs(Math.sin(p.ang));
          const sx = Math.cos(p.ang) >= 0 ? -1 : 1; const sy = Math.sin(p.ang) >= 0 ? -1 : 1;
          pen.rect(x, y, 2, 2);
          if (horiz) pen.rect(sx > 0 ? x + 2 : x - 3, y, 3, 1); else pen.rect(x, sy > 0 ? y + 2 : y - 3, 1, 3);
          break;
        }
        case 'star': if (p.k < 0.7) { pen.rect(x - 2, y, 5, 1); pen.rect(x, y - 2, 1, 5); pen.rect(x - 1, y - 1, 3, 3); } else { pen.rect(x - 1, y, 3, 1); pen.rect(x, y - 1, 1, 3); } break;
        case 'dust': { const s = p.k > 0.5 ? 4 : 5; pen.rect(x, y, s, s); break; }
        case 'ember': pen.rect(x, y, 2, 2); break;
        case 'dash': if (Math.abs(Math.cos(p.ang)) >= Math.abs(Math.sin(p.ang))) pen.rect(x, y, 6, 2); else pen.rect(x, y, 2, 6); break;
        case 'drop': pen.rect(x, y, 3, 4); break;
        default: { const s = p.k < 0.45 ? 3 : p.k < 0.75 ? 2 : 1; pen.rect(x, y, s, s); }
      }
    }
  },
  bolt(pen, el, t, ox, oy) {
    const k = Math.floor(t - el.a);
    if (!el.vis.includes(k)) return;
    const pts = boltPoints(el.x0, el.y0, el.x1, el.y1, el.segs, el.amp, (el.seeds || 1) * 131 + k * 17);
    const layers = [];
    if (el.edge) layers.push([el.edge, lineRuns(pts, el.w + 2)]);
    layers.push([el.color, lineRuns(pts, el.w)]);
    stamp(pen, `bolt${pts.join(';')}|${el.w}`, layers, ox, oy, V(el.alpha ?? 1, t, el.a, el.b));
  },
  flick(pen, el, t, ox, oy) {
    const k = Math.floor(t - el.a);
    for (let i = 0; i < el.n; i++) {
      const r1 = ((Math.sin((el.seed || 1) * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const r2 = ((Math.sin((el.seed || 1) * 4.1414 + i * 39.346) * 24634.6345) % 1 + 1) % 1;
      const start = Math.floor(r1 * Math.max(1, el.b - el.a - 1));
      if (k !== start && k !== start + 1) continue;
      const ang = r2 * Math.PI * 2; const rad = el.radius * (0.5 + 0.5 * r1);
      const x = Math.round(ox + Math.cos(ang) * rad); const y = Math.round(oy + Math.sin(ang) * rad * 0.9);
      const sx = Math.cos(ang + 1.6) >= 0 ? 1 : -1; const sy = Math.sin(ang + 1.6) >= 0 ? 1 : -1;
      pen.set(el.colors[i % el.colors.length], 1);
      pen.rect(sx > 0 ? x : x - 2, y, 3, 1); pen.rect(sx > 0 ? x + 2 : x - 2, sy > 0 ? y + 1 : y - 2, 1, 2);
      if (el.tip) { pen.set(el.tip, 1); pen.rect(sx > 0 ? x + 2 : x - 2, sy > 0 ? y + 3 : y - 3, 1, 1); }
    }
  },
  ghost(pen, el, t, ox, oy, ctx) {
    if (!ctx.actor || !ctx.drawActor) return;
    if (el.alt && Math.floor((t - el.a) / el.alt) % 2) return;
    const al = V(el.alpha ?? 1, t, el.a, el.b);
    if (al <= 0.01) return;
    pen.calls++;
    const a = ctx.actor; const s = a.scale; const sc = el.sc || 1;
    const x0 = Math.round(a.x - 32 * s * sc + V(el.dx ?? 0, t, el.a, el.b));
    const y0 = Math.round(a.y - 64 * s + V(el.dy ?? 0, t, el.a, el.b) + 64 * s - 64 * s * sc);
    const flip = !!a.flipH !== (!!el.flipH !== (el.flipAlt ? Math.floor((t - el.a) / el.flipAlt) % 2 === 1 : false));
    const g = pen.g;
    if (el.clip) { g.save(); g.beginPath(); if (el.clip > 0) g.rect(a.x, 0, 400, 360); else g.rect(a.x - 400, 0, 400, 360); g.clip(); }
    if (el.band) { g.save(); g.beginPath(); g.rect(0, a.y - 64 * s + 64 * s * el.band[0], 640, 64 * s * (el.band[1] - el.band[0])); g.clip(); }
    g.globalAlpha = pen.base * al; pen.cur = -1;
    ctx.drawActor(g, a.art, x0, y0, { scale: s * sc, flipH: flip, tint: el.tint ? tokenColor(el.tint, pen.env) : null, alpha: 1 });
    if (el.clip) g.restore();
    if (el.band) g.restore();
    pen.cur = -1;
  },
  dart(pen, el, t, ox, oy) {
    const hx = ox + V(el.x, t, el.a, el.b); const hy = oy + V(el.y ?? 0, t, el.a, el.b);
    const d = el.d || 1; const w = el.w || 1;
    const body = Math.round(el.len); const tail = el.tailLen || 0;
    const bx = d > 0 ? hx - body : hx; const tx = d > 0 ? hx - body - tail : hx + body;
    pen.set(el.tail || 'yellow_3', 1); pen.rect(tx, hy - Math.floor(w / 2), tail, w);
    pen.set(colorAt(el.color, t, el.a), 1); pen.rect(bx, hy - Math.floor(w / 2), body, w);
    if (el.tip) { pen.set(el.tip, 1); pen.rect(d > 0 ? hx - 1 : hx, hy - Math.floor(w / 2), 1, w); }
    if (el.feather) { pen.set(el.feather, 1); pen.rect(tx, hy - 2, 1, 1); pen.rect(tx, hy + 1, 1, 1); }
  },
  outline(pen, el, t, ox, oy) {
    const X = ox + (el.x || 0) - el.w / 2; const Y = oy + (el.y || 0) - el.h / 2;
    pen.set(el.color, V(el.alpha ?? 1, t, el.a, el.b));
    pen.rect(X, Y, el.w, 1); pen.rect(X, Y + el.h - 1, el.w, 1); pen.rect(X, Y, 1, el.h); pen.rect(X + el.w - 1, Y, 1, el.h);
  },
  die(pen, el, t, ox, oy) {
    const x = Math.round(ox + V(el.x ?? 0, t, el.a, el.b)); const y = Math.round(oy + V(el.y ?? 0, t, el.a, el.b));
    const sz = el.size;
    const fv = V(el.faces, t, el.a, el.b);
    const face = fv < 2.5 ? 1 : fv < 5 ? 4 : 6;
    const tilt = V(el.tilt, t, el.a, el.b) > 0.5;
    const edge = colorAt(el.edge, t, el.a);
    const pips = PIPS[face].map(([px, py]) => [px * (sz / 8), py * (sz / 8)]);
    const ps = sz >= 10 ? 2 : 1;
    let layers;
    if (tilt) {
      const r = Math.round(sz * 0.8);
      const dm = (rr) => [[0, -rr], [rr, 0], [0, rr], [-rr, 0]];
      layers = [[edge, polyRects(dm(r + 1))], ['white', polyRects(dm(r))], ['void', pips.map(([a, b]) => [Math.round((a - b) * 0.7), Math.round((a + b) * 0.7), ps, ps])]];
    } else {
      const h = Math.floor(sz / 2);
      layers = [[edge, [[-h - 1, -h - 1, sz + 2, sz + 2]]], ['white', [[-h, -h, sz, sz]]], ['void', pips.map(([a, b]) => [Math.round(a), Math.round(b), ps, ps])]];
    }
    stamp(pen, `die${sz},${face},${tilt ? 1 : 0}`, layers, x, y, 1);
  },
  spike(pen, el, t, ox, oy) {
    const r = V(el.r, t, el.a, el.b);
    if (r <= 0 && V(el.len, t, el.a, el.b) <= 0) return;
    const ca = Math.cos(el.ang); const sa = Math.sin(el.ang);
    const grow = Math.min(1, r / 6);
    const len = el.len * grow; const hw = (el.w * grow) / 2;
    const mk = (L, W) => [[ca * L, sa * L], [-sa * W, ca * W], [sa * W, -ca * W]].map(([a, b]) => [Math.round(a), Math.round(b)]);
    const layers = [];
    if (el.edge) layers.push([el.edge, polyRects(mk(len + 1.5, hw + 1))]);
    layers.push([el.color, polyRects(mk(len, hw))]);
    stamp(pen, `spike${el.ang.toFixed(2)},${len.toFixed(1)},${hw.toFixed(1)}`, layers, Math.round(ox + (el.x || 0) + ca * r), Math.round(oy + (el.y || 0) + sa * r), 1);
  },
  orbit(pen, el, t, ox, oy) {
    const a0 = el.a - 2; const b0 = el.b - 2;
    const R = V(el.r, t, a0, b0);
    const ang = el.ang0 + el.w * (t - el.a);
    pen.set(el.color, V([1, 0.2], t, a0, b0));
    pen.rect(ox + (el.x || 0) + Math.cos(ang) * R, oy + (el.y || 0) + Math.sin(ang) * R * (el.sy || 1), el.size, el.size);
  },
  flame(pen, el, t, ox, oy) {
    const h = Math.round(el.h); const w = el.w;
    const sway = el.sway ? Math.round(Math.sin((t - el.a) * 1.3 + (el.x || 0)) * el.sway) : 0;
    const X = Math.round(ox + V(el.x ?? 0, t, el.a, el.b)); const Y = Math.round(oy + V(el.y ?? 0, t, el.a, el.b));
    const u = clamp((t - el.a) / Math.max(1, el.b - el.a), 0, 1);
    const outer = el.rise && u > 0.5 ? el.hotTo : el.colors[1];
    const inner = el.rise && u > 0.5 ? el.hotTo : el.colors[0];
    const side = el.ori;
    const ro = []; const ri = [];
    for (let j = 0; j < h; j += 2) {
      const ww = Math.max(1, Math.round(w * Math.pow(1 - j / Math.max(1, h), 0.8)));
      const off = el.sway ? Math.round(sway * (j / Math.max(1, h))) : 0;
      const wi = Math.max(1, Math.round(ww * 0.5));
      if (side) { ro.push([side * j, -Math.floor(ww / 2) + off, 2, ww]); if (j < h * 0.6) ri.push([side * j, -Math.floor(wi / 2) + off, 2, wi]); } else { ro.push([-Math.floor(ww / 2) + off, -j - 1, ww, 2]); if (j < h * 0.6) ri.push([-Math.floor(wi / 2) + off, -j - 1, wi, 2]); }
    }
    stamp(pen, `flame${h},${w},${sway},${side || 0}`, [[outer, ro], [inner, ri]], X, Y, V(el.alpha ?? 1, t, el.a, el.b));
  },
};

/** 요소 그리기 순서: 잔상 → L2 → L3 → 코어(L1) → 스윕. */
const ORDER = (el) => (el.type === 'ghost' ? 0 : el.L === 2 ? 1 : el.L === 3 ? 2 : el.L === 1 ? 3 : 4);

export function activeAt(el, t) {
  if (el.show) return t >= el.show[0] && t < el.show[1];
  return t >= el.a && t < el.b;
}

/** 타임라인 한 틱을 g 에 그린다. 반환 = 호출한 fillRect 수(스모크·테스트). */
export function drawHitFrame(g, tl, t, env = {}) {
  const pen = makePen(g, env);
  const prevAlpha = g.globalAlpha;
  pen.base = prevAlpha;
  const tb = t * tl.warp;
  const run = (els, ox, oy, group) => {
    const list = els.filter((e) => activeAt(e, e.show ? t : tb)).sort((a, b) => ORDER(a) - ORDER(b));
    for (const el of list) {
      const fn = DRAW[el.type];
      if (!fn) continue;
      const tt = el.fz !== undefined ? el.fz : tb;
      pen.bandCap = el.L >= 2 && el.L !== 'S' && tt > 6 && !tl.reduce;
      fn(pen, el, tt, ox, oy, { actor: group && env.actorOf ? env.actorOf(group.id) : null, drawActor: env.drawActor });
    }
  };
  for (const gr of tl.groups) {
    pen.band = { x0: gr.cx + (-BAND.dx), x1: gr.cx + BAND.dx, y0: gr.cy + BAND.y0, y1: gr.cy + BAND.y1 };
    run(gr.els, gr.cx, gr.cy, gr);
  }
  pen.band = null;
  if (tl.sweep) run(tl.sweep, 0, 0, null);
  g.globalAlpha = prevAlpha;
  return pen.calls;
}
