// 외계인 연출(ART_BIBLE §9.1·§9.2): 단일 프레임 스프라이트에 정수 슬라이스 변형만 적용한다(회전·비정수 스케일 금지).
// idle(보빙·스쿼시/스트레치·깜빡임·촉수 흔들림) · 피격 · 공격 돌진 · 방어 도약 · 소환 등장 · 사망 분해.
// 순수 부분: analyzeSprite · idleOffsets · hitFrame · attackOffset · blinkSchedule (테스트).
import { drawAsset, drawIcon, spriteIndices, assetInfo, shiftLut, rimCanvas, needsRim } from './sprites.js';
import { makeBlocks, stepBlock, mulberry32 } from './dissolve.js';
import { PAL, NAMES } from '../text.js';
import { isFloatingId } from './bodies.js';
import { ease } from '../tween.js';

const WHITE = 31;
const DARK_SKIP = new Set([0, 6, 255]); // 외곽선·투명은 눈 채움색 후보에서 제외
const STAR_MAX = 100; // 별 동공 = 흰자 근처(2px)의 작은 노랑(yellow_2~4 = 26~28) 덩어리 최대 면적(몸통·소품은 제외)
const STAR_GAP = 2; // 별과 흰자 사이에 눈 외곽선(6) 1~2px 가 끼므로 4-이웃이 아니라 근접으로 묶는다
const isYellow = (v) => v >= 26 && v <= 28;

/** 눈동자가 별(흰자 + yellow 오각별)인 스프라이트 id — 이 id 만 별 동공 검출을 켠다(다른 종족의 깜빡임은 불변). */
export const STAR_EYED_IDS = new Set(['species_glim', 'portrait_glim']);

/** 흰자(31) 근처(STAR_GAP)에 있는 작은 노랑 덩어리(별 동공)의 픽셀 집합. */
function starPupils(idx, w, h) {
  const star = new Uint8Array(w * h);
  const seen = new Uint8Array(w * h);
  const nearWhite = (p) => {
    const px = p % w; const py = (p - px) / w;
    for (let y = Math.max(0, py - STAR_GAP); y <= Math.min(h - 1, py + STAR_GAP); y++) {
      for (let x = Math.max(0, px - STAR_GAP); x <= Math.min(w - 1, px + STAR_GAP); x++) if (idx[y * w + x] === WHITE) return true;
    }
    return false;
  };
  for (let s0 = 0; s0 < w * h; s0++) {
    if (seen[s0] || !isYellow(idx[s0])) continue;
    const stack = [s0]; seen[s0] = 1;
    const comp = [];
    while (stack.length) {
      const p = stack.pop(); comp.push(p);
      const px = p % w; const py = (p - px) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = px + dx; const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (!seen[q] && isYellow(idx[q])) { seen[q] = 1; stack.push(q); }
      }
    }
    if (comp.length <= STAR_MAX && comp.some(nearWhite)) for (const p of comp) star[p] = 1;
  }
  return star;
}

// ───────── 순수: 스프라이트 분석 ─────────
/**
 * 인덱스 배열에서 bbox·눈 후보·부유형 여부를 분석한다.
 * 눈 = 흰색(31) + 거기 닿은 별 동공(작은 노랑 26~28, 글림) 4-연결 성분(면적 4~120, 상단 절반 y<h/2, bbox ≤ 20×20, 채움률 ≥ 0.35)이며 8-이웃에 어두운(램프 상위 아님 — 인덱스 ≤ 6 또는 mauve 계열 29) 동공 픽셀이 있는 것.
 * starPupil 이면 흰자에 닿은 작은 노랑 덩어리(별 동공)도 눈에 포함한다(STAR_EYED_IDS).
 * 반환 { bbox, eyes:[{x,y,w,h,fill,pixels}], floating, bands:[0.2, 0.65] }
 */
export function analyzeSprite(idx, w, h, { starPupil = false } = {}) {
  let minX = w; let minY = h; let maxX = -1; let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (idx[y * w + x] === 255) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return { bbox: { x: 0, y: 0, w: w, h: h }, eyes: [], floating: false, bands: [0.2, 0.65] };
  const bbox = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  // 부유형(체형 표에 없을 때의 폴백): 맨 아래 불투명 행(최하단 2행 평균)이 최대 폭의 15% 미만
  let maxRow = 1;
  const rowW = (y) => { let n = 0; for (let x = 0; x < w; x++) if (idx[y * w + x] !== 255) n++; return n; };
  for (let y = minY; y <= maxY; y++) maxRow = Math.max(maxRow, rowW(y));
  const bottom = (rowW(maxY) + rowW(Math.max(minY, maxY - 1))) / 2;
  const floating = bottom / maxRow < 0.15;

  // 흰 성분(+ 흰자에 닿은 별 동공)
  const star = starPupil ? starPupils(idx, w, h) : new Uint8Array(w * h);
  // 별눈은 흰자·별 조각이 외곽선으로 갈라져 있어 근접(STAR_GAP) 이웃으로 잇는다. 그 밖은 4-연결.
  const nbrs = [];
  const reach = starPupil ? STAR_GAP : 1;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (dx || dy) if (starPupil || !dx || !dy) nbrs.push([dx, dy]);
  const eyeish = (q) => idx[q] === WHITE || star[q] === 1;
  const seen = new Uint8Array(w * h);
  const eyes = [];
  for (let y0 = 0; y0 < Math.floor(h / 2); y0++) {
    for (let x0 = 0; x0 < w; x0++) {
      const s = y0 * w + x0;
      if (seen[s] || !eyeish(s)) continue;
      const stack = [s];
      seen[s] = 1;
      const pix = [];
      let x1 = x0; let x2 = x0; let y1 = y0; let y2 = y0;
      while (stack.length) {
        const p = stack.pop();
        const px = p % w;
        const py = (p - px) / w;
        pix.push(p);
        if (px < x1) x1 = px;
        if (px > x2) x2 = px;
        if (py < y1) y1 = py;
        if (py > y2) y2 = py;
        for (const [dx, dy] of nbrs) {
          const nx = px + dx; const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (!seen[q] && eyeish(q)) { seen[q] = 1; stack.push(q); }
        }
      }
      const bw = x2 - x1 + 1; const bh = y2 - y1 + 1;
      if (pix.length < 4 || pix.length > 120 || bw > 20 || bh > 20 || pix.length / (bw * bh) < 0.35) continue;
      // 동공: bbox 확장 1px 안에 어두운 색(램프 하위)이 있어야 한다
      let pupil = 0;
      for (let y = Math.max(0, y1 - 1); y <= Math.min(h - 1, y2 + 1); y++) {
        for (let x = Math.max(0, x1 - 1); x <= Math.min(w - 1, x2 + 1); x++) {
          const v = idx[y * w + x];
          if (v !== 255 && v !== WHITE && !star[y * w + x] && (v <= 6 || v === 29 || v === 19)) pupil++;
        }
      }
      if (pupil < 1) continue;
      // 채움색: bbox 바깥 1px 링의 최빈 색(외곽선·투명·흰색 제외)
      const counts = new Map();
      for (let y = y1 - 1; y <= y2 + 1; y++) {
        for (let x = x1 - 1; x <= x2 + 1; x++) {
          if (x >= x1 && x <= x2 && y >= y1 && y <= y2) continue;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const v = idx[y * w + x];
          if (v === WHITE || DARK_SKIP.has(v) || star[y * w + x]) continue;
          counts.set(v, (counts.get(v) || 0) + 1);
        }
      }
      let fill = -1; let bc = 0;
      for (const [v, c] of counts) if (c > bc) { fill = v; bc = c; }
      if (fill < 0) continue;
      // 깜빡임 대상 픽셀 = bbox 안의 흰색·어두운 동공(외곽선 6 은 보존)
      const pixels = [];
      for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) {
        const v = idx[y * w + x];
        if (v === WHITE || v <= 5 || v === 29 || v === 19 || star[y * w + x]) pixels.push(y * w + x);
      }
      eyes.push({ x: x1, y: y1, w: bw, h: bh, fill, pixels });
    }
  }
  eyes.sort((a, b) => a.y - b.y || a.x - b.x);
  return { bbox, eyes: eyes.slice(0, 4), floating, bands: [0.2, 0.65] };
}

// ───────── 순수: 모션 규칙 ─────────
/** idle 오프셋(스프라이트 px 단위 정수). t = 틱. */
export function idleOffsets(t, { floating = false } = {}) {
  const s = Math.sin((2 * Math.PI * t) / 75);
  const bob = floating ? Math.round(2 * s) : Math.round(1.0 * s);
  const topExtra = floating ? 0 : (bob >= 1 ? 1 : bob <= -1 ? -1 : 0); // 눌림(+1)/늘어남(−1)
  const sway = Math.round(Math.sin((2 * Math.PI * t) / 90 + Math.PI / 3));
  return { bob, topExtra, topX: sway, baseX: -sway, shadowDW: floating ? -bob * 2 : -bob };
}

/** 피격 틱별 { flash, dx, chroma } (논리 px). 14틱 후 종료(null). dir = 맞고 밀리는 방향(+1 오른쪽). */
export function hitFrame(t, dir = 1) {
  if (t >= 14) return null;
  if (t < 2) return { flash: true, dx: 0, chroma: 0 };
  if (t < 8) {
    const k = Math.floor((t - 2) / 2) % 2;
    return { flash: false, dx: (k === 0 ? 2 : -2) * dir, chroma: 1 };
  }
  return { flash: false, dx: t < 11 ? dir : 0, chroma: 0 };
}

/**
 * FX65: 코인별 타격 반응(HIT_FX §3.2 L0). hitFrame 의 확장 — 옵션이 없으면 hitFrame 을 쓴다(기본 동작 불변).
 * o = { flash 토큰, fl 플래시 틱, flashes [[틱, 토큰]…], push px, pt 밀림 유지 틱, press 눌림 px, pr 눌림 틱, wobble {amp, ticks, axis x|xalt|y},
 *       chroma, jump/lift(위로 px)/drop(아래 px), flipTicks, tint {color, alpha, from, to}, len }
 * → { flash(bool), flashColor, dx, dy, chroma, flipH, tint } 또는 null(종료).
 */
export function hitFrameX(t, dir = 1, o = {}) {
  const len = o.len ?? 14;
  if (t >= len) return null;
  const fl = o.fl ?? 2;
  let flashColor = null;
  if (o.flashes) { for (const [tk, c] of o.flashes) if (t >= tk && t < tk + 1) flashColor = c; } else if (t < fl) flashColor = o.flash || 'white';
  const out = { flash: !!flashColor, flashColor, dx: 0, dy: 0, chroma: 0, flipH: false, tint: null };
  if (o.push) { const pt = o.pt ?? 4; const v = t < pt ? 1 : Math.max(0, 1 - (t - pt) / Math.max(1, len - pt)); out.dx += Math.round(o.push * dir * v); }
  if (o.wobble) { const st = fl; if (t >= st && t < st + o.wobble.ticks) { const k = Math.floor((t - st) / 2) % 2 ? -1 : 1; if (o.wobble.axis === 'y') out.dy += k * o.wobble.amp; else out.dx += k * o.wobble.amp; } }
  if (o.press && t < (o.pr ?? 2)) out.dy += o.press;
  if (o.jump && t < 4) out.dy -= t < 2 ? o.jump : Math.ceil(o.jump / 2);
  if (o.lift && t < 4) out.dy -= o.lift;
  if (o.drop && t < 4) out.dy += o.drop;
  if (o.chroma && t >= fl && t < fl + 6) out.chroma = o.chroma;
  if (o.flipTicks && t < o.flipTicks) out.flipH = true;
  if (o.tint && t >= o.tint.from && t < o.tint.to) out.tint = { color: o.tint.color, alpha: o.tint.alpha };
  return out;
}
const tokenPal = (name) => { const i = NAMES.indexOf(name); return PAL[i >= 0 ? i : WHITE]; };

/** 공격 돌진(논리 px): 0~5 나가기(easeOut) → 6~9 정지(impact 6) → 10~17 복귀(easeIn). 18틱 후 null. */
export function attackOffset(t, px = 8) {
  if (t >= 18) return null;
  if (t < 6) return px * ease.outQuad((t + 1) / 6);
  if (t < 10) return px;
  return px * (1 - ease.inQuad((t - 9) / 8));
}

/** 깜빡임 간격(틱, 3~5초) 시퀀스: 다음 간격을 돌려주는 함수. 20% 확률로 곧바로 한 번 더(12틱 뒤). */
export function blinkSchedule(seed) {
  const rnd = mulberry32(seed);
  let again = false;
  return () => {
    if (again) { again = false; return 12; }
    again = rnd() < 0.2;
    return 180 + Math.floor(rnd() * 121);
  };
}

// ───────── 배우 ─────────
const SHADOW_COLOR = 0;
let blinkCache = new Map();

function blinkCanvas(id, info, eyes) {
  const k = id;
  const hit = blinkCache.get(k);
  if (hit && hit.src === info.img) return hit.c;
  const w = info.img.width; const h = info.img.height;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d');
  x.drawImage(info.img, 0, 0);
  for (const e of eyes) {
    x.fillStyle = PAL[e.fill];
    for (const p of e.pixels) x.fillRect(p % w, Math.floor(p / w), 1, 1);
  }
  blinkCache.set(k, { c, src: info.img });
  return c;
}

function pxEllipseFill(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.5) * (ry + 0.5)))));
    g.fillRect(cx - half, cy + j, half * 2 + 1, 1);
  }
}

export class AlienActor {
  /**
   * opts: id(에셋 id), x(발 중심 x), y(바닥 y), scale=2, flipH=false, seed=1, reduceFx=false, floating(자동 판정 덮어쓰기), shadow=true.
   * y 는 스프라이트 박스 바닥이 아니라 "땅" 선이다 — 그림자는 실루엣 하단 bbox 에 맞춰 그려진다.
   */
  constructor(opts) {
    this.id = opts.id;
    this.x = opts.x;
    this.y = opts.y;
    this.scale = opts.scale || 2;
    this.flipH = !!opts.flipH;
    this.reduceFx = !!opts.reduceFx;
    this.shadow = opts.shadow !== false;
    this.t = (opts.seed || 1) * 17 % 75; // 개체마다 위상이 다르게
    this.alpha = 1;
    this.dead = false;
    this.hidden = false;
    this.fx = null; // { kind, t, ... }
    this.emoteState = null;
    this.next = blinkSchedule(opts.seed || 1);
    this.blinkIn = this.next();
    this.blinkT = 0;
    this._an = null;
    this._floating = opts.floating;
    this.particles = null;
    this.tint = null;
    this.onEvent = opts.onEvent || null;
    this.sway = opts.sway !== false;
    this.rim = opts.rim; // undefined = 어두운 스프라이트면 자동 림라이트(눌 등)
  }

  get analysis() {
    if (this._an) return this._an;
    const sp = spriteIndices(this.id);
    this._an = sp ? analyzeSprite(sp.idx, sp.w, sp.h, { starPupil: STAR_EYED_IDS.has(this.id) }) : { bbox: { x: 4, y: 4, w: 56, h: 56 }, eyes: [], floating: false, bands: [0.2, 0.65] };
    const byId = this._floating !== undefined ? !!this._floating : isFloatingId(this.id);
    if (byId !== null) this._an.floating = byId;
    return this._an;
  }

  /** 화면상 경계 { x, y, w, h, cx, cy } (그림자 제외, 현재 오프셋 미반영). */
  get bounds() {
    const s = this.scale;
    const x0 = this.x - 32 * s;
    const y0 = this.y - 64 * s;
    return { x: x0, y: y0, w: 64 * s, h: 64 * s, cx: this.x, cy: this.y - 32 * s };
  }

  get busy() { return !!this.fx; }

  setReduceFx(v) { this.reduceFx = !!v; }
  setPos(x, y) { this.x = x; this.y = y; }

  // ── 동작 ──
  /** 피격: dir = 밀리는 방향(+1 오른쪽). */
  hit({ dir = 1, onDone, ...extra } = {}) { if (this.dead || (this.fx && this.fx.kind === 'die')) return; this.fx = { kind: 'hit', t: 0, dir, onDone, o: Object.keys(extra).length ? extra : null }; } // extra = FX65 코인별 반응(hitFrameX)
  /** 공격 돌진: dir = 타깃 방향(+1 오른쪽). onImpact 는 6틱에 호출. */
  attack({ dir = 1, onImpact, onDone } = {}) { if (this.dead) return; this.fx = { kind: 'attack', t: 0, dir, onImpact, onDone }; }
  /** 방어/버프 도약. */
  guard({ onDone } = {}) { if (this.dead) return; this.fx = { kind: 'guard', t: 0, onDone }; }
  /** 소환 등장(바닥에서 위로 드러남). */
  summon({ onDone } = {}) { this.dead = false; this.hidden = false; this.fx = { kind: 'summon', t: 0, onDone }; }
  /** 사망 분해. onBurst 는 20틱(보스 만화경 버스트 시점). */
  die({ onDone, onBurst } = {}) {
    if (this.dead) return;
    const sp = spriteIndices(this.id);
    this.particles = sp && !this.reduceFx ? makeBlocks(sp.idx, sp.w, sp.h, 1 + (this.id.length * 31)) : null;
    this.fx = { kind: 'die', t: 0, onDone, onBurst, burst: false };
  }
  /** 이모트(ui_emote_*): 12틱 떠오르고 36틱 유지. */
  emote(name) { this.emoteState = { name: `ui_emote_${name}`, t: 0 }; }

  // ── 프레임 ──
  update() {
    this.t++;
    // 깜빡임
    if (this.blinkT > 0) this.blinkT--;
    else if (--this.blinkIn <= 0) { this.blinkT = 3; this.blinkIn = this.next(); }
    if (this.emoteState && ++this.emoteState.t > 48) this.emoteState = null;
    const f = this.fx;
    if (!f) return;
    f.t++;
    if (f.kind === 'hit' && (f.o ? hitFrameX(f.t, f.dir, f.o) : hitFrame(f.t, f.dir)) === null) this._finish();
    else if (f.kind === 'attack') {
      if (f.t === 6 && f.onImpact) f.onImpact();
      if (attackOffset(f.t) === null) this._finish();
    } else if (f.kind === 'guard' && f.t >= 12) this._finish();
    else if (f.kind === 'summon' && f.t >= 24) this._finish();
    else if (f.kind === 'die') {
      if (f.t === 20 && f.onBurst) f.onBurst();
      if (this.particles) {
        if (f.t >= 6) this.particles = this.particles.filter((p) => stepBlock(p));
        if (f.t >= 36 || (f.t > 6 && this.particles.length === 0)) { this.dead = true; this._finish(); }
      } else if (f.t >= 22) { this.dead = true; this._finish(); }
    }
  }

  _finish() {
    const f = this.fx;
    this.fx = null;
    if (f && f.onDone) f.onDone();
  }

  /** FX65: 피격 반응에 좌우 반전(거울)이 있으면 그리는 동안만 flipH 를 뒤집는다. */
  draw(g, opts = {}) {
    const f = this.fx;
    if (!(f && f.kind === 'hit' && f.o && f.o.flipTicks && f.t < f.o.flipTicks && !this.reduceFx)) { this._draw(g, opts); return; }
    const saved = this.flipH;
    this.flipH = !saved;
    try { this._draw(g, opts); } finally { this.flipH = saved; }
  }

  _draw(g, { camera = null } = {}) {
    if (this.hidden || (this.dead && !this.fx)) return;
    const s = this.scale;
    const an = this.analysis;
    const off = idleOffsets(this.t, { floating: an.floating });
    const fx = this.fx;
    let dx = 0; let dy = 0;
    let flash = false; let chroma = 0; let ring = false;
    let ringColor = null; let hitTint = null;
    let clipFrac = 1;
    if (fx && fx.kind === 'hit') {
      const h = fx.o ? hitFrameX(fx.t, fx.dir, fx.o) : hitFrame(fx.t, fx.dir);
      if (h) {
        dx = h.dx; dy = h.dy || 0; chroma = this.reduceFx ? 0 : h.chroma; flash = h.flash && !this.reduceFx; ring = h.flash && this.reduceFx;
        if (h.flashColor) { if (flash) flash = tokenPal(h.flashColor); if (ring) ringColor = tokenPal(h.flashColor); }
        if (h.tint && !this.reduceFx) hitTint = h.tint;
      }
    } else if (fx && fx.kind === 'attack') {
      const o = attackOffset(fx.t);
      if (o !== null) dx = Math.round(o) * fx.dir;
    } else if (fx && fx.kind === 'guard') dy = -Math.round(4 * Math.sin((Math.PI * fx.t) / 12));
    else if (fx && fx.kind === 'summon') { clipFrac = Math.min(1, fx.t / 24); flash = fx.t < 3 && !this.reduceFx; }
    const pz = this.pose; // 적 행동 연출(battle/enemyfx.js)이 매 틱 넣는 자세: 위치 오프셋·잔상·하이라이트
    if (pz && !(fx && fx.kind === 'die')) { dx += pz.dx; dy += pz.dy; flash = flash || !!pz.flash; ring = ring || (pz.ring && !flash); }
    const camX = camera ? camera.x : 0;
    const x0 = Math.round(this.x - 32 * s + dx + camX);
    const y0 = Math.round(this.y - 64 * s + dy);
    const feetY = y0 + (an.bbox.y + an.bbox.h) * s;

    // 그림자
    if (this.shadow && !(fx && fx.kind === 'die' && fx.t >= 20) && clipFrac > 0.15) {
      const sw = Math.round(an.bbox.w * s * 0.6 + off.shadowDW * s);
      const lift = dy < 0 ? Math.round(-dy / 6) : 0;
      pxEllipseFill(g, Math.round(this.x + camX + dx * 0), feetY - 1, Math.max(6, (sw >> 1) - lift * 2), 3, PAL[SHADOW_COLOR]);
    }

    const prevA = g.globalAlpha;
    g.globalAlpha = prevA * this.alpha;
    const dying = fx && fx.kind === 'die';
    if (pz && pz.ghost && !dying) { // 돌진 잔상(진행 반대쪽으로 2장)
      for (let i = 2; i >= 1; i--) drawAsset(g, this.id, x0 + i * 9, y0, { scale: s, flipH: this.flipH, alpha: 0.22 * (3 - i) * this.alpha });
    }
    if (dying) this._drawDeath(g, x0, y0, fx);
    else {
      if (chroma) {
        drawAsset(g, this.id, x0 - chroma * s, y0, { scale: s, flipH: this.flipH, tint: PAL[9] });
        drawAsset(g, this.id, x0 + chroma * s, y0, { scale: s, flipH: this.flipH, tint: PAL[13] });
      }
      if (ring) {
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawAsset(g, this.id, x0 + ox, y0 + oy, { scale: s, flipH: this.flipH, tint: ringColor || PAL[24] });
      }
      if (clipFrac < 1) {
        g.save();
        const ch = Math.round(64 * s * clipFrac);
        g.beginPath();
        g.rect(x0, y0 + 64 * s - ch, 64 * s, ch);
        g.clip();
      }
      this._drawBody(g, x0, y0, off, flash);
      if (hitTint) drawAsset(g, this.id, x0, y0, { scale: s, flipH: this.flipH, tint: tokenPal(hitTint.color), tintAlpha: hitTint.alpha }); // FX65 잔열·금가루·먹 색조
      if (clipFrac < 1) g.restore();
    }
    g.globalAlpha = prevA;

    // 이모트(우상단)
    if (this.emoteState) {
      const e = this.emoteState;
      const rise = this.reduceFx ? 0 : Math.round(8 * ease.outCubic(Math.min(1, e.t / 12)));
      drawIcon(g, e.name, x0 + (an.bbox.x + an.bbox.w) * s - 8, y0 + an.bbox.y * s - 14 - rise);
    }
  }

  _drawBody(g, x0, y0, off, flash) {
    const s = this.scale;
    const an = this.analysis;
    const info = assetInfo(this.id);
    let src = info.img;
    if (info.loaded && this.blinkT > 0 && an.eyes.length) src = blinkCanvas(this.id, info, an.eyes);
    const tint = flash ? (typeof flash === 'string' ? flash : PAL[WHITE]) : null;
    if (!info.loaded || flash) {
      // 로드 전 폴백 또는 흰 플래시: 통째로(플래시 중 슬라이스 변형은 눈에 안 띈다)
      drawAsset(g, this.id, x0, y0 + off.bob * s * (an.floating ? 1 : 0), { scale: s, flipH: this.flipH, tint: tint || undefined });
      return;
    }
    const [b1, b2] = an.bands;
    const H = 64;
    const yTop = Math.round(H * b1); // top 끝(스프라이트 px)
    const yMid = Math.round(H * b2); // mid 끝
    const baseX = this.sway ? off.baseX : 0;
    const topX = this.sway ? off.topX : 0;
    const f = this.flipH;
    const put = (img, sy0, sy1, ox, oy, extra) => {
      const sh = Math.min(H, sy1 + extra) - sy0;
      if (sh <= 0) return;
      const dxp = x0 + ox * s;
      const dyp = y0 + (sy0 + oy) * s;
      if (f) {
        g.save();
        g.translate(dxp + 64 * s, dyp);
        g.scale(-1, 1);
        g.drawImage(img, 0, sy0, 64, sh, 0, 0, 64 * s, sh * s);
        g.restore();
      } else g.drawImage(img, 0, sy0, 64, sh, dxp, dyp, 64 * s, sh * s);
    };
    const pass = (img) => {
      if (an.floating) {
        put(img, yMid, H, baseX * (f ? -1 : 1), off.bob, 0);
        put(img, yTop, yMid, 0, off.bob, 2);
        put(img, 0, yTop, topX * (f ? -1 : 1), off.bob, 2);
      } else {
        put(img, yMid, H, baseX * (f ? -1 : 1), 0, 0);
        put(img, yTop, yMid, 0, off.bob, 2);
        put(img, 0, yTop, topX * (f ? -1 : 1), off.bob + off.topExtra, 2);
      }
    };
    if (this.rim === true || (this.rim === undefined && needsRim(this.id))) {
      const rc = rimCanvas(this.id);
      if (rc) pass(rc);
    }
    pass(src);
  }

  _drawDeath(g, x0, y0, fx) {
    const s = this.scale;
    const t = fx.t;
    if (this.reduceFx) {
      // 2단 페이드(램프 −1, −2) 후 제거
      if (t < 8) drawAsset(g, this.id, x0, y0, { scale: s, flipH: this.flipH, lut: shiftLut(-1), lutKey: 'sh-1' });
      else if (t < 16) drawAsset(g, this.id, x0, y0, { scale: s, flipH: this.flipH, lut: shiftLut(-2), lutKey: 'sh-2' });
      return;
    }
    if (t < 1) { drawAsset(g, this.id, x0, y0, { scale: s, flipH: this.flipH, tint: PAL[WHITE] }); return; }
    if (t < 6) {
      const d = 2 + Math.floor(((t - 1) / 4) * 2);
      drawAsset(g, this.id, x0 - d * s, y0, { scale: s, flipH: this.flipH, tint: PAL[9], alpha: 0.85 });
      drawAsset(g, this.id, x0 + d * s, y0, { scale: s, flipH: this.flipH, tint: PAL[13], alpha: 0.85 });
      drawAsset(g, this.id, x0, y0, { scale: s, flipH: this.flipH });
      return;
    }
    if (!this.particles) return;
    const age = t - 6;
    const step = -Math.min(3, Math.floor(age / 8) + 1);
    const lut = shiftLut(step);
    for (const p of this.particles) {
      const c = PAL[lut[p.color]];
      const a = p.life < 6 ? p.life / 6 : 1;
      g.globalAlpha = a * this.alpha;
      g.fillStyle = c;
      const px = this.flipH ? 64 - 4 - p.x : p.x;
      g.fillRect(Math.round(x0 + px * s), Math.round(y0 + p.y * s), 4 * s, 4 * s);
    }
    g.globalAlpha = 1;
  }
}
